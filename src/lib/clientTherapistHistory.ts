import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Close open history rows and open a new one when therapist assignment changes.
 */
export async function recordTherapistAssignmentChange(
  supabase: SupabaseClient,
  clientUserId: string,
  nextTherapistUserId: string | null
): Promise<void> {
  const now = new Date().toISOString();

  const { data: openRows } = await supabase
    .from("client_therapist_history")
    .select("id, therapist_user_id")
    .eq("client_user_id", clientUserId)
    .is("unassigned_at", null);

  const stillCurrent = (openRows ?? []).find(
    (r) => r.therapist_user_id === nextTherapistUserId
  );

  const toClose = (openRows ?? []).filter(
    (r) => r.therapist_user_id !== nextTherapistUserId
  );
  if (toClose.length > 0) {
    await supabase
      .from("client_therapist_history")
      .update({ unassigned_at: now })
      .in(
        "id",
        toClose.map((r) => r.id)
      );
  }

  if (nextTherapistUserId && !stillCurrent) {
    await supabase.from("client_therapist_history").insert({
      client_user_id: clientUserId,
      therapist_user_id: nextTherapistUserId,
      assigned_at: now,
      unassigned_at: null,
    });
  }
}

export async function loadEverAssignedClientIds(
  supabase: SupabaseClient,
  therapistUserId: string
): Promise<string[]> {
  const { data } = await supabase
    .from("client_therapist_history")
    .select("client_user_id")
    .eq("therapist_user_id", therapistUserId);

  return [...new Set((data ?? []).map((r) => r.client_user_id))];
}

export async function loadOtherTherapistsEverAssigned(
  supabase: SupabaseClient,
  clientUserIds: string[],
  excludeTherapistUserId: string
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  if (clientUserIds.length === 0) return result;

  const { data: rows } = await supabase
    .from("client_therapist_history")
    .select("client_user_id, therapist_user_id")
    .in("client_user_id", clientUserIds)
    .neq("therapist_user_id", excludeTherapistUserId);

  const therapistIds = [
    ...new Set((rows ?? []).map((r) => r.therapist_user_id)),
  ];
  if (therapistIds.length === 0) return result;

  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .in("user_id", therapistIds);

  const nameById = new Map(
    (profiles ?? []).map((p) => [
      p.user_id,
      (p.display_alias?.trim() ||
        [p.first_name, p.last_name].filter(Boolean).join(" ").trim() ||
        "Therapeut") as string,
    ])
  );

  for (const row of rows ?? []) {
    const label = nameById.get(row.therapist_user_id);
    if (!label) continue;
    const list = result.get(row.client_user_id) ?? [];
    if (!list.includes(label)) list.push(label);
    result.set(row.client_user_id, list);
  }

  for (const [k, v] of result) {
    result.set(
      k,
      [...v].sort((a, b) => a.localeCompare(b, "de"))
    );
  }
  return result;
}
