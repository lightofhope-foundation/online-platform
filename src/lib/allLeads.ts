import type { SupabaseClient } from "@supabase/supabase-js";
import { encodeClientIdForUrl } from "@/lib/clientId";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { fetchLeadChannelLabelMap } from "@/lib/leadChannels";
import { LEAD_CHANNEL_META } from "@/lib/notion/pipelineDb";

export type AllLeadRow = {
  user_id: string;
  client_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  channel: string;
  channelLabel: string;
  arrivedAt: string | null;
  detail_href: string;
  setterName: string | null;
  egUserId: string | null;
  egLabel: string | null;
  therapistUserId: string | null;
  therapistLabel: string | null;
};

const LIST_LIMIT = 1000;
const CHUNK = 200;

function normalizeChannel(raw: string | null | undefined): string {
  const value = raw?.trim().toLowerCase();
  if (!value) return "bark";
  return value;
}

async function inChunks<T>(
  ids: string[],
  load: (chunk: string[]) => Promise<T[]>
): Promise<T[]> {
  if (ids.length === 0) return [];
  const jobs: Promise<T[]>[] = [];
  for (let i = 0; i < ids.length; i += CHUNK) {
    jobs.push(load(ids.slice(i, i + CHUNK)));
  }
  const parts = await Promise.all(jobs);
  return parts.flat();
}

/**
 * Alle offenen Leads, schlanke Spalten, kein Notion-Sync.
 * Neueste zuerst, gedeckelt auf 1000.
 */
export async function fetchAllLeads(
  supabase: SupabaseClient,
  detailHref: (clientId: string) => string
): Promise<AllLeadRow[]> {
  const { data: clients } = await supabase
    .from("clients")
    .select(
      "user_id, created_at, erstgespraechler_user_id, therapist_user_id, email:intake_data->>email, phone:intake_data->>phone, address:intake_data->>address, lead_channel:intake_data->>lead_channel, setter_name:intake_data->>setter_name"
    )
    .eq("pipeline_status", "lead")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(LIST_LIMIT);

  const list = clients ?? [];
  if (list.length === 0) return [];

  const userIds = list.map((c) => c.user_id);
  const staffIds = [
    ...new Set(
      list.flatMap((c) =>
        [c.erstgespraechler_user_id, c.therapist_user_id].filter(
          (id): id is string => Boolean(id)
        )
      )
    ),
  ];

  const [profiles, staffProfiles, mirrors, channelLabels] = await Promise.all([
    inChunks(userIds, async (chunk) => {
      const { data } = await supabase
        .from("profiles")
        .select("user_id, client_id, first_name, last_name, display_alias")
        .in("user_id", chunk)
        .eq("role", "client");
      return data ?? [];
    }),
    inChunks(staffIds, async (chunk) => {
      const { data } = await supabase
        .from("profiles")
        .select("user_id, first_name, last_name, display_alias")
        .in("user_id", chunk);
      return data ?? [];
    }),
    inChunks(userIds, async (chunk) => {
      const { data } = await supabase
        .from("notion_pipeline_contacts")
        .select("loh_user_id, source_channel, notion_created_at, phone")
        .in("loh_user_id", chunk)
        .eq("archived", false);
      return data ?? [];
    }),
    fetchLeadChannelLabelMap(),
  ]);

  const profileById = new Map(profiles.map((p) => [p.user_id, p] as const));
  const staffLabel = new Map(
    staffProfiles.map((p) => [
      p.user_id,
      resolvePersonLabel(p.first_name, p.last_name, null, p.display_alias),
    ] as const)
  );
  const mirrorByUser = new Map(
    mirrors
      .filter((m) => m.loh_user_id)
      .map((m) => [m.loh_user_id as string, m] as const)
  );

  const rows: AllLeadRow[] = [];
  for (const c of list) {
    const p = profileById.get(c.user_id);
    if (!p?.client_id) continue;
    const mirror = mirrorByUser.get(c.user_id);
    const raw = c as {
      email?: unknown;
      phone?: unknown;
      address?: unknown;
      lead_channel?: unknown;
      setter_name?: unknown;
      created_at?: string;
    };
    const email =
      typeof raw.email === "string" && raw.email.trim() ? raw.email.trim() : null;
    const phone =
      (typeof raw.phone === "string" && raw.phone.trim() ? raw.phone.trim() : null) ||
      mirror?.phone ||
      null;
    const address =
      typeof raw.address === "string" && raw.address.trim()
        ? raw.address.trim()
        : null;
    const channel = normalizeChannel(
      (typeof raw.lead_channel === "string" ? raw.lead_channel : null) ||
        mirror?.source_channel
    );
    const builtin =
      channel === "google" || channel === "meta" || channel === "bark"
        ? LEAD_CHANNEL_META[channel].label
        : null;

    rows.push({
      user_id: c.user_id,
      client_id: p.client_id,
      name: resolvePersonLabel(p.first_name, p.last_name, email, p.display_alias),
      email,
      phone,
      address,
      channel,
      channelLabel: channelLabels.get(channel) ?? builtin ?? channel,
      arrivedAt: mirror?.notion_created_at ?? raw.created_at ?? null,
      detail_href: detailHref(encodeClientIdForUrl(p.client_id)),
      setterName:
        typeof raw.setter_name === "string" && raw.setter_name.trim()
          ? raw.setter_name.trim()
          : null,
      egUserId: c.erstgespraechler_user_id,
      egLabel: c.erstgespraechler_user_id
        ? staffLabel.get(c.erstgespraechler_user_id) ?? null
        : null,
      therapistUserId: c.therapist_user_id,
      therapistLabel: c.therapist_user_id
        ? staffLabel.get(c.therapist_user_id) ?? null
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

export { LIST_LIMIT as ALL_LEADS_LIMIT };
