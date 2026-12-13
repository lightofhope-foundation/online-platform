import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePersonLabel } from "@/lib/formatDisplayName";

export type TeamTherapistStatus = "active" | "training" | "inactive";

/** Schlanke Team-Übersicht — kein Client-Detail / keine History. */
export type TeamTherapistSummary = {
  userId: string;
  name: string;
  status: TeamTherapistStatus;
  /** Nur nicht-archivierte Klienten (`archived_at` null) */
  activeClientCount: number;
  /** Link zur Klienten-Liste, vorgefiltert auf diesen Therapeuten */
  clientsHref: string;
};

function therapistDisplayName(p: {
  first_name: string | null;
  last_name: string | null;
  display_alias: string | null;
}): string {
  const alias = p.display_alias?.trim();
  if (alias) return alias;
  return resolvePersonLabel(p.first_name, p.last_name, null, null);
}

async function countActiveClientsByTherapist(
  supabase: SupabaseClient,
  therapistIds: string[]
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  for (const id of therapistIds) counts.set(id, 0);
  if (therapistIds.length === 0) return counts;

  const { data } = await supabase
    .from("clients")
    .select("therapist_user_id")
    .in("therapist_user_id", therapistIds)
    .eq("pipeline_status", "client")
    .is("deleted_at", null)
    .is("archived_at", null);

  for (const row of data ?? []) {
    const tid = row.therapist_user_id;
    if (!tid) continue;
    counts.set(tid, (counts.get(tid) ?? 0) + 1);
  }
  return counts;
}

export async function loadTeamleadTherapistSummaries(
  supabase: SupabaseClient,
  teamleadUserId: string
): Promise<TeamTherapistSummary[]> {
  const { data: links } = await supabase
    .from("teamlead_therapist_links")
    .select("therapist_user_id, status")
    .eq("teamlead_user_id", teamleadUserId);

  const therapistIds = (links ?? []).map((l) => l.therapist_user_id);
  if (therapistIds.length === 0) return [];

  const statusById = new Map(
    (links ?? []).map((l) => [
      l.therapist_user_id,
      (l.status as TeamTherapistStatus) || "active",
    ])
  );

  const [{ data: profiles }, counts] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id, first_name, last_name, display_alias")
      .in("user_id", therapistIds),
    countActiveClientsByTherapist(supabase, therapistIds),
  ]);

  const summaries: TeamTherapistSummary[] = (profiles ?? []).map((tp) => {
    const name = therapistDisplayName(tp);
    return {
      userId: tp.user_id,
      name,
      status: statusById.get(tp.user_id) ?? "active",
      activeClientCount: counts.get(tp.user_id) ?? 0,
      clientsHref: `/teamlead/clients?therapeut=${encodeURIComponent(name)}`,
    };
  });

  summaries.sort((a, b) => a.name.localeCompare(b.name, "de"));
  return summaries;
}

export async function loadAllTherapistSummaries(
  supabase: SupabaseClient
): Promise<TeamTherapistSummary[]> {
  const [{ data: primaryTherapists }, { data: extraRows }] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id, first_name, last_name, display_alias")
      .eq("role", "therapist"),
    supabase.from("profile_extra_roles").select("user_id").eq("role", "therapist"),
  ]);

  const therapists = [...(primaryTherapists ?? [])];
  const seen = new Set(therapists.map((t) => t.user_id));
  const extraIds = (extraRows ?? [])
    .map((row) => row.user_id)
    .filter((id) => !seen.has(id));
  if (extraIds.length > 0) {
    const { data: extraProfiles } = await supabase
      .from("profiles")
      .select("user_id, first_name, last_name, display_alias")
      .in("user_id", extraIds);
    for (const profile of extraProfiles ?? []) {
      if (seen.has(profile.user_id)) continue;
      seen.add(profile.user_id);
      therapists.push(profile);
    }
  }
  therapists.sort((a, b) =>
    therapistDisplayName(a).localeCompare(therapistDisplayName(b), "de")
  );

  const therapistIds = therapists.map((t) => t.user_id);
  if (therapistIds.length === 0) return [];

  const counts = await countActiveClientsByTherapist(supabase, therapistIds);

  return (therapists ?? []).map((tp) => {
    const name = therapistDisplayName(tp);
    return {
      userId: tp.user_id,
      name,
      status: "active" as const,
      activeClientCount: counts.get(tp.user_id) ?? 0,
      clientsHref: `/admin/clients?therapeut=${encodeURIComponent(name)}`,
    };
  });
}

/** @deprecated Use TeamTherapistSummary — kept for any leftover imports */
export type TeamTherapistCard = TeamTherapistSummary & {
  clients?: never;
};
