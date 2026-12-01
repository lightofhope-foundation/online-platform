"use server";

import { revalidatePath } from "next/cache";
import { checkAdminAccess } from "@/lib/checkAdminAccess";
import { resolveClientProfileByClientId } from "@/lib/clientVideoUnlock";
import type { LeadIntakeView } from "@/lib/leadVault";

export async function adminSaveClientIntake(
  clientId: string,
  intake: LeadIntakeView
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user, supabase } = await checkAdminAccess();
    const resolved = await resolveClientProfileByClientId(supabase, clientId);

    const { data: beforeRow } = await supabase
      .from("clients")
      .select("intake_data")
      .eq("user_id", resolved.userId)
      .maybeSingle();
    const before =
      beforeRow?.intake_data &&
      typeof beforeRow.intake_data === "object" &&
      !Array.isArray(beforeRow.intake_data)
        ? (beforeRow.intake_data as Record<string, unknown>)
        : {};
    const { intakeFieldDiffs } = await import("@/lib/akteHistory");
    const diffs = intakeFieldDiffs(before, intake as Record<string, unknown>);

    const now = new Date().toISOString();
    const { error } = await supabase
      .from("clients")
      .update({
        intake_data: { ...before, ...intake },
        updated_at: now,
      })
      .eq("user_id", resolved.userId);

    if (error) return { ok: false, error: error.message };

    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "admin_intake_updated",
      entity: "clients",
      entity_id: resolved.userId,
      before: { keys: Object.keys(before) },
      after: {
        fields: Object.keys(intake),
        changed: diffs.map((d) => d.field),
        diffs,
      },
    });

    const slug = resolved.clientId.toLowerCase();
    revalidatePath(`/admin/users/${slug}`);
    revalidatePath(`/admin/users/${slug}/info`);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Speichern fehlgeschlagen",
    };
  }
}
