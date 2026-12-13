import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export type StaffPickOption = { user_id: string; label: string };

/** EG / Closer-Optionen für Lead-Anlage (Primary + Extra-Rollen). */
export async function fetchEgPickOptions(): Promise<StaffPickOption[]> {
  const supabase = getSupabaseAdminClient();
  const [{ data: egProfiles }, { data: egExtras }] = await Promise.all([
    supabase
      .from("profiles")
      .select("user_id, first_name, last_name, display_alias, role")
      .in("role", ["erstgespraechler", "setter_closer"]),
    supabase
      .from("profile_extra_roles")
      .select("user_id, role")
      .in("role", ["erstgespraechler", "setter_closer"]),
  ]);

  const egIds = new Set<string>();
  (egProfiles ?? []).forEach((p) => egIds.add(p.user_id));
  (egExtras ?? []).forEach((p) => egIds.add(p.user_id));

  const missingIds = [...egIds].filter(
    (id) => !(egProfiles ?? []).some((p) => p.user_id === id)
  );
  const { data: missingProfiles } =
    missingIds.length > 0
      ? await supabase
          .from("profiles")
          .select("user_id, first_name, last_name, display_alias")
          .in("user_id", missingIds)
      : { data: [] as Array<{
          user_id: string;
          first_name: string | null;
          last_name: string | null;
          display_alias: string | null;
        }> };

  const labelById = new Map<string, string>();
  for (const p of [...(egProfiles ?? []), ...(missingProfiles ?? [])]) {
    labelById.set(
      p.user_id,
      resolvePersonLabel(p.first_name, p.last_name, null, p.display_alias)
    );
  }

  return [...egIds]
    .map((id) => ({
      user_id: id,
      label: labelById.get(id) ?? id.slice(0, 8),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "de"));
}

/** Therapeuten für optionale Sofort-Zuweisung (Lead → Klient). */
export async function fetchTherapistPickOptions(): Promise<StaffPickOption[]> {
  const supabase = getSupabaseAdminClient();
  const { data } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .eq("role", "therapist")
    .order("last_name", { ascending: true });

  return (data ?? [])
    .map((p) => ({
      user_id: p.user_id,
      label: resolvePersonLabel(
        p.first_name,
        p.last_name,
        null,
        p.display_alias
      ),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "de"));
}
