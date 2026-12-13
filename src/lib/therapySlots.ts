import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { encodeClientIdForUrl } from "@/lib/clientId";
import { formatDisplayName } from "@/lib/formatDisplayName";
import type { StaffTeamMember } from "@/lib/teamDirectory";
import { isOnTherapiePlaetzeForTherapist } from "@/lib/therapiePlaetzeAllowlist";

export type TherapySlotArea = "admin" | "therapist" | "setter" | "teamlead";

export type TherapySlotClient = {
  userId: string;
  name: string;
  href: string;
};

export type TherapySlotColumn = {
  therapistUserId: string;
  therapistName: string;
  capacity: number | null;
  notes: string | null;
  clients: TherapySlotClient[];
};

function clientAkteHref(area: TherapySlotArea, clientId: string): string {
  const slug = encodeClientIdForUrl(clientId);
  if (area === "admin") return `/admin/users/${slug}/info`;
  if (area === "setter") return `/setter/users/${slug}`;
  return `/therapist/clients/${slug}`;
}

export async function loadTherapySlotColumns(
  supabase: SupabaseClient<Database>,
  members: StaffTeamMember[],
  area: TherapySlotArea
): Promise<TherapySlotColumn[]> {
  const therapists = members.filter(
    (m) =>
      m.primaryRole === "therapist" ||
      m.roleLabels.includes("Therapeut") ||
      m.therapySlotCapacity != null
  );

  const { data: clientRows, error } = await supabase
    .from("clients")
    .select("user_id, therapist_user_id")
    .eq("pipeline_status", "client")
    .is("deleted_at", null)
    .is("archived_at", null)
    .not("therapist_user_id", "is", null);

  if (error) throw new Error(error.message);

  const allClientIds = [...new Set((clientRows ?? []).map((r) => r.user_id))];
  const profileById = new Map<
    string,
    {
      user_id: string;
      client_id: string | null;
      first_name: string | null;
      last_name: string | null;
      display_alias: string | null;
    }
  >();
  if (allClientIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("user_id, client_id, first_name, last_name, display_alias")
      .in("user_id", allClientIds);
    for (const p of profiles ?? []) {
      profileById.set(p.user_id, p);
    }
  }

  const therapistNameById = new Map<string, string>();
  for (const m of members) {
    therapistNameById.set(
      m.userId,
      m.displayAlias?.trim() || m.firstName?.trim() || ""
    );
  }

  const byTherapist = new Map<string, TherapySlotClient[]>();
  for (const row of clientRows ?? []) {
    const tid = row.therapist_user_id;
    if (!tid) continue;
    const profile = profileById.get(row.user_id);
    if (!profile?.client_id) continue;

    const therapistName = therapistNameById.get(tid) ?? "";
    const onPlaetze = isOnTherapiePlaetzeForTherapist(
      therapistName,
      profile.first_name,
      profile.last_name,
      profile.display_alias
    );
    if (!onPlaetze) continue;

    const list = byTherapist.get(tid) ?? [];
    list.push({
      userId: row.user_id,
      name: formatDisplayName(profile.first_name, profile.last_name, null),
      href: clientAkteHref(area, profile.client_id),
    });
    byTherapist.set(tid, list);
  }

  const seen = new Set(therapists.map((t) => t.userId));
  const extraMembers = members.filter((m) => {
    if (seen.has(m.userId)) return false;
    if (!byTherapist.has(m.userId)) return false;
    seen.add(m.userId);
    return true;
  });
  const columnsSource = [...therapists, ...extraMembers];

  const columns: TherapySlotColumn[] = columnsSource.map((m) => {
    const clients = (byTherapist.get(m.userId) ?? []).sort((a, b) =>
      a.name.localeCompare(b.name, "de")
    );
    return {
      therapistUserId: m.userId,
      therapistName:
        m.displayAlias?.trim() ||
        formatDisplayName(m.firstName, m.lastName, m.email),
      capacity: m.therapySlotCapacity,
      notes: m.therapySlotNotes,
      clients,
    };
  });

  columns.sort((a, b) => a.therapistName.localeCompare(b.therapistName, "de"));
  return columns;
}