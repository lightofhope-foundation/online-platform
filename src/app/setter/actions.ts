"use server";

import { revalidatePath } from "next/cache";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { recordTherapistAssignmentChange } from "@/lib/clientTherapistHistory";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { slugifyLeadChannel } from "@/lib/leadChannels";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { ensureTherapySessionsSeeded } from "@/lib/therapySessions";
import {
  canAssignTherapist,
  canConvertLead,
  canMarkLost,
  normalizePipelineStatus,
} from "@/lib/pipelineStatus";
import {
  getUserPortalRoles,
  userHasPortalRole,
  userHasSalesAccess,
  type PortalRole,
} from "@/lib/userRoles";

/** Softlaunch: Lead anlegen — Admin, TL, EG/Sales, Therapeut */
async function checkManualLeadCreateAccess() {
  const user = await getAuthUserFromCookie();
  if (!user) throw new Error("Nicht autorisiert");
  const roles = await getUserPortalRoles(user.id);
  const allowed =
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "therapist") ||
    userHasSalesAccess(roles);
  if (!allowed) throw new Error("Nicht autorisiert");
  return { user, roles, supabase: getSupabaseAdminClient() };
}

/** Setter / Admin / Teamlead: Lead → Klient / verloren */
function canConvertLeadRoles(roles: PortalRole[]): boolean {
  return (
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "setter_closer")
  );
}

/** EG darf zugewiesene Leads als verloren markieren; Setter ebenfalls */
function canMarkLostRoles(roles: PortalRole[]): boolean {
  return (
    canConvertLeadRoles(roles) ||
    userHasPortalRole(roles, "erstgespraechler")
  );
}

function canAssignTherapistRoles(roles: PortalRole[]): boolean {
  return (
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "setter_closer") ||
    userHasPortalRole(roles, "therapist")
  );
}

function canAssignEgRoles(roles: PortalRole[]): boolean {
  return (
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "setter_closer") ||
    userHasPortalRole(roles, "erstgespraechler")
  );
}

function revalidateStaffLists(clientId: string | null | undefined) {
  revalidatePath("/setter/leads");
  revalidatePath("/setter/clients");
  revalidatePath("/setter/users");
  revalidatePath("/setter/eg");
  revalidatePath("/setter/eg/meine-leads");
  revalidatePath("/admin/leads");
  revalidatePath("/admin/clients");
  revalidatePath("/admin/my-clients");
  revalidatePath("/therapist/leads");
  revalidatePath("/therapist/all-clients");
  revalidatePath("/therapist/clients");
  revalidatePath("/teamlead/leads");
  revalidatePath("/teamlead/clients");
  revalidatePath("/teamlead/my-clients");
  revalidatePath("/setter/eg");
  if (clientId) {
    revalidatePath(`/setter/users/${clientId.toLowerCase()}`);
  }
}

export type SetterCreateClientInput = {
  email: string;
  /** Optional — server generates a temp password if empty */
  password?: string;
  firstName: string;
  lastName: string;
  phone?: string;
  address?: string;
  problems?: string;
  sideNote?: string;
  /** Slug aus lead_channels (bark, google, meta oder eigener Kanal) */
  leadChannel?: string;
  setterName?: string;
  erstgespraechlerUserId?: string | null;
  /** If set: Lead wird angelegt und sofort zum Klienten (wie Therapeut-Zuweisung) */
  therapistUserId?: string | null;
};

/** Neuen Kanal anlegen (z. B. Empfehlung). Builtin-Slugs bleiben unverändert. */
export async function addLeadChannel(
  label: string
): Promise<
  | { ok: true; slug: string; label: string }
  | { ok: false; error: string }
> {
  try {
    await checkManualLeadCreateAccess();
    const supabase = getSupabaseAdminClient();
    const trimmed = label.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      return { ok: false, error: "Kanalname: 2–60 Zeichen." };
    }
    const slug = slugifyLeadChannel(trimmed);
    if (!slug || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(slug)) {
      return { ok: false, error: "Kanalname enthält keine gültigen Zeichen." };
    }

    const { data: existing } = await supabase
      .from("lead_channels")
      .select("slug, label")
      .eq("slug", slug)
      .maybeSingle();
    if (existing) {
      return { ok: true, slug: existing.slug, label: existing.label };
    }

    const { error } = await supabase.from("lead_channels").insert({
      slug,
      label: trimmed,
      builtin: false,
      sort_order: 100,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, slug, label: trimmed };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Kanal konnte nicht angelegt werden",
    };
  }
}

/** Softlaunch: legt immer zuerst einen Lead an; Therapeut → dann Klient. */
export async function setterCreateClient(
  input: SetterCreateClientInput
): Promise<
  | { ok: true; clientId: string | null; asClient: boolean }
  | { ok: false; error: string }
> {
  try {
    const { user, roles } = await checkManualLeadCreateAccess();
    const supabase = getSupabaseAdminClient();

    const email = input.email.trim().toLowerCase();
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const password =
      input.password?.trim() && input.password.trim().length >= 8
        ? input.password.trim()
        : `Tmp-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}!`;

    if (!email) {
      return { ok: false, error: "E-Mail ist erforderlich." };
    }
    if (!firstName || !lastName) {
      return { ok: false, error: "Vor- und Nachname sind Pflicht." };
    }

    const egId = input.erstgespraechlerUserId?.trim() || null;
    const therapistId = input.therapistUserId?.trim() || null;

    if (egId) {
      const egRoles = await import("@/lib/userRoles").then((m) =>
        m.getUserPortalRoles(egId)
      );
      if (
        !egRoles.includes("erstgespraechler") &&
        !egRoles.includes("setter_closer") &&
        !egRoles.includes("admin") &&
        !egRoles.includes("teamlead")
      ) {
        return { ok: false, error: "Ungültiger Erstgesprächler." };
      }
    }

    if (therapistId) {
      const { data: therapistProfile } = await supabase
        .from("profiles")
        .select("user_id, role")
        .eq("user_id", therapistId)
        .maybeSingle();
      if (!therapistProfile || therapistProfile.role !== "therapist") {
        return { ok: false, error: "Ungültiger Therapeut." };
      }
    }

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (authError) {
      if (authError.message?.toLowerCase().includes("already")) {
        return { ok: false, error: "Diese E-Mail ist bereits registriert." };
      }
      return { ok: false, error: authError.message };
    }

    const userId = authData.user.id;
    const { error: profileError } = await supabase.from("profiles").insert({
      user_id: userId,
      role: "client",
      first_name: firstName,
      last_name: lastName,
    });

    if (profileError) {
      await supabase.auth.admin.deleteUser(userId);
      return { ok: false, error: profileError.message };
    }

    let closerName: string | null = null;
    if (egId) {
      const { data: egProfile } = await supabase
        .from("profiles")
        .select("first_name, last_name, display_alias")
        .eq("user_id", egId)
        .maybeSingle();
      if (egProfile) {
        closerName = resolvePersonLabel(
          egProfile.first_name,
          egProfile.last_name,
          null,
          egProfile.display_alias
        );
      }
    }

    let therapistName: string | null = null;
    if (therapistId) {
      const { data: tp } = await supabase
        .from("profiles")
        .select("first_name, last_name, display_alias")
        .eq("user_id", therapistId)
        .maybeSingle();
      if (tp) {
        therapistName = resolvePersonLabel(
          tp.first_name,
          tp.last_name,
          null,
          tp.display_alias
        );
      }
    }

    const channelSlug = slugifyLeadChannel(input.leadChannel || "bark") || "bark";
    const { data: channelRow } = await supabase
      .from("lead_channels")
      .select("slug")
      .eq("slug", channelSlug)
      .maybeSingle();
    if (!channelRow) {
      return { ok: false, error: "Unbekannter Kanal. Bitte zuerst über + anlegen." };
    }
    const channel = channelRow.slug;

    const now = new Date().toISOString();
    // Immer zuerst Lead; Therapeut-Zuweisung macht daraus den Klienten
    const asClient = Boolean(therapistId);
    const intake = {
      email,
      phone: input.phone?.trim() || undefined,
      address: input.address?.trim() || undefined,
      problems: input.problems?.trim() || undefined,
      side_note: input.sideNote?.trim() || undefined,
      lead_channel: channel,
      setter_name: input.setterName?.trim() || undefined,
      closer_name: closerName || undefined,
      therapist_name: therapistName || undefined,
      source: "manual_lead_create",
    };

    const { error: clientError } = await supabase.from("clients").insert({
      user_id: userId,
      therapist_user_id: therapistId,
      erstgespraechler_user_id: egId,
      is_paid: false,
      access_revoked: false,
      pipeline_status: asClient ? "client" : "lead",
      intake_data: intake,
      created_at: now,
      updated_at: now,
    });
    if (clientError) {
      await supabase.auth.admin.deleteUser(userId);
      return { ok: false, error: clientError.message };
    }

    if (asClient) {
      await ensureTherapySessionsSeeded(supabase, userId);
      await recordTherapistAssignmentChange(supabase, userId, therapistId);
    }

    const { data: refreshed } = await supabase
      .from("profiles")
      .select("client_id")
      .eq("user_id", userId)
      .single();

    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "setter_lead_created",
      entity: "profiles",
      entity_id: refreshed?.client_id ?? userId,
      before: null,
      after: {
        email,
        pipeline_status: asClient ? "client" : "lead",
        erstgespraechler_user_id: egId,
        therapist_user_id: therapistId,
        lead_channel: channel,
        roles,
        source: "manual_lead_create",
      },
    });

    revalidateStaffLists(refreshed?.client_id);
    return {
      ok: true,
      clientId: refreshed?.client_id ?? null,
      asClient,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Anlegen fehlgeschlagen",
    };
  }
}

export async function setterAssignTherapist(
  clientUserId: string,
  therapistUserId: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    // Therapeuten brauchen Zuweisung ohne Setter-Portal (Softlaunch)
    const user = await getAuthUserFromCookie();
    if (!user) return { ok: false, error: "Nicht autorisiert." };
    const roles = await getUserPortalRoles(user.id);
    const supabase = getSupabaseAdminClient();

    if (!canAssignTherapistRoles(roles)) {
      return { ok: false, error: "Keine Berechtigung." };
    }

    const { data: clientProfile } = await supabase
      .from("profiles")
      .select("user_id, role, client_id")
      .eq("user_id", clientUserId)
      .maybeSingle();

    if (!clientProfile || clientProfile.role !== "client") {
      return { ok: false, error: "Ungültiger Klient." };
    }

    const { data: clientRow } = await supabase
      .from("clients")
      .select("user_id, pipeline_status")
      .eq("user_id", clientUserId)
      .maybeSingle();

    const status = normalizePipelineStatus(clientRow?.pipeline_status);
    if (status === "lost") {
      return { ok: false, error: "Verlorene Leads können keinen Therapeuten bekommen." };
    }
    if (therapistUserId && !canAssignTherapist(status)) {
      return {
        ok: false,
        error: "Therapeut-Zuweisung für diesen Status nicht erlaubt.",
      };
    }

    if (therapistUserId) {
      const { data: therapistProfile } = await supabase
        .from("profiles")
        .select("user_id, role")
        .eq("user_id", therapistUserId)
        .maybeSingle();

      if (!therapistProfile || therapistProfile.role !== "therapist") {
        return { ok: false, error: "Ungültiger Therapeut." };
      }
    }

    const now = new Date().toISOString();
    // Softlaunch: Therapeut zuweisen ⇒ Lead wird Klient
    const nextStatus = therapistUserId ? "client" : status === "client" ? "lead" : status;
    if (clientRow) {
      const { error } = await supabase
        .from("clients")
        .update({
          therapist_user_id: therapistUserId,
          pipeline_status: nextStatus,
          updated_at: now,
        })
        .eq("user_id", clientUserId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("clients").insert({
        user_id: clientUserId,
        therapist_user_id: therapistUserId,
        pipeline_status: therapistUserId ? "client" : "lead",
        is_paid: false,
        access_revoked: false,
        created_at: now,
        updated_at: now,
      });
      if (error) throw error;
    }

    await recordTherapistAssignmentChange(
      supabase,
      clientUserId,
      therapistUserId
    );

    revalidateStaffLists(clientProfile.client_id);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Zuweisung fehlgeschlagen",
    };
  }
}

/** Setter / Admin / Teamlead: Lead → Klient */
export async function convertLeadToClient(
  clientUserId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user, roles, supabase } = await checkSetterAccess();
    if (!canConvertLeadRoles(roles)) {
      return { ok: false, error: "Nur Setter / Admin / Teamlead." };
    }

    const { data: clientRow } = await supabase
      .from("clients")
      .select("user_id, pipeline_status")
      .eq("user_id", clientUserId)
      .maybeSingle();

    if (!clientRow) return { ok: false, error: "Lead nicht gefunden." };
    const status = normalizePipelineStatus(clientRow.pipeline_status);
    if (!canConvertLead(status)) {
      return { ok: false, error: "Nur Leads können zum Klienten gemacht werden." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("client_id")
      .eq("user_id", clientUserId)
      .maybeSingle();

    const now = new Date().toISOString();
    const { error } = await supabase
      .from("clients")
      .update({ pipeline_status: "client", updated_at: now })
      .eq("user_id", clientUserId);
    if (error) throw error;

    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "lead_converted_to_client",
      entity: "clients",
      entity_id: clientUserId,
      before: { pipeline_status: "lead" },
      after: { pipeline_status: "client" },
    });

    revalidateStaffLists(profile?.client_id);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Umwandlung fehlgeschlagen",
    };
  }
}

/** Setter / EG / Admin / Teamlead: Lead als verloren markieren */
export async function markLeadLost(
  clientUserId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user, roles, supabase } = await checkSetterAccess();
    if (!canMarkLostRoles(roles)) {
      return { ok: false, error: "Keine Berechtigung." };
    }

    const { data: clientRow } = await supabase
      .from("clients")
      .select("user_id, pipeline_status")
      .eq("user_id", clientUserId)
      .maybeSingle();

    if (!clientRow) return { ok: false, error: "Lead nicht gefunden." };
    const status = normalizePipelineStatus(clientRow.pipeline_status);
    if (!canMarkLost(status)) {
      return { ok: false, error: "Nur offene Leads können als verloren markiert werden." };
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("client_id")
      .eq("user_id", clientUserId)
      .maybeSingle();

    const now = new Date().toISOString();
    const { error } = await supabase
      .from("clients")
      .update({
        pipeline_status: "lost",
        therapist_user_id: null,
        updated_at: now,
      })
      .eq("user_id", clientUserId);
    if (error) throw error;

    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "lead_marked_lost",
      entity: "clients",
      entity_id: clientUserId,
      before: { pipeline_status: "lead" },
      after: { pipeline_status: "lost" },
    });

    revalidateStaffLists(profile?.client_id);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Markierung fehlgeschlagen",
    };
  }
}

/** Setter / Admin / Teamlead: Lead einem Erstgesprächler zuweisen */
export async function assignLeadToErstgespraechler(
  clientUserId: string,
  erstgespraechlerUserId: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user, roles, supabase } = await checkSetterAccess();
    if (!canAssignEgRoles(roles)) {
      return { ok: false, error: "Keine Berechtigung zur EG-Zuweisung." };
    }

    if (erstgespraechlerUserId) {
      const egRoles = await import("@/lib/userRoles").then((m) =>
        m.getUserPortalRoles(erstgespraechlerUserId)
      );
      if (
        !egRoles.includes("erstgespraechler") &&
        !egRoles.includes("setter_closer")
      ) {
        return { ok: false, error: "Ungültiger Erstgesprächler." };
      }
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("client_id, role")
      .eq("user_id", clientUserId)
      .maybeSingle();
    if (!profile || profile.role !== "client") {
      return { ok: false, error: "Ungültiger Lead." };
    }

    const now = new Date().toISOString();
    const { error } = await supabase
      .from("clients")
      .update({
        erstgespraechler_user_id: erstgespraechlerUserId,
        updated_at: now,
      })
      .eq("user_id", clientUserId);
    if (error) throw error;

    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "lead_assigned_to_eg",
      entity: "clients",
      entity_id: clientUserId,
      before: null,
      after: { erstgespraechler_user_id: erstgespraechlerUserId },
    });

    revalidateStaffLists(profile.client_id);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Zuweisung fehlgeschlagen",
    };
  }
}

export type CustomIntakeCard = {
  id: string;
  column: 0 | 1 | 2;
  title: string;
  body?: string;
};

export type ClientIntakeData = {
  setter_name?: string;
  closer_name?: string;
  payment_plan?: string;
  price_per_session?: string;
  phone?: string;
  email?: string;
  address?: string;
  therapist_name?: string;
  session_start?: string;
  agreement_signed?: boolean;
  platform_added?: boolean;
  problems?: string;
  goals?: string;
  expectations?: string;
  side_note?: string;
  consequences?: string;
  value_tags?: string[];
  free_notes?: string;
  value_set?: string;
  custom_cards?: CustomIntakeCard[];
  card_layout?: [string[], string[], string[]];
  on_hold?: boolean;
  notion_infotext?: string;
  akte_files?: Record<
    string,
    { id: string; name: string; url: string; contentType?: string }[]
  >;
};

export async function setterSaveIntake(
  clientUserId: string,
  intake: ClientIntakeData
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { user, supabase } = await checkSetterAccess();

    const { data: clientProfile } = await supabase
      .from("profiles")
      .select("user_id, role, client_id")
      .eq("user_id", clientUserId)
      .maybeSingle();

    if (!clientProfile || clientProfile.role !== "client") {
      return { ok: false, error: "Ungültiger Klient." };
    }

    const { data: existingClient } = await supabase
      .from("clients")
      .select("user_id, intake_data")
      .eq("user_id", clientUserId)
      .maybeSingle();

    const before =
      existingClient?.intake_data &&
      typeof existingClient.intake_data === "object" &&
      !Array.isArray(existingClient.intake_data)
        ? (existingClient.intake_data as Record<string, unknown>)
        : {};
    const { intakeFieldDiffs } = await import("@/lib/akteHistory");
    const diffs = intakeFieldDiffs(before, intake as Record<string, unknown>);

    const now = new Date().toISOString();
    const mergedIntake = { ...before, ...intake };
    if (existingClient) {
      const { error } = await supabase
        .from("clients")
        .update({
          intake_data: mergedIntake,
          updated_at: now,
        })
        .eq("user_id", clientUserId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("clients").insert({
        user_id: clientUserId,
        intake_data: mergedIntake,
        pipeline_status: "lead",
        is_paid: false,
        access_revoked: false,
        created_at: now,
        updated_at: now,
      });
      if (error) throw error;
    }

    await supabase.from("audit_logs").insert({
      actor_id: user.id,
      action: "setter_intake_updated",
      entity: "clients",
      entity_id: clientUserId,
      before: { keys: Object.keys(before) },
      after: {
        fields: Object.keys(intake),
        changed: diffs.map((d) => d.field),
        diffs,
      },
    });

    revalidateStaffLists(clientProfile.client_id);
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Speichern fehlgeschlagen",
    };
  }
}

/** Save intake by public client_id (for LeadDetailCards). */
export async function setterSaveClientIntake(
  clientId: string,
  intake: ClientIntakeData
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const { supabase } = await checkSetterAccess();
    const { data: profile } = await supabase
      .from("profiles")
      .select("user_id, role")
      .eq("client_id", clientId)
      .maybeSingle();

    if (!profile?.user_id || profile.role !== "client") {
      return { ok: false, error: "Ungültiger Klient." };
    }

    return setterSaveIntake(profile.user_id, intake);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Speichern fehlgeschlagen",
    };
  }
}
