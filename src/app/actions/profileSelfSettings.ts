"use server";

import { revalidatePath } from "next/cache";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export type ProfileSelfSettingsInput = {
  displayName: string | null;
  phoneNumber: string | null;
};

export type TeamSteckbriefInput = {
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  teamTagline: string | null;
  teamProfilePhotoUrl: string | null;
  therapySlotCapacity: number | null;
  therapySlotNotes: string | null;
};

export type StaffProfileSettingsInput = ProfileSelfSettingsInput &
  TeamSteckbriefInput & {
    zoomMeetingUrl: string | null;
    calendlyUrl: string | null;
    portalRole:
      | "therapist"
      | "setter_closer"
      | "admin"
      | "teamlead"
      | "erstgespraechler";
  };

function normalizeUrl(value: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  return trimmed.slice(0, 512);
}

function normalizePhone(value: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  return trimmed;
}

function normalizeSteckbrief(input: TeamSteckbriefInput) {
  const first = input.firstName?.trim().slice(0, 64) ?? "";
  const last = input.lastName?.trim().slice(0, 64) ?? "";
  const dob = input.dateOfBirth?.trim() || null;
  const tagline = input.teamTagline?.trim().slice(0, 120) || null;
  const photo = input.teamProfilePhotoUrl?.trim().slice(0, 512) || null;
  const notes = input.therapySlotNotes?.trim().slice(0, 500) || null;
  const capRaw = input.therapySlotCapacity;
  const capacity =
    capRaw == null || Number.isNaN(capRaw)
      ? null
      : Math.min(200, Math.max(0, Math.round(capRaw)));
  return {
    first_name: first.length > 0 ? first : null,
    last_name: last.length > 0 ? last : null,
    date_of_birth: dob,
    team_tagline: tagline,
    team_profile_photo_url: photo,
    therapy_slot_capacity: capacity,
    therapy_slot_notes: notes,
  };
}

export async function updateProfileSelfSettings(
  input: ProfileSelfSettingsInput & Partial<TeamSteckbriefInput>
) {
  const user = await getAuthUserFromCookie();
  if (!user) throw new Error("Nicht angemeldet");

  const supabase = getSupabaseAdminClient();
  const displayAlias = input.displayName?.trim() ?? "";
  const phoneNumber = normalizePhone(input.phoneNumber);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, client_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error("Profil nicht gefunden");
  }

  const steckbrief =
    input.firstName !== undefined
      ? normalizeSteckbrief(input as TeamSteckbriefInput)
      : {};

  const { error } = await supabase
    .from("profiles")
    .update({
      display_alias: displayAlias.length > 0 ? displayAlias.slice(0, 64) : null,
      phone_number: phoneNumber,
      ...steckbrief,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/settings");
  revalidatePath("/therapist/settings");
  revalidatePath("/therapist/team");
  revalidatePath("/admin");
  revalidatePath("/admin/einstellungen/profil");
  revalidatePath("/admin/team");
  revalidatePath("/admin/users");
  revalidatePath("/admin/therapists");
  revalidatePath("/setter/settings");
  revalidatePath("/teamlead/settings");
  revalidatePath("/teamlead/loh-team");

  return { ok: true as const };
}

export async function updateStaffProfileSettings(input: StaffProfileSettingsInput) {
  const user = await getAuthUserFromCookie();
  if (!user) throw new Error("Nicht angemeldet");

  const supabase = getSupabaseAdminClient();
  const displayAlias = input.displayName?.trim() ?? "";
  const phoneNumber = normalizePhone(input.phoneNumber);
  const zoomMeetingUrl = normalizeUrl(input.zoomMeetingUrl);
  const calendlyUrl = normalizeUrl(input.calendlyUrl);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, client_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error("Profil nicht gefunden");
  }

  const { userHasPortalRoleById } = await import("@/lib/userRoles");
  const allowed =
    input.portalRole === "admin"
      ? profile.role === "admin"
      : profile.role === input.portalRole ||
        (await userHasPortalRoleById(user.id, input.portalRole));

  if (!allowed) {
    throw new Error("Keine Berechtigung für diese Einstellungen");
  }

  const steckbrief = normalizeSteckbrief(input);

  const { error } = await supabase
    .from("profiles")
    .update({
      display_alias: displayAlias.length > 0 ? displayAlias.slice(0, 64) : null,
      phone_number: phoneNumber,
      zoom_meeting_url: zoomMeetingUrl,
      calendly_url: calendlyUrl,
      ...steckbrief,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/therapist/settings");
  revalidatePath("/therapist/team");
  revalidatePath("/setter/settings");
  revalidatePath("/setter/team");
  revalidatePath("/setter/eg/team");
  revalidatePath("/admin/einstellungen/profil");
  revalidatePath("/admin/team");
  revalidatePath("/teamlead/settings");
  revalidatePath("/teamlead/loh-team");

  return { ok: true as const };
}
