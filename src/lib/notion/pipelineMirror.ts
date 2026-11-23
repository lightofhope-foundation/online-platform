import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import type {
  PipelineBoardLead,
  PipelineBoardLeadDetail,
  PipelineLeadField,
} from "@/lib/notion/pipelineDb";

export type MirrorContactRow = {
  notion_page_id: string;
  name: string;
  status: string | null;
  status_set: string | null;
  status_eg: string | null;
  setter_names: string | null;
  eg_names: string | null;
  therapeut_notion: string | null;
  rp: boolean | null;
  rp_select: string | null;
  terminated_at: string | null;
  email: string | null;
  phone: string | null;
  therapieart: string | null;
  infotext: string | null;
  credits: number | null;
  notion_url: string | null;
  raw_properties: Record<string, unknown> | null;
  notion_last_edited: string | null;
  notion_created_at: string | null;
  synced_at: string | null;
  loh_user_id: string | null;
  client_provision_error: string | null;
  archived: boolean;
};

function rowToLead(row: MirrorContactRow): PipelineBoardLead {
  return {
    id: row.notion_page_id,
    name: row.name || "(ohne Titel)",
    status: row.status,
    statusSet: row.status_set,
    statusEg: row.status_eg,
    setter: row.setter_names,
    eg: row.eg_names,
    therapist: row.therapeut_notion,
    rp: row.rp,
    rpSelect: row.rp_select,
    terminatedAt: row.terminated_at,
    lastEdited: row.notion_last_edited,
    url: row.notion_url,
    email: row.email,
    phone: row.phone,
    therapieart: row.therapieart,
    infotext: row.infotext,
    credits: row.credits,
    lohUserId: row.loh_user_id,
    isClient: Boolean(row.loh_user_id),
    clientProvisionError: row.client_provision_error,
  };
}

function fieldsFromRaw(
  raw: Record<string, unknown> | null | undefined
): PipelineLeadField[] {
  if (!raw || typeof raw !== "object") return [];
  return Object.entries(raw)
    .filter(([, v]) => v != null && String(v).trim() !== "")
    .map(([key, value]) => ({ key, value: String(value) }))
    .sort((a, b) => a.key.localeCompare(b.key, "de"));
}

export async function fetchMirroredPipelineLeads(): Promise<{
  leads: PipelineBoardLead[];
  error: string | null;
  syncedAt: string | null;
  count: number;
}> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("notion_pipeline_contacts")
    .select(
      "notion_page_id, name, status, status_set, status_eg, setter_names, eg_names, therapeut_notion, rp, rp_select, terminated_at, email, phone, therapieart, infotext, credits, notion_url, notion_last_edited, loh_user_id, client_provision_error, archived, synced_at"
    )
    .eq("archived", false)
    .order("notion_last_edited", { ascending: false })
    .limit(5000);

  if (error) {
    return { leads: [], error: error.message, syncedAt: null, count: 0 };
  }

  const rows = (data ?? []) as MirrorContactRow[];
  const syncedAt =
    rows.reduce<string | null>((max, r) => {
      if (!r.synced_at) return max;
      if (!max || r.synced_at > max) return r.synced_at;
      return max;
    }, null) ?? null;

  return {
    leads: rows.map(rowToLead),
    error: null,
    syncedAt,
    count: rows.length,
  };
}

export async function fetchMirroredPipelineLeadById(
  pageId: string
): Promise<{
  lead: PipelineBoardLeadDetail | null;
  error: string | null;
}> {
  const admin = getSupabaseAdminClient();
  const id = pageId.trim();
  if (!id) return { lead: null, error: "Ungültige ID." };

  const { data, error } = await admin
    .from("notion_pipeline_contacts")
    .select("*")
    .eq("notion_page_id", id)
    .maybeSingle();

  if (error) return { lead: null, error: error.message };
  if (!data) return { lead: null, error: null };

  const row = data as MirrorContactRow;
  const base = rowToLead(row);
  return {
    lead: {
      ...base,
      fields: fieldsFromRaw(row.raw_properties),
      createdTime: row.notion_created_at,
      syncedAt: row.synced_at,
    },
    error: null,
  };
}

export async function fetchLastPipelineSyncRun(): Promise<{
  finishedAt: string | null;
  ok: boolean | null;
  rowsUpserted: number | null;
  error: string | null;
}> {
  const admin = getSupabaseAdminClient();
  const { data } = await admin
    .from("notion_sync_runs")
    .select("finished_at, ok, rows_upserted, error")
    .eq("source", "pipeline")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // Also accept cron/refresh sources
  if (!data) {
    const { data: anyRun } = await admin
      .from("notion_sync_runs")
      .select("finished_at, ok, rows_upserted, error")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      finishedAt: anyRun?.finished_at ?? null,
      ok: anyRun?.ok ?? null,
      rowsUpserted: anyRun?.rows_upserted ?? null,
      error: anyRun?.error ?? null,
    };
  }

  return {
    finishedAt: data.finished_at ?? null,
    ok: data.ok ?? null,
    rowsUpserted: data.rows_upserted ?? null,
    error: data.error ?? null,
  };
}
