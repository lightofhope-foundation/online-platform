import type { SupabaseClient } from "@supabase/supabase-js";
import { loadOtherTherapistsEverAssigned } from "@/lib/clientTherapistHistory";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { isOnTherapiePlaetzeForTherapist } from "@/lib/therapiePlaetzeAllowlist";

export type TeamTherapistStatus = "active" | "training" | "inactive";

export type TeamTherapistClient = {
  userId: string;
  clientId: string;
  name: string;
  archived: boolean;
  onPlaetze: boolean;
  /** Other therapists ever assigned (shown under Archiviert) */
  otherTherapists?: string[];
  href: string;
};

export type TeamTherapistCard = {
  userId: string;
  name: string;
  status: TeamTherapistStatus;
  clients: TeamTherapistClient[];
};

export async function loadTeamleadTherapistCards(
  supabase: SupabaseClient,
  teamleadUserId: string
): Promise<TeamTherapistCard[]> {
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

  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .in("user_id", therapistIds);

  const { data: clients } = await supabase
    .from("clients")
    .select("user_id, therapist_user_id, archived_at")
    .in("therapist_user_id", therapistIds)
    .eq("pipeline_status", "client")
    .is("deleted_at", null);

  const clientUserIds = [...new Set((clients ?? []).map((c) => c.user_id))];
  const { data: clientProfiles } =
    clientUserIds.length > 0
      ? await supabase
          .from("profiles")
          .select("user_id, client_id, first_name, last_name, display_alias")
          .in("user_id", clientUserIds)
      : { data: [] as { user_id: string; client_id: string | null; first_name: string | null; last_name: string | null; display_alias: string | null }[] };

  const clientProfileById = new Map(
    (clientProfiles ?? []).map((p) => [p.user_id, p])
  );

  const otherByTherapist = new Map<string, Map<string, string[]>>();
  await Promise.all(
    therapistIds.map(async (tid) => {
      const ids = (clients ?? [])
        .filter((c) => c.therapist_user_id === tid)
        .map((c) => c.user_id);
      otherByTherapist.set(
        tid,
        await loadOtherTherapistsEverAssigned(supabase, ids, tid)
      );
    })
  );

  const cards: TeamTherapistCard[] = [];
  for (const tp of profiles ?? []) {
    const tName =
      tp.display_alias?.trim() ||
      resolvePersonLabel(tp.first_name, tp.last_name, null, null);
    const mine = (clients ?? []).filter((c) => c.therapist_user_id === tp.user_id);
    const others = otherByTherapist.get(tp.user_id) ?? new Map();
    const list: TeamTherapistClient[] = [];
    for (const c of mine) {
      const cp = clientProfileById.get(c.user_id);
      if (!cp?.client_id) continue;
      const onPlaetze = isOnTherapiePlaetzeForTherapist(
        tName,
        cp.first_name,
        cp.last_name,
        cp.display_alias
      );
      const otherTherapists = others.get(c.user_id);
      list.push({
        userId: c.user_id,
        clientId: cp.client_id,
        name: resolvePersonLabel(
          cp.first_name,
          cp.last_name,
          null,
          cp.display_alias
        ),
        archived: Boolean(c.archived_at) || !onPlaetze,
        onPlaetze,
        otherTherapists:
          otherTherapists && otherTherapists.length > 0
            ? otherTherapists
            : undefined,
        href: `/therapist/clients/${cp.client_id.toLowerCase()}`,
      });
    }
    list.sort((a, b) => a.name.localeCompare(b.name, "de"));
    cards.push({
      userId: tp.user_id,
      name: tName,
      status: statusById.get(tp.user_id) ?? "active",
      clients: list,
    });
  }

  cards.sort((a, b) => a.name.localeCompare(b.name, "de"));
  return cards;
}

export async function loadAllTherapistsWithClients(
  supabase: SupabaseClient
): Promise<TeamTherapistCard[]> {
  const { data: therapists } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .eq("role", "therapist")
    .order("first_name");

  const therapistIds = (therapists ?? []).map((t) => t.user_id);
  if (therapistIds.length === 0) return [];

  const { data: clients } = await supabase
    .from("clients")
    .select("user_id, therapist_user_id, archived_at")
    .in("therapist_user_id", therapistIds)
    .eq("pipeline_status", "client")
    .is("deleted_at", null);

  const clientUserIds = [...new Set((clients ?? []).map((c) => c.user_id))];
  const { data: clientProfiles } =
    clientUserIds.length > 0
      ? await supabase
          .from("profiles")
          .select("user_id, client_id, first_name, last_name, display_alias")
          .in("user_id", clientUserIds)
      : { data: [] as { user_id: string; client_id: string | null; first_name: string | null; last_name: string | null; display_alias: string | null }[] };

  const clientProfileById = new Map(
    (clientProfiles ?? []).map((p) => [p.user_id, p])
  );

  const otherByTherapist = new Map<string, Map<string, string[]>>();
  await Promise.all(
    therapistIds.map(async (tid) => {
      const ids = (clients ?? [])
        .filter((c) => c.therapist_user_id === tid)
        .map((c) => c.user_id);
      otherByTherapist.set(
        tid,
        await loadOtherTherapistsEverAssigned(supabase, ids, tid)
      );
    })
  );

  const cards: TeamTherapistCard[] = [];
  for (const tp of therapists ?? []) {
    const tName =
      tp.display_alias?.trim() ||
      resolvePersonLabel(tp.first_name, tp.last_name, null, null);
    const mine = (clients ?? []).filter((c) => c.therapist_user_id === tp.user_id);
    const others = otherByTherapist.get(tp.user_id) ?? new Map();
    const list: TeamTherapistClient[] = [];
    for (const c of mine) {
      const cp = clientProfileById.get(c.user_id);
      if (!cp?.client_id) continue;
      const onPlaetze = isOnTherapiePlaetzeForTherapist(
        tName,
        cp.first_name,
        cp.last_name,
        cp.display_alias
      );
      const otherTherapists = others.get(c.user_id);
      list.push({
        userId: c.user_id,
        clientId: cp.client_id,
        name: resolvePersonLabel(
          cp.first_name,
          cp.last_name,
          null,
          cp.display_alias
        ),
        archived: Boolean(c.archived_at) || !onPlaetze,
        onPlaetze,
        otherTherapists:
          otherTherapists && otherTherapists.length > 0
            ? otherTherapists
            : undefined,
        href: `/admin/users/${cp.client_id.toLowerCase()}/info`,
      });
    }
    list.sort((a, b) => a.name.localeCompare(b.name, "de"));
    cards.push({
      userId: tp.user_id,
      name: tName,
      status: "active",
      clients: list,
    });
  }
  return cards;
}
