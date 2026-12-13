import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { LeadDetailCards } from "@/components/lead-vault/LeadDetailCards";
import { TherapyCompletedSwitch } from "@/components/therapist/TherapyCompletedSwitch";
import { LeadLifecycleActions } from "@/components/setter/LeadLifecycleActions";
import { LeadEgAssignment } from "@/components/setter/LeadEgAssignment";
import { SetterClientTherapistAssignment } from "@/components/setter/SetterClientTherapistAssignment";
import { AkteHistoryLazy } from "@/components/staff/AkteHistoryLazy";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { fetchTherapistOptions } from "@/lib/adminTherapistData";
import {
  clientIdLookupVariants,
  isValidClientIdFormat,
  normalizeClientIdForUrl,
} from "@/lib/clientId";
import { hydrateIntakeForDisplay, parseIntake } from "@/lib/leadVault";
import { formatClientNameWithHold } from "@/lib/therapiePlaetzeAllowlist";
import { ClientOnHoldSwitch } from "@/components/therapist/ClientOnHoldSwitch";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { opTitleForClientSlug } from "@/lib/opPageTitle";
import {
  canAssignTherapist,
  normalizePipelineStatus,
  PIPELINE_STATUS_LABEL,
} from "@/lib/pipelineStatus";
import { userHasPortalRole } from "@/lib/userRoles";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return opTitleForClientSlug(slug);
}

async function TherapistAssignSection({
  clientUserId,
  currentTherapistUserId,
  currentTherapistLabel,
  redirectOnAssign,
}: {
  clientUserId: string;
  currentTherapistUserId: string | null;
  currentTherapistLabel: string | null;
  redirectOnAssign: string;
}) {
  const supabase = getSupabaseAdminClient();
  const therapists = await fetchTherapistOptions(supabase);
  return (
    <>
      <div className="mx-1 border-t border-white/10" role="separator" aria-hidden />
      <section className="rounded-[20px] border border-white/12 bg-white/[0.03] p-5">
        <h2 className="mb-1 text-lg font-medium text-white">Therapeut zuweisen</h2>
        <p className="mb-4 text-sm text-white/50">
          Zuweisung macht den Lead zum Klienten — erscheint dann unter „Meine
          Klienten“ des Therapeuten.
        </p>
        <SetterClientTherapistAssignment
          clientUserId={clientUserId}
          currentTherapistUserId={currentTherapistUserId}
          currentTherapistLabel={currentTherapistLabel}
          therapists={therapists}
          redirectOnAssign={redirectOnAssign}
        />
      </section>
    </>
  );
}

async function EgAssignSection({
  clientUserId,
  currentEgUserId,
  currentEgLabel,
}: {
  clientUserId: string;
  currentEgUserId: string | null;
  currentEgLabel: string | null;
}) {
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

  const egOptions = [...egIds].map((id) => ({
    user_id: id,
    label: labelById.get(id) ?? id.slice(0, 8),
  }));

  return (
    <LeadEgAssignment
      clientUserId={clientUserId}
      currentEgUserId={currentEgUserId}
      currentEgLabel={currentEgLabel}
      options={egOptions}
    />
  );
}

export default async function SetterClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const egView = sp.view === "eg";
  const clientId = normalizeClientIdForUrl(slug);
  if (!isValidClientIdFormat(clientId)) notFound();

  const { roles } = await checkSetterAccess();
  const supabase = getSupabaseAdminClient();

  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, role, first_name, last_name, client_id, display_alias")
    .in("client_id", clientIdLookupVariants(clientId))
    .limit(1);
  const profile = profiles?.[0];

  if (!profile?.client_id || profile.role !== "client") notFound();

  // Kritikalpfad: nur Akte-Row — Staff-Dropdowns / Zuweisungsoptionen lazy
  const { data: clientRow } = await supabase
    .from("clients")
    .select(
      "intake_data, access_revoked, therapist_user_id, pipeline_status, erstgespraechler_user_id, archived_at"
    )
    .eq("user_id", profile.user_id)
    .maybeSingle();

  const staffIds = new Set<string>();
  if (clientRow?.therapist_user_id) staffIds.add(clientRow.therapist_user_id);
  if (clientRow?.erstgespraechler_user_id) {
    staffIds.add(clientRow.erstgespraechler_user_id);
  }

  const { data: staffProfiles } =
    staffIds.size > 0
      ? await supabase
          .from("profiles")
          .select("user_id, first_name, last_name, display_alias")
          .in("user_id", [...staffIds])
      : { data: [] as Array<{
          user_id: string;
          first_name: string | null;
          last_name: string | null;
          display_alias: string | null;
        }> };

  const labelById = new Map(
    (staffProfiles ?? []).map((p) => [
      p.user_id,
      resolvePersonLabel(p.first_name, p.last_name, null, p.display_alias),
    ])
  );

  const resolvedTherapistLabel = clientRow?.therapist_user_id
    ? labelById.get(clientRow.therapist_user_id) ?? null
    : null;
  const currentEgLabel = clientRow?.erstgespraechler_user_id
    ? labelById.get(clientRow.erstgespraechler_user_id) ?? null
    : null;

  const intake = hydrateIntakeForDisplay(parseIntake(clientRow?.intake_data), {
    therapistLabel: resolvedTherapistLabel,
  });

  const label = resolvePersonLabel(
    profile.first_name,
    profile.last_name,
    intake.email ?? null,
    profile.display_alias
  );

  const pipelineStatus = normalizePipelineStatus(clientRow?.pipeline_status);
  const alreadyAssigned = Boolean(clientRow?.therapist_user_id);

  const isSetter =
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "setter_closer") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead");
  const isEg =
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "setter_closer") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead");

  const showConvert = pipelineStatus === "lead";
  const showTherapistAssign = isEg && canAssignTherapist(pipelineStatus);
  const showTherapistAssignSetter =
    isSetter && canAssignTherapist(pipelineStatus);
  const showTherapistSection = showTherapistAssign || showTherapistAssignSetter;

  const backHref = egView ? "/setter/eg/meine-leads" : "/setter/leads";
  const backLabel = egView ? "← Meine Leads" : "← Leads";
  const detailQuery = egView ? "?view=eg" : "";

  return (
    <div className="space-y-8">
      <Link href={backHref} className="text-sm text-[#63eca9] hover:underline">
        {backLabel}
      </Link>

      <div className="flex flex-wrap items-center gap-2 text-xs text-white/50">
        <span className="rounded-full border border-white/15 px-2.5 py-1">
          {PIPELINE_STATUS_LABEL[pipelineStatus]}
        </span>
        {alreadyAssigned ? (
          <span className="rounded-full border border-amber-400/30 px-2.5 py-1 text-amber-100/80">
            {resolvedTherapistLabel
              ? `Therapeut: ${resolvedTherapistLabel}`
              : "Therapeut zugewiesen"}
          </span>
        ) : null}
        {currentEgLabel ? (
          <span className="rounded-full border border-white/15 px-2.5 py-1">
            EG: {currentEgLabel}
          </span>
        ) : null}
      </div>

      <LeadDetailCards
        name={formatClientNameWithHold(label, Boolean(intake.on_hold))}
        clientId={profile.client_id}
        accessRevoked={clientRow?.access_revoked ?? false}
        intake={intake}
        eyebrow="Akte"
        pipelineStatus={pipelineStatus}
        statusHint={
          clientRow?.archived_at
            ? "archiviert"
            : intake.on_hold
              ? "on hold"
              : null
        }
        editable
        saveVia="setter"
      />

      {pipelineStatus === "client" ? (
        <>
          <ClientOnHoldSwitch
            clientId={profile.client_id}
            initialOnHold={Boolean(intake.on_hold)}
          />
          <TherapyCompletedSwitch
            clientId={profile.client_id}
            initialCompleted={Boolean(clientRow?.archived_at)}
          />
        </>
      ) : null}

      {showConvert ? (
        <LeadLifecycleActions clientUserId={profile.user_id} />
      ) : null}

      {(isSetter || isEg) && pipelineStatus === "lead" ? (
        <Suspense
          fallback={
            <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
          }
        >
          <EgAssignSection
            clientUserId={profile.user_id}
            currentEgUserId={clientRow?.erstgespraechler_user_id ?? null}
            currentEgLabel={currentEgLabel}
          />
        </Suspense>
      ) : null}

      {showTherapistSection ? (
        <Suspense
          fallback={
            <div className="h-36 animate-pulse rounded-[20px] border border-white/10 bg-white/[0.03]" />
          }
        >
          <TherapistAssignSection
            clientUserId={profile.user_id}
            currentTherapistUserId={clientRow?.therapist_user_id ?? null}
            currentTherapistLabel={resolvedTherapistLabel}
            redirectOnAssign={egView ? `/setter/eg${detailQuery}` : "/setter/clients"}
          />
        </Suspense>
      ) : null}

      <section className="space-y-3 pt-4">
        <h2 className="text-lg font-medium text-white">Historie</h2>
        <AkteHistoryLazy clientUserId={profile.user_id} />
      </section>
    </div>
  );
}
