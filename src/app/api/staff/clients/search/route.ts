import { NextResponse } from "next/server";
import { encodeClientIdForUrl } from "@/lib/clientId";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import {
  getUserPortalRoles,
  userHasPortalRole,
  type PortalRole,
} from "@/lib/userRoles";
import { resolvePersonLabel } from "@/lib/formatDisplayName";

export const dynamic = "force-dynamic";

type SearchHit = {
  clientId: string | null;
  name: string;
  email: string | null;
  therapistLabel: string | null;
  /** client | lead | pipeline */
  kind: "client" | "lead" | "pipeline";
  href: string;
};

type SlimClientRow = {
  user_id: string;
  therapist_user_id: string | null;
  email: string | null;
  pipeline_status: string | null;
};

type ProfileRow = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  client_id: string | null;
  display_alias: string | null;
};

function isStaff(roles: PortalRole[]): boolean {
  return (
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "therapist") ||
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "setter_closer")
  );
}

function hrefForRoles(
  roles: PortalRole[],
  clientId: string,
  kind: "client" | "lead" | "pipeline" = "client"
): string {
  const slug = encodeClientIdForUrl(clientId);
  if (userHasPortalRole(roles, "admin")) return `/admin/users/${slug}/info`;
  if (userHasPortalRole(roles, "teamlead")) {
    if (kind === "lead") return `/setter/users/${slug}`;
    return `/therapist/clients/${slug}`;
  }
  if (userHasPortalRole(roles, "therapist")) return `/therapist/clients/${slug}`;
  if (
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "erstgespraechler")
  ) {
    return `/setter/users/${slug}`;
  }
  return `/admin/users/${slug}`;
}

/** PostgREST: quote values that contain spaces / special chars. */
function orIlike(columns: string[], token: string): string {
  const escaped = token.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const like = `%${escaped}%`;
  return columns.map((col) => `${col}.ilike."${like}"`).join(",");
}

function haystackForProfile(
  p: ProfileRow,
  email: string | null | undefined
): string {
  return [p.first_name, p.last_name, p.display_alias, p.client_id, email]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function matchesAllTokens(haystack: string, tokens: string[]): boolean {
  return tokens.every((t) => haystack.includes(t.toLowerCase()));
}

export async function GET(request: Request) {
  const user = await getAuthUserFromCookie();
  if (!user) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }

  const roles = await getUserPortalRoles(user.id);
  if (!isStaff(roles) || (roles.length === 1 && roles[0] === "client")) {
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] as SearchHit[] });
  }

  const admin = getSupabaseAdminClient();
  const safe = q.replace(/[%_]/g, " ").replace(/,/g, " ").trim().slice(0, 80);
  const tokens = safe
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .slice(0, 6);
  if (tokens.length === 0) {
    return NextResponse.json({ results: [] as SearchHit[] });
  }

  const hits: SearchHit[] = [];
  const seenClientIds = new Set<string>();
  const profileCols = [
    "first_name",
    "last_name",
    "client_id",
    "display_alias",
  ];

  // 1) Profiles: any token hits a name field → then require ALL tokens in full name
  const orFilter = tokens.map((t) => orIlike(profileCols, t)).join(",");
  const { data: profiles, error } = await admin
    .from("profiles")
    .select("user_id, first_name, last_name, client_id, display_alias")
    .eq("role", "client")
    .not("client_id", "is", null)
    .or(orFilter)
    .limit(80);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const list = ((profiles ?? []) as ProfileRow[]).filter(
    (p) => !/^duplikat\s*→/i.test((p.display_alias ?? "").trim())
  );
  const userIds = list.map((p) => p.user_id);
  const { data: clientRows } =
    userIds.length > 0
      ? await admin
          .from("clients")
          .select(
            "user_id, therapist_user_id, email:intake_data->>email, pipeline_status"
          )
          .in("user_id", userIds)
          .is("deleted_at", null)
      : { data: [] as SlimClientRow[] };

  const clientByUser = new Map(
    ((clientRows ?? []) as SlimClientRow[]).map((c) => [c.user_id, c])
  );
  const therapistIds = [
    ...new Set(
      ((clientRows ?? []) as SlimClientRow[])
        .map((c) => c.therapist_user_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const therapistLabelById = new Map<string, string>();
  if (therapistIds.length > 0) {
    const { data: therapists } = await admin
      .from("profiles")
      .select("user_id, first_name, last_name, display_alias")
      .in("user_id", therapistIds);
    for (const tp of therapists ?? []) {
      therapistLabelById.set(
        tp.user_id,
        resolvePersonLabel(tp.first_name, tp.last_name, null, tp.display_alias)
      );
    }
  }

  for (const p of list) {
    if (!p.client_id) continue;
    const clientRow = clientByUser.get(p.user_id);
    const email =
      typeof clientRow?.email === "string" && clientRow.email.trim()
        ? clientRow.email.trim()
        : null;
    if (!matchesAllTokens(haystackForProfile(p, email), tokens)) continue;

    const name = resolvePersonLabel(
      p.first_name,
      p.last_name,
      email,
      p.display_alias
    );
    const therapistLabel = clientRow?.therapist_user_id
      ? therapistLabelById.get(clientRow.therapist_user_id) ?? null
      : null;
    const status = clientRow?.pipeline_status;
    const kind =
      status === "lead" || status === "lost"
        ? ("lead" as const)
        : ("client" as const);

    seenClientIds.add(p.client_id.toLowerCase());
    hits.push({
      clientId: p.client_id,
      name,
      email,
      therapistLabel,
      kind,
      href: hrefForRoles(roles, p.client_id, kind),
    });
  }

  // 2) Intake email / phone — only when query looks like contact data
  const emailToken = tokens.find((t) => t.includes("@"));
  const phoneish = tokens.find((t) => /\d{4,}/.test(t));
  if (hits.length < 20 && (emailToken || phoneish)) {
    const { data: byEmail } = emailToken
      ? await admin
          .from("clients")
          .select(
            "user_id, therapist_user_id, email:intake_data->>email, pipeline_status"
          )
          .filter("intake_data->>email", "ilike", `%${emailToken}%`)
          .is("deleted_at", null)
          .limit(15)
      : { data: [] as SlimClientRow[] };

    let byPhone: SlimClientRow[] = [];
    if (phoneish) {
      const { data } = await admin
        .from("clients")
        .select(
          "user_id, therapist_user_id, email:intake_data->>email, pipeline_status"
        )
        .filter("intake_data->>phone", "ilike", `%${phoneish}%`)
        .is("deleted_at", null)
        .limit(15);
      byPhone = (data ?? []) as SlimClientRow[];
    }

    const slimExtra = [
      ...((byEmail ?? []) as SlimClientRow[]),
      ...byPhone,
    ];
    const extraIds = [
      ...new Set(
        slimExtra
          .map((c) => c.user_id)
          .filter((id) => !userIds.includes(id))
      ),
    ];
    if (extraIds.length) {
      const { data: extraProfiles } = await admin
        .from("profiles")
        .select("user_id, first_name, last_name, client_id, display_alias")
        .in("user_id", extraIds);
      for (const p of (extraProfiles ?? []) as ProfileRow[]) {
        if (!p.client_id || seenClientIds.has(p.client_id.toLowerCase())) continue;
        const clientRow = slimExtra.find((c) => c.user_id === p.user_id);
        const email =
          typeof clientRow?.email === "string" ? clientRow.email.trim() : null;
        if (!matchesAllTokens(haystackForProfile(p, email), tokens)) {
          // Email/phone hit: allow single contact-token matches
          const contactHay = `${email ?? ""} ${clientRow ? "" : ""}`.toLowerCase();
          const okContact = tokens.every(
            (t) =>
              contactHay.includes(t.toLowerCase()) ||
              haystackForProfile(p, email).includes(t.toLowerCase())
          );
          if (!okContact) continue;
        }
        const status = clientRow?.pipeline_status;
        const kind =
          status === "lead" || status === "lost"
            ? ("lead" as const)
            : ("client" as const);
        seenClientIds.add(p.client_id.toLowerCase());
        hits.push({
          clientId: p.client_id,
          name: resolvePersonLabel(
            p.first_name,
            p.last_name,
            email,
            p.display_alias
          ),
          email,
          therapistLabel: null,
          kind,
          href: hrefForRoles(roles, p.client_id, kind),
        });
      }
    }
  }

  return NextResponse.json({
    results: hits.slice(0, 30),
    matchCount: hits.length,
  });
}
