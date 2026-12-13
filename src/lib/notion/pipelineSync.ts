import { randomBytes } from "crypto";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import type { Json } from "@/lib/database.types";
import { formatStaffDisplayName } from "@/lib/displayPersonName";
import { ensureTherapySessionsSeeded } from "@/lib/therapySessions";
import {
  isNotionRpPaid,
  mapNotionPageToContact,
  notionHeaders,
  NOTION_RP_SOURCE_DATABASES,
  type NotionProp,
  type PipelineContactMapped,
} from "@/lib/notion/pipelineDb";

export type PipelineSyncResult = {
  ok: boolean;
  rowsScanned: number;
  rowsUpserted: number;
  clientsProvisioned: number;
  error: string | null;
  startedAt: string;
  finishedAt: string;
  truncated: boolean;
};

/**
 * Bark/Notion-Infotext ist oft der Fragebogen (Q&A), nicht Milanote „Probleme“.
 * Darf nicht in problems/side_note landen — nur notion_infotext.
 */
export function looksLikeBarkQuestionnaire(text: string | null | undefined): boolean {
  const t = (text ?? "").trim();
  if (!t) return false;
  return (
    /In welchem Bereich wünschen Sie/i.test(t) ||
    /Ist die Beratung für Sie bestimmt/i.test(t) ||
    /Additional details/i.test(t) ||
    /Wie möchten Sie die Beratung erhalten/i.test(t)
  );
}

/** Cap per Notion source DB (Pipeline + Google Ads + Meta). */
const FETCH_CAP_PER_DB = 5000;
const UPSERT_CHUNK = 50;

type NotionQueryResult = {
  results?: {
    id: string;
    url?: string;
    archived?: boolean;
    created_time?: string;
    last_edited_time?: string;
    properties?: Record<string, NotionProp>;
  }[];
  has_more?: boolean;
  next_cursor?: string | null;
};

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const NAME_PARTICLES = new Set([
  "von",
  "van",
  "de",
  "da",
  "di",
  "del",
  "der",
  "la",
  "le",
  "dos",
  "das",
  "do",
  "y",
]);

/** Best-effort Vor-/Nachname: Nachname von hinten inkl. Partikel; Rest = Vornamen. */
function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Kontakt", lastName: "Notion" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "—" };
  let i = parts.length - 1;
  while (i > 0 && NAME_PARTICLES.has(parts[i - 1]!.toLowerCase())) {
    i -= 1;
  }
  if (i === 0) i = 1;
  return {
    firstName: parts.slice(0, i).join(" "),
    lastName: parts.slice(i).join(" "),
  };
}

function syntheticEmail(pageId: string): string {
  const compact = pageId.replace(/-/g, "").slice(0, 16);
  return `notion-${compact}@contacts.loh.internal`;
}

function randomPassword(): string {
  return `Loh!${randomBytes(12).toString("base64url")}`;
}

async function fetchNotionPagesFromDb(
  token: string,
  databaseId: string,
  label: string
): Promise<{
  pages: NonNullable<NotionQueryResult["results"]>;
  truncated: boolean;
  error: string | null;
}> {
  const pages: NonNullable<NotionQueryResult["results"]> = [];
  let cursor: string | null = null;
  let truncated = false;

  while (pages.length < FETCH_CAP_PER_DB) {
    const pageSize = Math.min(100, FETCH_CAP_PER_DB - pages.length);
    const res = await fetch(
      `https://api.notion.com/v1/databases/${databaseId}/query`,
      {
        method: "POST",
        headers: notionHeaders(token),
        body: JSON.stringify({
          page_size: pageSize,
          start_cursor: cursor ?? undefined,
          sorts: [
            { timestamp: "last_edited_time", direction: "descending" },
          ],
        }),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const body = await res.text();
      return {
        pages,
        truncated,
        error: `${label}: Notion API ${res.status}: ${body.slice(0, 280)}`,
      };
    }

    const json = (await res.json()) as NotionQueryResult;
    pages.push(...(json.results ?? []));
    if (!json.has_more || !json.next_cursor) break;
    cursor = json.next_cursor;
    if (pages.length >= FETCH_CAP_PER_DB && json.has_more) {
      truncated = true;
      break;
    }
  }

  return { pages, truncated, error: null };
}

async function fetchNotionPages(token: string): Promise<{
  pages: Array<
    NonNullable<NotionQueryResult["results"]>[number] & {
      __source_channel?: "bark" | "google" | "meta";
    }
  >;
  truncated: boolean;
  error: string | null;
}> {
  const pages: Array<
    NonNullable<NotionQueryResult["results"]>[number] & {
      __source_channel?: "bark" | "google" | "meta";
    }
  > = [];
  let truncated = false;
  const errors: string[] = [];

  for (const source of NOTION_RP_SOURCE_DATABASES) {
    const part = await fetchNotionPagesFromDb(token, source.id, source.label);
    if (part.error) {
      errors.push(part.error);
      continue;
    }
    for (const page of part.pages) {
      pages.push({ ...page, __source_channel: source.channel });
    }
    if (part.truncated) truncated = true;
  }

  if (pages.length === 0 && errors.length > 0) {
    return { pages, truncated, error: errors.join(" | ") };
  }

  // Partial source failures: still upsert what we got (provision needs Google Ads/Meta)
  return { pages, truncated, error: null };
}

async function upsertContacts(rows: PipelineContactMapped[]) {
  const admin = getSupabaseAdminClient();
  const syncedAt = new Date().toISOString();

  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK).map((r) => ({
      ...r,
      synced_at: syncedAt,
      // never wipe loh_user_id / client_provision_error on upsert
    }));

    // Upsert core fields; preserve loh_user_id via ignoreDuplicates false + selective update
    const { error } = await admin.from("notion_pipeline_contacts").upsert(
      chunk.map((r) => ({
        notion_page_id: r.notion_page_id,
        name: r.name,
        status: r.status,
        status_set: r.status_set,
        status_eg: r.status_eg,
        setter_names: r.setter_names,
        eg_names: r.eg_names,
        therapeut_notion: r.therapeut_notion,
        rp: r.rp,
        rp_select: r.rp_select,
        terminated_at: r.terminated_at,
        email: r.email,
        phone: r.phone,
        therapieart: r.therapieart,
        infotext: r.infotext,
        credits: r.credits,
        notion_url: r.notion_url,
        raw_properties: r.raw_properties as Json,
        notion_last_edited: r.notion_last_edited,
        notion_created_at: r.notion_created_at,
        archived: r.archived,
        source_channel: r.source_channel,
        synced_at: syncedAt,
      })),
      { onConflict: "notion_page_id" }
    );

    if (error) throw new Error(error.message);
  }
}

type TherapistRow = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  display_alias: string | null;
};

function matchTherapist(
  notionName: string,
  therapists: TherapistRow[]
): TherapistRow | null {
  const target = norm(notionName);
  if (!target) return null;

  const scored = therapists
    .map((t) => {
      const aliases = [
        t.display_alias,
        t.first_name,
        [t.first_name, t.last_name].filter(Boolean).join(" "),
        t.last_name,
      ]
        .filter((x): x is string => Boolean(x && x.trim()))
        .map(norm);

      let score = 0;
      for (const a of aliases) {
        if (a === target) score = Math.max(score, 100);
        else if (a.startsWith(target) || target.startsWith(a))
          score = Math.max(score, 80);
        else if (a.includes(target) || target.includes(a))
          score = Math.max(score, 60);
      }
      return { t, score };
    })
    .filter((x) => x.score >= 60)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return null;
  if (scored.length > 1 && scored[0].score === scored[1].score) return null;
  return scored[0].t;
}

async function loadTherapists(): Promise<TherapistRow[]> {
  const admin = getSupabaseAdminClient();
  const { data: primary } = await admin
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .eq("role", "therapist");

  const { data: extra } = await admin
    .from("profile_extra_roles")
    .select("user_id")
    .eq("role", "therapist");

  const ids = new Set<string>([
    ...(primary ?? []).map((p) => p.user_id),
    ...(extra ?? []).map((p) => p.user_id),
  ]);

  if (ids.size === 0) return primary ?? [];

  const { data: all } = await admin
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .in("user_id", [...ids]);

  return all ?? [];
}

/**
 * Softlaunch: Notion RP bezahlt + noch kein LOH-User → Lead-Akte + EG zuweisen.
 * (Therapeut-Feld-Provision ist Softlaunch deferred.)
 */
export async function provisionLeadsFromNotionRp(opts?: {
  limit?: number;
  /** Page body/comments — slow; default off for bulk/open path */
  fetchPageExtras?: boolean;
}): Promise<{ provisioned: number; errors: string[] }> {
  const admin = getSupabaseAdminClient();
  const egStaff = await loadEgStaff();
  const errors: string[] = [];
  let provisioned = 0;
  const limit = opts?.limit ?? 200;
  const withExtras = opts?.fetchPageExtras === true;

  const { data: pending, error } = await admin
    .from("notion_pipeline_contacts")
    .select(
      "notion_page_id, name, email, phone, therapieart, infotext, eg_names, setter_names, rp, rp_select, terminated_at, credits, status, status_set, status_eg, source_channel, loh_user_id, notion_last_edited"
    )
    .is("loh_user_id", null)
    .eq("archived", false)
    .or(
      "rp.eq.true,rp_select.ilike.Yes,rp_select.ilike.Ja,rp_select.ilike.bezahlt"
    )
    .order("notion_last_edited", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  if (!pending?.length) return { provisioned: 0, errors };

  for (const row of pending) {
    if (!isNotionRpPaid(row.rp, row.rp_select)) continue;
    const egRaw = row.eg_names?.split(",")[0]?.trim() ?? "";
    const egMatch = egRaw ? matchTherapist(egRaw, egStaff) : null;
    const setterDisplay = formatStaffDisplayName(row.setter_names);
    const egDisplay =
      formatStaffDisplayName(row.eg_names) ||
      (egMatch
        ? formatStaffDisplayName(
            egMatch.display_alias ||
              [egMatch.first_name, egMatch.last_name].filter(Boolean).join(" ")
          )
        : "");

    try {
      const pageExtras = withExtras
        ? await fetchNotionPageExtras(row.notion_page_id)
        : { bodyText: null, commentsText: null, addressHint: null };
      const result = await createLohLeadFromRpContact({
        notionPageId: row.notion_page_id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        therapieart: row.therapieart,
        infotext: row.infotext,
        erstgespraechlerUserId: egMatch?.user_id ?? null,
        setterName: setterDisplay || null,
        closerName: egDisplay || null,
        sessionStart: row.terminated_at,
        sideNote: pageExtras.commentsText || null,
        freeNotes: pageExtras.bodyText || null,
        address: pageExtras.addressHint || null,
        leadChannel:
          row.source_channel === "google" ||
          row.source_channel === "meta" ||
          row.source_channel === "bark"
            ? row.source_channel
            : "bark",
        rpSetAt: row.notion_last_edited,
        actorId: null,
        source: "notion_rp_sync",
      });
      if (!result.ok) {
        errors.push(`${row.name}: ${result.error}`);
        await admin
          .from("notion_pipeline_contacts")
          .update({ client_provision_error: result.error })
          .eq("notion_page_id", row.notion_page_id);
        continue;
      }
      if (!egMatch && row.eg_names?.trim()) {
        errors.push(
          `${row.name}: EG „${row.eg_names}“ nicht gematcht (Lead trotzdem angelegt)`
        );
      }
      provisioned += 1;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "RP-Provision fehlgeschlagen";
      errors.push(`${row.name}: ${msg}`);
      await admin
        .from("notion_pipeline_contacts")
        .update({ client_provision_error: msg })
        .eq("notion_page_id", row.notion_page_id);
    }
  }

  return { provisioned, errors };
}

/**
 * @deprecated Softlaunch: use provisionLeadsFromNotionRp. Kept for v2 / Hardlaunch.
 */
export async function provisionClientsFromNotionTherapeut(): Promise<{
  provisioned: number;
  errors: string[];
}> {
  const admin = getSupabaseAdminClient();
  const therapists = await loadTherapists();
  const errors: string[] = [];
  let provisioned = 0;

  const { data: pending, error } = await admin
    .from("notion_pipeline_contacts")
    .select(
      "notion_page_id, name, email, phone, therapieart, infotext, therapeut_notion, loh_user_id"
    )
    .not("therapeut_notion", "is", null)
    .is("loh_user_id", null)
    .eq("archived", false)
    .limit(200);

  if (error) throw new Error(error.message);
  if (!pending?.length) return { provisioned: 0, errors };

  for (const row of pending) {
    const therapeut = (row.therapeut_notion ?? "").trim();
    if (!therapeut) continue;

    const match = matchTherapist(therapeut, therapists);
    if (!match) {
      const msg = `Therapeut „${therapeut}“ nicht in LOH gematcht`;
      errors.push(`${row.name}: ${msg}`);
      await admin
        .from("notion_pipeline_contacts")
        .update({ client_provision_error: msg })
        .eq("notion_page_id", row.notion_page_id);
      continue;
    }

    try {
      const result = await createLohClientFromContact({
        notionPageId: row.notion_page_id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        therapieart: row.therapieart,
        infotext: row.infotext,
        therapistUserId: match.user_id,
        actorId: null,
        source: "notion_therapeut_sync",
      });
      if (!result.ok) {
        errors.push(`${row.name}: ${result.error}`);
        await admin
          .from("notion_pipeline_contacts")
          .update({ client_provision_error: result.error })
          .eq("notion_page_id", row.notion_page_id);
        continue;
      }
      provisioned += 1;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Provision fehlgeschlagen";
      errors.push(`${row.name}: ${msg}`);
      await admin
        .from("notion_pipeline_contacts")
        .update({ client_provision_error: msg })
        .eq("notion_page_id", row.notion_page_id);
    }
  }

  return { provisioned, errors };
}

async function loadEgStaff(): Promise<TherapistRow[]> {
  const admin = getSupabaseAdminClient();
  const { data: primary } = await admin
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .in("role", ["erstgespraechler", "therapist", "admin"]);

  const { data: extra } = await admin
    .from("profile_extra_roles")
    .select("user_id")
    .in("role", ["erstgespraechler", "therapist"]);

  const ids = new Set<string>([
    ...(primary ?? []).map((p) => p.user_id),
    ...(extra ?? []).map((p) => p.user_id),
  ]);
  if (ids.size === 0) return primary ?? [];

  const { data: all } = await admin
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .in("user_id", [...ids]);
  return all ?? [];
}

type NotionPageExtras = {
  bodyText: string | null;
  commentsText: string | null;
  addressHint: string | null;
};

function plainRichText(
  rich: { plain_text?: string }[] | undefined
): string {
  return (rich ?? []).map((t) => t.plain_text ?? "").join("").trim();
}

/** Page body + comments for one Notion contact (best-effort; never throws). */
async function fetchNotionPageExtras(
  pageId: string
): Promise<NotionPageExtras> {
  const empty: NotionPageExtras = {
    bodyText: null,
    commentsText: null,
    addressHint: null,
  };
  const token = process.env.NOTION_ACCESS_TOKEN?.trim();
  if (!token) return empty;

  try {
    const headers = notionHeaders(token);
    const bodyParts: string[] = [];
    let cursor: string | null = null;
    for (let i = 0; i < 5; i += 1) {
      const url = new URL(
        `https://api.notion.com/v1/blocks/${pageId}/children`
      );
      url.searchParams.set("page_size", "50");
      if (cursor) url.searchParams.set("start_cursor", cursor);
      const res = await fetch(url, { headers, cache: "no-store" });
      if (!res.ok) break;
      const json = (await res.json()) as {
        results?: {
          type?: string;
          paragraph?: { rich_text?: { plain_text?: string }[] };
          heading_1?: { rich_text?: { plain_text?: string }[] };
          heading_2?: { rich_text?: { plain_text?: string }[] };
          heading_3?: { rich_text?: { plain_text?: string }[] };
          bulleted_list_item?: { rich_text?: { plain_text?: string }[] };
          numbered_list_item?: { rich_text?: { plain_text?: string }[] };
          callout?: { rich_text?: { plain_text?: string }[] };
          quote?: { rich_text?: { plain_text?: string }[] };
          to_do?: { rich_text?: { plain_text?: string }[] };
        }[];
        has_more?: boolean;
        next_cursor?: string | null;
      };
      for (const block of json.results ?? []) {
        const type = block.type ?? "";
        const rich =
          (
            block as Record<
              string,
              { rich_text?: { plain_text?: string }[] } | undefined
            >
          )[type]?.rich_text ?? [];
        const text = plainRichText(rich);
        if (text) bodyParts.push(text);
      }
      if (!json.has_more || !json.next_cursor) break;
      cursor = json.next_cursor;
    }

    const bodyText = bodyParts.join("\n").trim() || null;
    let addressHint: string | null = null;
    if (bodyText) {
      const addr = bodyText.match(
        /(?:adresse|address|wohnsitz)\s*[:\-]?\s*([^\n]{8,120})/i
      );
      if (addr?.[1]) addressHint = addr[1].trim();
      else {
        const street = bodyText.match(
          /\b([A-ZÄÖÜ][a-zäöüß\-]+(?:str(?:aße|\.)?|weg|platz|allee)\s+\d+[a-zA-Z]?[^\n]{0,40})/
        );
        if (street?.[1]) addressHint = street[1].trim();
      }
    }

    let commentsText: string | null = null;
    try {
      const cRes = await fetch(
        `https://api.notion.com/v1/comments?block_id=${encodeURIComponent(pageId)}`,
        { headers, cache: "no-store" }
      );
      if (cRes.ok) {
        const cJson = (await cRes.json()) as {
          results?: {
            rich_text?: { plain_text?: string }[];
            created_by?: { name?: string | null };
          }[];
        };
        const lines = (cJson.results ?? [])
          .map((c) => {
            const t = plainRichText(c.rich_text);
            if (!t) return "";
            const who = c.created_by?.name?.trim();
            return who ? `${who}: ${t}` : t;
          })
          .filter(Boolean);
        commentsText = lines.length ? lines.join("\n") : null;
      }
    } catch {
      /* comments optional */
    }

    return { bodyText, commentsText, addressHint };
  } catch {
    return empty;
  }
}

/** Softlaunch: RP → Lead (kein Therapeut). */
export async function createLohLeadFromRpContact(input: {
  notionPageId: string;
  name: string;
  email: string | null;
  phone: string | null;
  therapieart: string | null;
  infotext: string | null;
  erstgespraechlerUserId: string | null;
  setterName?: string | null;
  closerName?: string | null;
  sessionStart?: string | null;
  sideNote?: string | null;
  freeNotes?: string | null;
  address?: string | null;
  leadChannel?: "bark" | "google" | "meta" | null;
  /** Notion last_edited when RP was seen — for Historie */
  rpSetAt?: string | null;
  actorId: string | null;
  source: string;
}): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const admin = getSupabaseAdminClient();

  const { data: existing } = await admin
    .from("notion_pipeline_contacts")
    .select("loh_user_id")
    .eq("notion_page_id", input.notionPageId)
    .maybeSingle();

  if (existing?.loh_user_id) {
    const { data: clientRow } = await admin
      .from("clients")
      .select("intake_data, erstgespraechler_user_id")
      .eq("user_id", existing.loh_user_id)
      .maybeSingle();
    const prev =
      clientRow?.intake_data &&
      typeof clientRow.intake_data === "object" &&
      !Array.isArray(clientRow.intake_data)
        ? (clientRow.intake_data as Record<string, unknown>)
        : {};
    const patch: Record<string, unknown> = { ...prev };
    if (input.setterName && !prev.setter_name) patch.setter_name = input.setterName;
    if (input.closerName && !prev.closer_name) patch.closer_name = input.closerName;
    if (input.infotext && !prev.notion_infotext) {
      patch.notion_infotext = input.infotext;
      // Nur freier Setter-Kommentar → Probleme; Bark-Fragebogen bleibt Infotext
      if (
        !prev.problems &&
        !looksLikeBarkQuestionnaire(input.infotext)
      ) {
        patch.problems = input.infotext;
      }
    }
    if (input.phone && !prev.phone) patch.phone = input.phone;
    if (input.email && !prev.email) patch.email = input.email;
    if (input.therapieart && !prev.therapieart) patch.therapieart = input.therapieart;
    if (input.sessionStart && !prev.session_start) {
      patch.session_start = input.sessionStart;
    }
    if (input.sideNote && !prev.side_note) patch.side_note = input.sideNote;
    if (input.freeNotes && !prev.free_notes) patch.free_notes = input.freeNotes;
    if (input.address && !prev.address) patch.address = input.address;
    if (input.leadChannel && !prev.lead_channel) {
      patch.lead_channel = input.leadChannel;
    }

    const updates: Record<string, unknown> = {
      intake_data: patch as Json,
      updated_at: new Date().toISOString(),
    };
    if (input.erstgespraechlerUserId && !clientRow?.erstgespraechler_user_id) {
      updates.erstgespraechler_user_id = input.erstgespraechlerUserId;
    }
    await admin.from("clients").update(updates).eq("user_id", existing.loh_user_id);
    return { ok: true, userId: existing.loh_user_id };
  }

  const email = (input.email?.trim().toLowerCase() ||
    syntheticEmail(input.notionPageId)).toLowerCase();
  const { firstName, lastName } = splitName(input.name || "Kontakt");

  let userId: string | null = null;
  const { data: authData, error: authError } =
    await admin.auth.admin.createUser({
      email,
      password: randomPassword(),
      email_confirm: true,
    });

  if (authData?.user) {
    userId = authData.user.id;
  } else if (
    authError &&
    /already|registered|exists/i.test(authError.message ?? "")
  ) {
    for (let page = 1; page <= 20 && !userId; page += 1) {
      const { data: listed } = await admin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      const found = listed?.users?.find(
        (u) => (u.email ?? "").toLowerCase() === email
      );
      if (found) userId = found.id;
      if (!listed?.users?.length || listed.users.length < 200) break;
    }
    if (!userId) {
      return {
        ok: false,
        error: "E-Mail existiert, User konnte nicht aufgelöst werden.",
      };
    }
  } else {
    return {
      ok: false,
      error: authError?.message ?? "Auth-User anlegen fehlgeschlagen",
    };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("user_id, role")
    .eq("user_id", userId)
    .maybeSingle();

  if (!profile) {
    const { error: profileError } = await admin.from("profiles").insert({
      user_id: userId,
      role: "client",
      first_name: firstName,
      last_name: lastName,
    });
    if (profileError) {
      return { ok: false, error: profileError.message };
    }
  } else if (profile.role !== "client") {
    return {
      ok: false,
      error: `E-Mail gehört bereits zu Rolle „${profile.role}“`,
    };
  }

  const now = new Date().toISOString();
  const { data: clientRow } = await admin
    .from("clients")
    .select("user_id, intake_data, pipeline_status, therapist_user_id")
    .eq("user_id", userId)
    .maybeSingle();

  const prev =
    clientRow?.intake_data &&
    typeof clientRow.intake_data === "object" &&
    !Array.isArray(clientRow.intake_data)
      ? (clientRow.intake_data as Record<string, unknown>)
      : {};

  const intake = {
    ...prev,
    email: email || prev.email,
    phone: input.phone || prev.phone,
    therapieart: input.therapieart || prev.therapieart,
    notion_page_id: input.notionPageId,
    notion_infotext: input.infotext || prev.notion_infotext,
    problems:
      prev.problems ||
      (input.infotext && !looksLikeBarkQuestionnaire(input.infotext)
        ? input.infotext
        : undefined),
    setter_name: input.setterName || prev.setter_name,
    closer_name: input.closerName || prev.closer_name,
    session_start: input.sessionStart || prev.session_start,
    side_note: input.sideNote || prev.side_note,
    free_notes: input.freeNotes || prev.free_notes,
    address: input.address || prev.address,
    lead_channel: input.leadChannel || prev.lead_channel || "bark",
    source: prev.source ?? input.source,
  } as unknown as Json;

  // Don't downgrade existing clients; only create/update as lead if not already client with therapist
  const alreadyClient =
    clientRow?.pipeline_status === "client" ||
    Boolean(clientRow?.therapist_user_id);

  if (clientRow) {
    const { error } = await admin
      .from("clients")
      .update({
        erstgespraechler_user_id: input.erstgespraechlerUserId,
        pipeline_status: alreadyClient ? clientRow.pipeline_status : "lead",
        intake_data: intake,
        updated_at: now,
      })
      .eq("user_id", userId);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await admin.from("clients").insert({
      user_id: userId,
      therapist_user_id: null,
      erstgespraechler_user_id: input.erstgespraechlerUserId,
      pipeline_status: "lead",
      is_paid: true,
      access_revoked: false,
      intake_data: intake,
      created_at: now,
      updated_at: now,
    });
    if (error) return { ok: false, error: error.message };
  }

  await admin
    .from("notion_pipeline_contacts")
    .update({
      loh_user_id: userId,
      client_provision_error: null,
    })
    .eq("notion_page_id", input.notionPageId);

  await admin.from("audit_logs").insert({
    actor_id: input.actorId,
    action: "notion_rp_provisioned_lead",
    entity: "clients",
    entity_id: userId,
    before: null,
    after: {
      notion_page_id: input.notionPageId,
      erstgespraechler_user_id: input.erstgespraechlerUserId,
      setter_name: input.setterName,
      closer_name: input.closerName,
      rp_set_at: input.rpSetAt ?? now,
      source: input.source,
      email,
    },
  });

  await admin.from("audit_logs").insert({
    actor_id: input.actorId,
    action: "notion_rp_checked",
    entity: "clients",
    entity_id: userId,
    before: { rp: false },
    after: {
      rp: true,
      at: input.rpSetAt ?? now,
      notion_page_id: input.notionPageId,
    },
  });

  return { ok: true, userId };
}

export async function createLohClientFromContact(input: {
  notionPageId: string;
  name: string;
  email: string | null;
  phone: string | null;
  therapieart: string | null;
  infotext: string | null;
  therapistUserId: string;
  actorId: string | null;
  source: string;
}): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const admin = getSupabaseAdminClient();

  const { data: existing } = await admin
    .from("notion_pipeline_contacts")
    .select("loh_user_id")
    .eq("notion_page_id", input.notionPageId)
    .maybeSingle();

  if (existing?.loh_user_id) {
    return { ok: true, userId: existing.loh_user_id };
  }

  const email = (input.email?.trim().toLowerCase() ||
    syntheticEmail(input.notionPageId)).toLowerCase();
  const { firstName, lastName } = splitName(input.name || "Kontakt");

  let userId: string | null = null;
  const { data: authData, error: authError } =
    await admin.auth.admin.createUser({
      email,
      password: randomPassword(),
      email_confirm: true,
    });

  if (authData?.user) {
    userId = authData.user.id;
  } else if (
    authError &&
    /already|registered|exists/i.test(authError.message ?? "")
  ) {
    // Find existing auth user by email (paginate only on collision)
    for (let page = 1; page <= 20 && !userId; page += 1) {
      const { data: listed } = await admin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      const found = listed?.users?.find(
        (u) => (u.email ?? "").toLowerCase() === email
      );
      if (found) userId = found.id;
      if (!listed?.users?.length || listed.users.length < 200) break;
    }
    if (!userId) {
      return {
        ok: false,
        error: "E-Mail existiert, User konnte nicht aufgelöst werden.",
      };
    }
  } else {
    return {
      ok: false,
      error: authError?.message ?? "Auth-User anlegen fehlgeschlagen",
    };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("user_id, role")
    .eq("user_id", userId)
    .maybeSingle();

  if (!profile) {
    const { error: profileError } = await admin.from("profiles").insert({
      user_id: userId,
      role: "client",
      first_name: firstName,
      last_name: lastName,
    });
    if (profileError) {
      return { ok: false, error: profileError.message };
    }
  } else if (profile.role !== "client") {
    return {
      ok: false,
      error: `E-Mail gehört bereits zu Rolle „${profile.role}“`,
    };
  }

  const now = new Date().toISOString();

  const { data: clientRow } = await admin
    .from("clients")
    .select("user_id, intake_data")
    .eq("user_id", userId)
    .maybeSingle();

  const prev =
    clientRow?.intake_data &&
    typeof clientRow.intake_data === "object" &&
    !Array.isArray(clientRow.intake_data)
      ? (clientRow.intake_data as Record<string, unknown>)
      : {};

  // Merge — never wipe Milanote Side Notes / Probleme with Notion provision
  const intake = {
    ...prev,
    email: email || prev.email,
    phone: input.phone || prev.phone,
    therapieart: input.therapieart || prev.therapieart,
    notion_page_id: input.notionPageId,
    notion_infotext: input.infotext || prev.notion_infotext,
    source: prev.source ?? input.source,
  } as unknown as Json;

  if (clientRow) {
    const { error } = await admin
      .from("clients")
      .update({
        therapist_user_id: input.therapistUserId,
        pipeline_status: "client",
        intake_data: intake,
        updated_at: now,
      })
      .eq("user_id", userId);
    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await admin.from("clients").insert({
      user_id: userId,
      therapist_user_id: input.therapistUserId,
      pipeline_status: "client",
      is_paid: false,
      access_revoked: false,
      intake_data: intake,
      created_at: now,
      updated_at: now,
    });
    if (error) return { ok: false, error: error.message };
  }

  await ensureTherapySessionsSeeded(admin, userId);

  await admin
    .from("notion_pipeline_contacts")
    .update({
      loh_user_id: userId,
      client_provision_error: null,
    })
    .eq("notion_page_id", input.notionPageId);

  await admin.from("audit_logs").insert({
    actor_id: input.actorId,
    action: "notion_contact_provisioned_client",
    entity: "clients",
    entity_id: userId,
    before: null,
    after: {
      notion_page_id: input.notionPageId,
      therapist_user_id: input.therapistUserId,
      source: input.source,
      email,
    },
  });

  return { ok: true, userId };
}

export async function syncNotionPipeline(opts?: {
  source?: string;
  /** Softlaunch: RP→Lead. Legacy therapeut provision only if explicitly true + provisionMode. */
  provisionClients?: boolean;
  provisionMode?: "rp_leads" | "therapeut_clients" | "none";
}): Promise<PipelineSyncResult> {
  const startedAt = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  const source = opts?.source ?? "cron";
  const provisionClients = opts?.provisionClients !== false;
  const provisionMode =
    opts?.provisionMode ??
    (provisionClients ? "rp_leads" : "none");

  const { data: runRow, error: runInsertError } = await admin
    .from("notion_sync_runs")
    .insert({
      started_at: startedAt,
      ok: false,
      source,
      rows_upserted: 0,
      rows_scanned: 0,
      clients_provisioned: 0,
    })
    .select("id")
    .single();

  if (runInsertError) {
    return {
      ok: false,
      rowsScanned: 0,
      rowsUpserted: 0,
      clientsProvisioned: 0,
      error: runInsertError.message,
      startedAt,
      finishedAt: new Date().toISOString(),
      truncated: false,
    };
  }

  const token = process.env.NOTION_ACCESS_TOKEN?.trim();
  if (!token) {
    const finishedAt = new Date().toISOString();
    await admin
      .from("notion_sync_runs")
      .update({
        finished_at: finishedAt,
        ok: false,
        error: "NOTION_ACCESS_TOKEN fehlt",
      })
      .eq("id", runRow.id);
    return {
      ok: false,
      rowsScanned: 0,
      rowsUpserted: 0,
      clientsProvisioned: 0,
      error: "NOTION_ACCESS_TOKEN fehlt",
      startedAt,
      finishedAt,
      truncated: false,
    };
  }

  try {
    const { pages, truncated, error } = await fetchNotionPages(token);
    if (error) throw new Error(error);

    const mapped = pages.map((page) =>
      mapNotionPageToContact(page, page.__source_channel ?? "bark")
    );
    await upsertContacts(mapped);

    let clientsProvisioned = 0;
    let provisionErrors: string[] = [];
    if (provisionMode === "rp_leads") {
      const prov = await provisionLeadsFromNotionRp();
      clientsProvisioned = prov.provisioned;
      provisionErrors = prov.errors;
    } else if (provisionMode === "therapeut_clients") {
      const prov = await provisionClientsFromNotionTherapeut();
      clientsProvisioned = prov.provisioned;
      provisionErrors = prov.errors;
    }

    const finishedAt = new Date().toISOString();
    await admin
      .from("notion_sync_runs")
      .update({
        finished_at: finishedAt,
        ok: true,
        rows_scanned: pages.length,
        rows_upserted: mapped.length,
        clients_provisioned: clientsProvisioned,
        error:
          provisionErrors.length > 0
            ? provisionErrors.slice(0, 5).join(" | ")
            : null,
        meta: {
          truncated,
          provisionErrorCount: provisionErrors.length,
        },
      })
      .eq("id", runRow.id);

    return {
      ok: true,
      rowsScanned: pages.length,
      rowsUpserted: mapped.length,
      clientsProvisioned,
      error:
        provisionErrors.length > 0
          ? provisionErrors.slice(0, 3).join(" | ")
          : null,
      startedAt,
      finishedAt,
      truncated,
    };
  } catch (e) {
    const finishedAt = new Date().toISOString();
    const message = e instanceof Error ? e.message : "Sync fehlgeschlagen";
    await admin
      .from("notion_sync_runs")
      .update({
        finished_at: finishedAt,
        ok: false,
        error: message,
      })
      .eq("id", runRow.id);
    return {
      ok: false,
      rowsScanned: 0,
      rowsUpserted: 0,
      clientsProvisioned: 0,
      error: message,
      startedAt,
      finishedAt,
      truncated: false,
    };
  }
}
