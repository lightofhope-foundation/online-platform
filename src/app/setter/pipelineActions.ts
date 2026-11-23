"use server";

import { revalidatePath } from "next/cache";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { createLohClientFromContact } from "@/lib/notion/pipelineSync";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import {
  userHasPortalRole,
  type PortalRole,
} from "@/lib/userRoles";

function canAssign(roles: PortalRole[]): boolean {
  return (
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "setter_closer")
  );
}

/**
 * Notion-Kontakt → LOH-Klient + Therapeut (schreibt nicht nach Notion).
 */
export async function assignTherapistToPipelineContact(
  notionPageId: string,
  therapistUserId: string
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  try {
    const { user, roles } = await checkSetterAccess();
    if (!canAssign(roles)) {
      return { ok: false, error: "Keine Berechtigung." };
    }

    const pageId = notionPageId.trim();
    const therapistId = therapistUserId.trim();
    if (!pageId || !therapistId) {
      return { ok: false, error: "Kontakt und Therapeut erforderlich." };
    }

    const admin = getSupabaseAdminClient();
    const { data: contact } = await admin
      .from("notion_pipeline_contacts")
      .select(
        "notion_page_id, name, email, phone, therapieart, infotext, loh_user_id, therapeut_notion"
      )
      .eq("notion_page_id", pageId)
      .maybeSingle();

    if (!contact) {
      return { ok: false, error: "Kontakt nicht im Mirror gefunden. Sync abwarten." };
    }

    const { data: therapistProfile } = await admin
      .from("profiles")
      .select("user_id, role")
      .eq("user_id", therapistId)
      .maybeSingle();

    const isTherapist =
      therapistProfile?.role === "therapist" ||
      (
        await admin
          .from("profile_extra_roles")
          .select("user_id")
          .eq("user_id", therapistId)
          .eq("role", "therapist")
          .maybeSingle()
      ).data != null;

    if (!isTherapist) {
      return { ok: false, error: "Ungültiger Therapeut." };
    }

    if (contact.loh_user_id) {
      const now = new Date().toISOString();
      await admin
        .from("clients")
        .update({
          therapist_user_id: therapistId,
          pipeline_status: "client",
          updated_at: now,
        })
        .eq("user_id", contact.loh_user_id);

      revalidatePath("/setter/leadboard");
      revalidatePath("/setter/clients");
      return { ok: true, userId: contact.loh_user_id };
    }

    const result = await createLohClientFromContact({
      notionPageId: pageId,
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      therapieart: contact.therapieart,
      infotext: contact.infotext,
      therapistUserId: therapistId,
      actorId: user.id,
      source: "loh_assign_from_pipeline",
    });

    if (!result.ok) return result;

    revalidatePath("/setter/leadboard");
    revalidatePath("/setter/clients");
    revalidatePath("/setter/leads");
    revalidatePath(`/setter/pipeline/${encodeURIComponent(pageId)}`);
    return result;
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Zuweisung fehlgeschlagen",
    };
  }
}
