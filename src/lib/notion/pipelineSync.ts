import { randomBytes } from "crypto";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import type { Json } from "@/lib/database.types";
import { ensureTherapySessionsSeeded } from "@/lib/therapySessions";
import {
  mapNotionPageToContact,
  notionHeaders,
  NOTION_PIPELINE_DATABASE_ID,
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

const FETCH_CAP = 5000;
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

function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Kontakt", lastName: "Notion" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "—" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

function syntheticEmail(pageId: string): string {
  const compact = pageId.replace(/-/g, "").slice(0, 16);
  return `notion-${compact}@contacts.loh.internal`;
}

function randomPassword(): string {
  return `Loh!${randomBytes(12).toString("base64url")}`;
}

async function fetchNotionPages(token: string): Promise<{
  pages: NonNullable<NotionQueryResult["results"]>;
  truncated: boolean;
  error: string | null;
}> {
  const pages: NonNullable<NotionQueryResult["results"]> = [];
  let cursor: string | null = null;
  let truncated = false;

  while (pages.length < FETCH_CAP) {
    const pageSize = Math.min(100, FETCH_CAP - pages.length);
    const res = await fetch(
      `https://api.notion.com/v1/databases/${NOTION_PIPELINE_DATABASE_ID}/query`,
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
        error: `Notion API ${res.status}: ${body.slice(0, 280)}`,
      };
    }

    const json = (await res.json()) as NotionQueryResult;
    pages.push(...(json.results ?? []));
    if (!json.has_more || !json.next_cursor) break;
    cursor = json.next_cursor;
    if (pages.length >= FETCH_CAP && json.has_more) {
      truncated = true;
      break;
    }
  }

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
 * Notion Therapeut gesetzt + noch kein LOH-Klient → Auth-User + client anlegen.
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
  } as Json;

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
  provisionClients?: boolean;
}): Promise<PipelineSyncResult> {
  const startedAt = new Date().toISOString();
  const admin = getSupabaseAdminClient();
  const source = opts?.source ?? "cron";
  const provisionClients = opts?.provisionClients !== false;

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

    const mapped = pages.map(mapNotionPageToContact);
    await upsertContacts(mapped);

    let clientsProvisioned = 0;
    let provisionErrors: string[] = [];
    if (provisionClients) {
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
