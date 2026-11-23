"use server";

import { revalidatePath } from "next/cache";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { resolveClientProfileByClientId } from "@/lib/clientVideoUnlock";
import { getUserPortalRoles, userHasPortalRole } from "@/lib/userRoles";

export async function staffSetTherapyCompleted(
  clientId: string,
  completed: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await getAuthUserFromCookie();
    if (!user) return { ok: false, error: "Nicht angemeldet." };

    const roles = await getUserPortalRoles(user.id);
    const allowed =
      userHasPortalRole(roles, "admin") ||
      userHasPortalRole(roles, "therapist") ||
      userHasPortalRole(roles, "teamlead") ||
      userHasPortalRole(roles, "setter");
    if (!allowed) return { ok: false, error: "Keine Berechtigung." };

    const admin = getSupabaseAdminClient();
    const resolved = await resolveClientProfileByClientId(admin, clientId);

    if (
      userHasPortalRole(roles, "therapist") &&
      !userHasPortalRole(roles, "admin") &&
      !userHasPortalRole(roles, "teamlead")
    ) {
      const { data: client } = await admin
        .from("clients")
        .select("therapist_user_id")
        .eq("user_id", resolved.userId)
        .maybeSingle();
      if (client?.therapist_user_id !== user.id) {
        return { ok: false, error: "Nur der zugewiesene Therapeut darf das setzen." };
      }
    }

    const now = new Date().toISOString();
    const { error } = await admin
      .from("clients")
      .update({
        archived_at: completed ? now : null,
        updated_at: now,
      })
      .eq("user_id", resolved.userId);

    if (error) return { ok: false, error: error.message };

    await admin.from("audit_logs").insert({
      actor_id: user.id,
      action: completed ? "therapy_completed" : "therapy_reopened",
      entity: "clients",
      entity_id: resolved.userId,
      before: null,
      after: { archived: completed },
    });

    const slug = resolved.clientId.toLowerCase();
    revalidatePath(`/therapist/clients/${slug}`);
    revalidatePath("/therapist/clients");
    revalidatePath(`/admin/users/${slug}/info`);
    revalidatePath(`/admin/users/${slug}`);
    revalidatePath("/admin/therapists/overview");
    revalidatePath("/teamlead/team");
    revalidatePath(`/setter/users/${slug}`);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Speichern fehlgeschlagen",
    };
  }
}
