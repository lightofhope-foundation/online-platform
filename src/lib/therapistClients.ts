import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { clientIdLookupVariants, encodeClientIdForUrl } from "@/lib/clientId";
import {
  hydrateIntakeForDisplay,
  isSyntheticClientEmail,
  parseIntake,
  type LeadIntakeView,
} from "@/lib/leadVault";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import {
  formatClientNameWithHold,
  isOnTherapiePlaetzeForTherapist,
} from "@/lib/therapiePlaetzeAllowlist";
import {
  normalizePipelineStatus,
  type PipelineStatus,
} from "@/lib/pipelineStatus";

type AdminClient = SupabaseClient<Database>;

export type TherapistClientBoardItem = {
  userId: string;
  clientId: string;
  name: string;
  accessRevoked: boolean;
  archived: boolean;
  onHold: boolean;
  /** Why in archive: completed therapy vs. no longer current assignee */
  archiveReason?: "completed" | "former";
  /** Other therapists who were ever assigned to this client */
  otherTherapists?: string[];
  accent: string;
  href: string;
};

export type TherapistClientDetail = {
  userId: string;
  clientId: string;
  name: string;
  email: string | null;
  accessRevoked: boolean;
  archived: boolean;
  pipelineStatus: PipelineStatus;
  intake: LeadIntakeView;
  createdAt: string;
  lastLogin: string | null;
  /** Soft-release: assigned therapist may edit; others read-only view */
  isAssignedTherapist: boolean;
};

/**
 * Active = currently assigned + on Therapie-Plätze + not archived.
 * Archived = Therapie abgeschlossen OR ever assigned but no longer current /
 *            not on current plaetze.
 */
export async function loadTherapistClientBoard(
  supabase: AdminClient,
  therapistUserId: string
): Promise<{ active: TherapistClientBoardItem[]; archived: TherapistClientBoardItem[] }> {
  // Softlaunch: only current Therapie-Plätze assignments (no historic clutter)
  // Kein volles intake_data — nur on_hold-Flag (Listen-Payload sonst riesig)
  const { data: currentRows, error } = await supabase
    .from("clients")
    .select(
      "user_id, access_revoked, archived_at, therapist_user_id, on_hold:intake_data->on_hold"
    )
    .eq("therapist_user_id", therapistUserId)
    .eq("pipeline_status", "client")
    .is("deleted_at", null);

  if (error) throw new Error(error.message);

  const allUserIds = (currentRows ?? []).map((r) => r.user_id);
  if (allUserIds.length === 0) return { active: [], archived: [] };

  const clientById = new Map((currentRows ?? []).map((r) => [r.user_id, r]));

  // Softlaunch: History-Lookup überspringen (nur aktuelle Plaetze zählen)
  const [{ data: profiles }, { data: therapistProfile }] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id, client_id, first_name, last_name, display_alias")
      .in("user_id", allUserIds),
    supabase
      .from("profiles")
      .select("first_name, display_alias")
      .eq("user_id", therapistUserId)
      .maybeSingle(),
  ]);
  const otherByClient = new Map<string, string[]>();

  const therapistName =
    therapistProfile?.display_alias?.trim() ||
    therapistProfile?.first_name?.trim() ||
    "";

  const profileById = new Map((profiles ?? []).map((p) => [p.user_id, p]));

  const active: TherapistClientBoardItem[] = [];
  const archived: TherapistClientBoardItem[] = [];

  for (const userId of allUserIds) {
    const row = clientById.get(userId);
    const profile = profileById.get(userId);
    if (!row || !profile?.client_id) continue;

    const onPlaetze = isOnTherapiePlaetzeForTherapist(
      therapistName,
      profile.first_name,
      profile.last_name,
      profile.display_alias
    );
    // Softlaunch: ignore anyone not on current Therapie-Plätze
    if (!onPlaetze) continue;

    const completed = Boolean(row.archived_at);
    const onHoldRaw = (row as { on_hold?: unknown }).on_hold;
    const onHold = onHoldRaw === true || onHoldRaw === "true";
    const inArchive = completed;

    const baseName = resolvePersonLabel(
      profile.first_name,
      profile.last_name,
      null,
      profile.display_alias
    );
    const name = formatClientNameWithHold(baseName, onHold);
    const otherTherapists = otherByClient.get(userId) ?? [];

    const item: TherapistClientBoardItem = {
      userId,
      clientId: profile.client_id,
      name,
      accessRevoked: row.access_revoked,
      archived: inArchive,
      onHold,
      archiveReason: completed ? "completed" : undefined,
      otherTherapists: otherTherapists.length > 0 ? otherTherapists : undefined,
      accent: completed
        ? "bg-[#d4b84a]"
        : onHold
          ? "bg-[#9aa4b2]"
          : row.access_revoked
            ? "bg-[#e8a04a]"
            : "bg-[#63eca9]",
      href: `/therapist/clients/${encodeClientIdForUrl(profile.client_id)}`,
    };

    if (inArchive) archived.push(item);
    else active.push(item);
  }

  active.sort((a, b) => a.name.localeCompare(b.name, "de"));
  archived.sort((a, b) => a.name.localeCompare(b.name, "de"));

  return { active, archived };
}

export async function loadTherapistClientDetail(
  supabase: AdminClient,
  therapistUserId: string,
  clientIdNormalized: string
): Promise<TherapistClientDetail | null> {
  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, role, created_at, first_name, last_name, client_id, display_alias")
    .in("client_id", clientIdLookupVariants(clientIdNormalized))
    .limit(1);
  const profile = profiles?.[0];

  if (!profile?.client_id || profile.role !== "client") return null;

  const { data: client } = await supabase
    .from("clients")
    .select(
      "user_id, therapist_user_id, access_revoked, archived_at, pipeline_status, intake_data"
    )
    .eq("user_id", profile.user_id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!client) return null;

  let therapistLabel: string | null = null;
  if (client.therapist_user_id) {
    const { data: th } = await supabase
      .from("profiles")
      .select("first_name, last_name, display_alias")
      .eq("user_id", client.therapist_user_id)
      .maybeSingle();
    if (th) {
      therapistLabel = resolvePersonLabel(
        th.first_name,
        th.last_name,
        null,
        th.display_alias
      );
    }
  }

  const intake = hydrateIntakeForDisplay(parseIntake(client.intake_data), {
    therapistLabel,
  });
  const emailFromIntake =
    typeof intake.email === "string" &&
    intake.email.trim() &&
    !isSyntheticClientEmail(intake.email)
      ? intake.email.trim()
      : null;

  const name = resolvePersonLabel(
    profile.first_name,
    profile.last_name,
    emailFromIntake,
    profile.display_alias
  );

  return {
    userId: profile.user_id,
    clientId: profile.client_id,
    name,
    email: emailFromIntake,
    accessRevoked: client.access_revoked,
    archived: Boolean(client.archived_at),
    pipelineStatus: normalizePipelineStatus(client.pipeline_status),
    intake,
    createdAt: profile.created_at,
    lastLogin: null,
    isAssignedTherapist: client.therapist_user_id === therapistUserId,
  };
}
