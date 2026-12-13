import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { formatProfileRole } from "@/lib/profileRole";
import type { PortalRole } from "@/lib/userRoles";

const STAFF_PROFILE_ROLES = [
  "admin",
  "therapist",
  "setter",
  "erstgespraechler",
  "setter_closer",
  "teamlead",
] as const;

const STAFF_PROFILE_ROLE_SET = new Set<string>(STAFF_PROFILE_ROLES);

export type StaffTeamMember = {
  userId: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  age: number | null;
  primaryRole: string;
  roleLabels: string[];
  teamTagline: string | null;
  teamProfilePhotoUrl: string | null;
  displayAlias: string | null;
  phoneNumber: string | null;
  therapySlotCapacity: number | null;
  therapySlotNotes: string | null;
};

function computeAge(dateOfBirth: string | null): number | null {
  if (!dateOfBirth?.trim()) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

function collectRoleLabels(
  primary: string,
  extras: PortalRole[]
): string[] {
  const set = new Set<string>();
  if (STAFF_PROFILE_ROLE_SET.has(primary)) {
    set.add(formatProfileRole(primary));
  }
  for (const r of extras) {
    if (r === "client") continue;
    set.add(formatProfileRole(r));
  }
  return [...set];
}

export async function loadStaffTeamDirectory(
  supabase: SupabaseClient<Database>
): Promise<StaffTeamMember[]> {
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select(
      "user_id, role, first_name, last_name, date_of_birth, display_alias, phone_number, team_profile_photo_url, team_tagline, therapy_slot_capacity, therapy_slot_notes"
    )
    .in("role", [...STAFF_PROFILE_ROLES]);

  if (error) throw new Error(error.message);

  const { data: extraRows } = await supabase
    .from("profile_extra_roles")
    .select("user_id, role");

  const extrasByUser = new Map<string, PortalRole[]>();
  for (const row of extraRows ?? []) {
    const uid = row.user_id;
    const list = extrasByUser.get(uid) ?? [];
    list.push(row.role as PortalRole);
    extrasByUser.set(uid, list);
  }

  const staffIds = new Set<string>();
  const rows = profiles ?? [];
  for (const p of rows) staffIds.add(p.user_id);
  for (const row of extraRows ?? []) {
    if (STAFF_PROFILE_ROLE_SET.has(row.role) || row.role === "therapist") {
      staffIds.add(row.user_id);
    }
  }

  // Zusätzliche Profile (nur Extra-Rolle, z. B. Therapeut mit primary client — selten)
  const missingIds = [...staffIds].filter(
    (id) => !rows.some((p) => p.user_id === id)
  );
  let extraProfiles: typeof rows = [];
  if (missingIds.length > 0) {
    const { data: more } = await supabase
      .from("profiles")
      .select(
        "user_id, role, first_name, last_name, date_of_birth, display_alias, phone_number, team_profile_photo_url, team_tagline, therapy_slot_capacity, therapy_slot_notes"
      )
      .in("user_id", missingIds);
    extraProfiles = more ?? [];
  }

  const allProfiles = [...rows, ...extraProfiles].filter(
    (p) => p.role !== "client" && p.role !== "patient"
  );

  const emailById = new Map<string, string>();
  const { data: authListed } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  for (const u of authListed?.users ?? []) {
    if (u.email) emailById.set(u.id, u.email);
  }

  const members: StaffTeamMember[] = allProfiles.map((p) => {
    const extras = extrasByUser.get(p.user_id) ?? [];
    const roleLabels = collectRoleLabels(p.role, extras);
    return {
      userId: p.user_id,
      email: emailById.get(p.user_id) ?? null,
      firstName: p.first_name,
      lastName: p.last_name,
      dateOfBirth: p.date_of_birth,
      age: computeAge(p.date_of_birth),
      primaryRole: p.role,
      roleLabels:
        roleLabels.length > 0 ? roleLabels : [formatProfileRole(p.role)],
      teamTagline: p.team_tagline,
      teamProfilePhotoUrl: p.team_profile_photo_url,
      displayAlias: p.display_alias,
      phoneNumber: p.phone_number,
      therapySlotCapacity: p.therapy_slot_capacity,
      therapySlotNotes: p.therapy_slot_notes,
    };
  });

  members.sort((a, b) => {
    const la = (a.lastName ?? "").localeCompare(b.lastName ?? "", "de");
    if (la !== 0) return la;
    return (a.firstName ?? "").localeCompare(b.firstName ?? "", "de");
  });

  return members;
}