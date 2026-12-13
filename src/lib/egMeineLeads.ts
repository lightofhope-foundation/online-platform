import type { SupabaseClient } from "@supabase/supabase-js";
import { encodeClientIdForUrl } from "@/lib/clientId";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { fetchLeadChannelLabelMap } from "@/lib/leadChannels";
import {
  isNotionRpPaid,
  LEAD_CHANNEL_META,
} from "@/lib/notion/pipelineDb";

export type EgMeineLeadRow = {
  user_id: string;
  client_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  channel: string;
  channelLabel: string;
  arrivedAt: string | null;
  detail_href: string;
  setterName: string | null;
};

function normalizeChannel(raw: string | null | undefined): string {
  const value = raw?.trim().toLowerCase();
  if (!value) return "bark";
  return value;
}

/**
 * EG „Meine Leads“: zugewiesene Leads mit Notion-RP bezahlt ODER manuell angelegt.
 * Schlanke Selects — kein Full-Sync, kein volles intake_data.
 */
export async function fetchMeineEgLeads(
  supabase: SupabaseClient,
  erstgespraechlerUserId: string
): Promise<EgMeineLeadRow[]> {
  const { data: clients } = await supabase
    .from("clients")
    .select(
      "user_id, created_at, email:intake_data->>email, phone:intake_data->>phone, lead_channel:intake_data->>lead_channel, setter_name:intake_data->>setter_name, notion_page_id:intake_data->>notion_page_id, source:intake_data->>source, is_paid"
    )
    .eq("pipeline_status", "lead")
    .eq("erstgespraechler_user_id", erstgespraechlerUserId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(300);

  const list = clients ?? [];
  if (list.length === 0) return [];

  const userIds = list.map((c) => c.user_id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, client_id, first_name, last_name, display_alias")
    .in("user_id", userIds)
    .eq("role", "client");

  const profileById = new Map(
    (profiles ?? []).map((p) => [p.user_id, p] as const)
  );

  const { data: mirrors } = await supabase
    .from("notion_pipeline_contacts")
    .select(
      "loh_user_id, rp, rp_select, source_channel, notion_created_at, phone"
    )
    .in("loh_user_id", userIds)
    .eq("archived", false);

  const channelLabels = await fetchLeadChannelLabelMap();

  const mirrorByUser = new Map(
    (mirrors ?? [])
      .filter((m) => m.loh_user_id)
      .map((m) => [m.loh_user_id as string, m] as const)
  );

  const rows: EgMeineLeadRow[] = [];
  for (const c of list) {
    const mirror = mirrorByUser.get(c.user_id);
    const row = c as {
      email?: unknown;
      phone?: unknown;
      lead_channel?: unknown;
      setter_name?: unknown;
      notion_page_id?: unknown;
      source?: unknown;
      is_paid?: boolean | null;
      created_at?: string;
    };

    // Notion RP bezahlt ODER manuell angelegt (sonst fehlt der Lead in Meine Leads)
    const rpOk = mirror
      ? isNotionRpPaid(mirror.rp, mirror.rp_select)
      : false;
    const manualOk =
      typeof row.source === "string" &&
      row.source.includes("manual_lead");
    if (!rpOk && !manualOk) continue;

    const p = profileById.get(c.user_id);
    if (!p?.client_id) continue;

    const email =
      typeof row.email === "string" && row.email.trim()
        ? row.email.trim()
        : null;
    const phone =
      (typeof row.phone === "string" && row.phone.trim()
        ? row.phone.trim()
        : null) ||
      mirror?.phone ||
      null;

    const channel = normalizeChannel(
      (typeof row.lead_channel === "string" ? row.lead_channel : null) ||
        mirror?.source_channel
    );
    const builtin =
      channel === "google" || channel === "meta" || channel === "bark"
        ? LEAD_CHANNEL_META[channel].label
        : null;

    rows.push({
      user_id: c.user_id,
      client_id: p.client_id,
      name: resolvePersonLabel(
        p.first_name,
        p.last_name,
        email,
        p.display_alias
      ),
      email,
      phone,
      channel,
      channelLabel: channelLabels.get(channel) ?? builtin ?? channel,
      arrivedAt: mirror?.notion_created_at ?? row.created_at ?? null,
      detail_href: `/setter/users/${encodeClientIdForUrl(p.client_id)}?view=eg`,
      setterName:
        typeof row.setter_name === "string" && row.setter_name.trim()
          ? row.setter_name.trim()
          : null,
    });
  }

  rows.sort((a, b) => {
    const ta = a.arrivedAt ? new Date(a.arrivedAt).getTime() : 0;
    const tb = b.arrivedAt ? new Date(b.arrivedAt).getTime() : 0;
    return tb - ta;
  });

  return rows;
}

export { LEAD_CHANNEL_META };
