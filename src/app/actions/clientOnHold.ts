"use server";

import { revalidatePath } from "next/cache";
import { checkAdminAccess } from "@/lib/checkAdminAccess";
import { checkTherapistAccess } from "@/lib/authRoles";
import { resolveClientProfileByClientId } from "@/lib/clientVideoUnlock";
import { userHasPortalRole } from "@/lib/userRoles";
import type { Json } from "@/lib/database.types";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export async function staffSetClientOnHold(
  clientId: string,
  onHold: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const admin = getSupabaseAdminClient();
    let actorId: string | null = null;

    try {
      const { user } = await checkAdminAccess();
      actorId = user.id;
    } catch {
      const { user, supabase, roles } = await checkTherapistAccess();
      actorId = user.id;
      const resolved = await resolveClientProfileByClientId(supabase, clientId);
      if (!userHasPortalRole(roles, "teamlead") && !userHasPortalRole(roles, "admin")) {
        const { data: row } = await admin
          .from("clients")
          .select("therapist_user_id")
          .eq("user_id", resolved.userId)
          .maybeSingle();
        if (row?.therapist_user_id !== user.id) {
          return { ok: false, error: "Kein Zugriff." };
        }
      }
    }

    const resolved = await resolveClientProfileByClientId(admin, clientId);
    const { data: before } = await admin
      .from("clients")
      .select("intake_data")
      .eq("user_id", resolved.userId)
      .maybeSingle();
    const intake =
      before?.intake_data &&
      typeof before.intake_data === "object" &&
      !Array.isArray(before.intake_data)
        ? { ...(before.intake_data as Record<string, unknown>) }
        : {};
    intake.on_hold = onHold;

    const { error } = await admin
      .from("clients")
      .update({
        intake_data: intake as Json,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", resolved.userId);
    if (error) return { ok: false, error: error.message };

    await admin.from("audit_logs").insert({
      actor_id: actorId,
      action: onHold ? "client_on_hold" : "client_off_hold",
      entity: "clients",
      entity_id: resolved.userId,
      before: { on_hold: !onHold },
      after: { on_hold: onHold },
    });

    const slug = resolved.clientId.toLowerCase();
    revalidatePath(`/therapist/clients/${slug}`);
    revalidatePath("/therapist/clients");
    revalidatePath("/therapist");
    revalidatePath(`/setter/users/${slug}`);
    revalidatePath(`/admin/users/${slug}/info`);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Speichern fehlgeschlagen",
    };
  }
}
