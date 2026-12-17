import { randomBytes } from "crypto";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import type { Json } from "@/lib/database.types";
import { formatStaffDisplayName } from "@/lib/displayPersonName";
import {
  looksLikeBarkQuestionnaire,
} from "@/lib/leadVault";
import { ensureTherapySessionsSeeded } from "@/lib/therapySessions";
import {
  isNotionRpPaid,
  mapNotionPageToContact,
  notionHeaders,
  NOTION_RP_SOURCE_DATABASES,
  type NotionProp,
  type PipelineContactMapped,
} from "@/lib/notion/pipelineDb";
import {
  fetchNotionPageBodySections,
  type NotionPageBodySections,
} from "@/lib/notion/notionPageBody";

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

export { looksLikeBarkQuestionnaire };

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

function emptyPageExtras(): NotionPageBodySections {
  return {
    bodyText: null,
    commentsText: null,
    addressHint: null,
    problems: null,
    sideNote: null,
    goals: null,
    expectations: null,
    valueSet: null,
    consequences: null,
    therapistNotes: null,
  };
}

function isBlankIntake(value: unknown): boolean {
  return typeof value !== "string" || !value.trim();
}

/**
 * Softlaunch: Notion RP bezahlt + noch kein LOH-User → Lead-Akte + EG zuweisen.
 * Page-Body (Probleme / Side Notes / …) wird standardmäßig mitgeholt.
 */
export async function provisionLeadsFromNotionRp(opts?: {
  limit?: number;
  /** Page body sections — default ON (RP ⇒ volle Akte). Set false only for cheap probes. */
  fetchPageExtras?: boolean;
}): Promise<{ provisioned: number; errors: string[] }> {
  const admin = getSupabaseAdminClient();
  const egStaff = await loadEgStaff();
  const errors: string[] = [];
  let provisioned = 0;
  const limit = opts?.limit ?? 200;
  const withExtras = opts?.fetchPageExtras !== false;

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
        ? await fetchNotionPageBodySections(row.notion_page_id)
        : emptyPageExtras();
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
        problems: pageExtras.problems || null,
        sideNote: pageExtras.sideNote || null,
        freeNotes: pageExtras.therapistNotes || null,
        address: pageExtras.addressHint || null,
        goals: pageExtras.goals || null,
        expectations: pageExtras.expectations || null,
        valueSet: pageExtras.valueSet || null,
        consequences: pageExtras.consequences || null,
        therapistNotes: pageExtras.therapistNotes || null,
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
 * RP bereits provisioniert, aber Akte ohne Body-Felder → Notion-Seite nachziehen.
 * Fill-empty-only (überschreibt keine manuell gepflegten Texte).
 */
export async function backfillNotionBodyForExistingRpLeads(opts?: {
  limit?: number;
}): Promise<{ updated: number; errors: string[] }> {
  const admin = getSupabaseAdminClient();
  const limit = opts?.limit ?? 40;
  const errors: string[] = [];
  let updated = 0;

  const { data: rows, error } = await admin
    .from("notion_pipeline_contacts")
    .select("notion_page_id, name, loh_user_id, rp, rp_select")
    .not("loh_user_id", "is", null)
    .eq("archived", false)
    .or(
      "rp.eq.true,rp_select.ilike.Yes,rp_select.ilike.Ja,rp_select.ilike.bezahlt"
    )
    .order("notion_last_edited", { ascending: false })
    .limit(Math.max(limit * 3, 60));

  if (error) throw new Error(error.message);
  if (!rows?.length) return { updated: 0, errors };

  for (const row of rows) {
    if (updated >= limit) break;
    if (!row.loh_user_id || !isNotionRpPaid(row.rp, row.rp_select)) continue;

    const { data: clientRow } = await admin
      .from("clients")
      .select("intake_data")
      .eq("user_id", row.loh_user_id)
      .maybeSingle();
    if (!clientRow) continue;

    const prev =
      clientRow.intake_data &&
      typeof clientRow.intake_data === "object" &&
      !Array.isArray(clientRow.intake_data)
        ? (clientRow.intake_data as Record<string, unknown>)
        : {};

    const needsBody =
      isBlankIntake(prev.problems) ||
      isBlankIntake(prev.side_note) ||
      isBlankIntake(prev.goals) ||
      isBlankIntake(prev.expectations) ||
      isBlankIntake(prev.value_set) ||
      isBlankIntake(prev.consequences) ||
      isBlankIntake(prev.free_notes);
    if (!needsBody) continue;

    try {
      const extras = await fetchNotionPageBodySections(row.notion_page_id);
      const patch: Record<string, unknown> = { ...prev };
      let changed = false;
      const fill = (key: string, value: string | null) => {
        if (!value?.trim() || !isBlankIntake(prev[key])) return;
        patch[key] = value.trim();
        changed = true;
      };
      fill("problems", extras.problems);
      fill("side_note", extras.sideNote);
      fill("goals", extras.goals);
      fill("expectations", extras.expectations);
      fill("value_set", extras.valueSet);
      fill("consequences", extras.consequences);
      fill("free_notes", extras.therapistNotes);
      fill("address", extras.addressHint);
      if (!changed) continue;

      const { error: upErr } = await admin
        .from("clients")
        .update({
          intake_data: patch as Json,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", row.loh_user_id);
      if (upErr) {
        errors.push(`${row.name}: ${upErr.message}`);
        continue;
      }
      updated += 1;
    } catch (e) {
      errors.push(
        `${row.name}: ${e instanceof Error ? e.message : "Body-Backfill fehlgeschlagen"}`
      );
    }
  }

  return { updated, errors };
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
  /** Notion page body section „Probleme“ */
  problems?: string | null;
  sideNote?: string | null;
  freeNotes?: string | null;
  address?: string | null;
  goals?: string | null;
  expectations?: string | null;
  valueSet?: string | null;
  consequences?: string | null;
  therapistNotes?: string | null;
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
    if (input.setterName && isBlankIntake(prev.setter_name)) {
      patch.setter_name = input.setterName;
    }
    if (input.closerName && isBlankIntake(prev.closer_name)) {
      patch.closer_name = input.closerName;
    }
    if (input.infotext && isBlankIntake(prev.notion_infotext)) {
      patch.notion_infotext = input.infotext;
    }
    // Body-Probleme hat Vorrang; sonst nur nicht-Bark-Infotext → Probleme
    if (input.problems && isBlankIntake(prev.problems)) {
      patch.problems = input.problems;
    } else if (
      input.infotext &&
      isBlankIntake(prev.problems) &&
      !looksLikeBarkQuestionnaire(input.infotext)
    ) {
      patch.problems = input.infotext;
    }
    if (input.phone && isBlankIntake(prev.phone)) patch.phone = input.phone;
    if (input.email && isBlankIntake(prev.email)) patch.email = input.email;
    if (input.therapieart && isBlankIntake(prev.therapieart)) {
      patch.therapieart = input.therapieart;
    }
    if (input.sessionStart && isBlankIntake(prev.session_start)) {
      patch.session_start = input.sessionStart;
    }
    if (input.sideNote && isBlankIntake(prev.side_note)) {
      patch.side_note = input.sideNote;
    }
    if (input.freeNotes && isBlankIntake(prev.free_notes)) {
      patch.free_notes = input.freeNotes;
    }
    if (input.address && isBlankIntake(prev.address)) {
      patch.address = input.address;
    }
    if (input.goals && isBlankIntake(prev.goals)) patch.goals = input.goals;
    if (input.expectations && isBlankIntake(prev.expectations)) {
      patch.expectations = input.expectations;
    }
    if (input.valueSet && isBlankIntake(prev.value_set)) {
      patch.value_set = input.valueSet;
    }
    if (input.consequences && isBlankIntake(prev.consequences)) {
      patch.consequences = input.consequences;
    }
    if (input.therapistNotes && isBlankIntake(prev.free_notes)) {
      patch.free_notes = input.therapistNotes;
    }
    if (input.leadChannel && isBlankIntake(prev.lead_channel)) {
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

  const problemsFromBody = input.problems?.trim() || null;
  const problemsFromInfotext =
    input.infotext && !looksLikeBarkQuestionnaire(input.infotext)
      ? input.infotext
      : null;
  const intake = {
    ...prev,
    email: email || prev.email,
    phone: input.phone || prev.phone,
    therapieart: input.therapieart || prev.therapieart,
    notion_page_id: input.notionPageId,
    notion_infotext: input.infotext || prev.notion_infotext,
    problems:
      (typeof prev.problems === "string" && prev.problems.trim()
        ? prev.problems
        : null) ||
      problemsFromBody ||
      problemsFromInfotext ||
      undefined,
    setter_name: input.setterName || prev.setter_name,
    closer_name: input.closerName || prev.closer_name,
    session_start: input.sessionStart || prev.session_start,
    side_note: input.sideNote || prev.side_note,
    free_notes:
      (typeof prev.free_notes === "string" && prev.free_notes.trim()
        ? prev.free_notes
        : null) ||
      input.therapistNotes ||
      input.freeNotes ||
      undefined,
    goals: input.goals || prev.goals,
    expectations: input.expectations || prev.expectations,
    value_set: input.valueSet || prev.value_set,
    consequences: input.consequences || prev.consequences,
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
      const prov = await provisionLeadsFromNotionRp({ fetchPageExtras: true });
      clientsProvisioned = prov.provisioned;
      provisionErrors = prov.errors;
      // Bestehende RP-Akten ohne Probleme/Side Note nachziehen (z. B. Jasmin)
      const backfill = await backfillNotionBodyForExistingRpLeads({
        limit: 40,
      });
      clientsProvisioned += backfill.updated;
      provisionErrors.push(...backfill.errors);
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
