import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import type { PortalRole } from "@/lib/userRoles";

type AdminClient = ReturnType<typeof getSupabaseAdminClient>;

type ProfileRow = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  display_alias: string | null;
};

export type IntakeStaffNameOptions = {
  /** Setter (+ Setter&Closer) display names */
  setters: string[];
  /** Closer / EG (+ Setter&Closer) display names */
  closers: string[];
  /** Therapist display names */
  therapists: string[];
};

async function collectLabelsForRoles(
  supabase: AdminClient,
  roles: PortalRole[]
): Promise<string[]> {
  const { data: primary } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .in("role", roles);

  const { data: extras } = await supabase
    .from("profile_extra_roles")
    .select("user_id, role")
    .in("role", roles);

  const byId = new Map<string, ProfileRow>();
  for (const p of primary ?? []) {
    byId.set(p.user_id, p as ProfileRow);
  }

  const missingIds = (extras ?? [])
    .map((e) => e.user_id)
    .filter((id) => !byId.has(id));

  if (missingIds.length > 0) {
    const { data: more } = await supabase
      .from("profiles")
      .select("user_id, first_name, last_name, display_alias")
      .in("user_id", missingIds);
    for (const p of more ?? []) {
      byId.set(p.user_id, p as ProfileRow);
    }
  }

  const labels = [...byId.values()]
    .map((p) => resolvePersonLabel(p.first_name, p.last_name, null, p.display_alias))
    .filter((l) => Boolean(l?.trim()))
    .sort((a, b) => a.localeCompare(b, "de"));

  return [...new Set(labels)];
}

let staffOptionsCache:
  | { at: number; value: IntakeStaffNameOptions }
  | null = null;
const STAFF_OPTIONS_TTL_MS = 5 * 60 * 1000;

/** Names for Klientenakte Daten-dropdowns (free-text intake fields). */
export async function fetchIntakeStaffNameOptions(
  supabase: AdminClient
): Promise<IntakeStaffNameOptions> {
  if (
    staffOptionsCache &&
    Date.now() - staffOptionsCache.at < STAFF_OPTIONS_TTL_MS
  ) {
    return staffOptionsCache.value;
  }

  // EG: primary/extra erstgespraechler (Klaudija gets extra role) + setter_closer
  const [setters, closers, therapists] = await Promise.all([
    collectLabelsForRoles(supabase, ["setter", "setter_closer"]),
    collectLabelsForRoles(supabase, ["erstgespraechler", "setter_closer"]),
    collectLabelsForRoles(supabase, ["therapist"]),
  ]);

  const value = { setters, closers, therapists };
  staffOptionsCache = { at: Date.now(), value };
  return value;
}
