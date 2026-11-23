import Link from "next/link";
import { notFound } from "next/navigation";
import { LeadDetailCards } from "@/components/lead-vault/LeadDetailCards";
import { AkteHistoryPanel } from "@/components/staff/AkteHistoryPanel";
import { TherapistClientTiles } from "@/components/therapist/TherapistClientTiles";
import { ClientOnHoldSwitch } from "@/components/therapist/ClientOnHoldSwitch";
import { TherapyCompletedSwitch } from "@/components/therapist/TherapyCompletedSwitch";
import { formatClientNameWithHold } from "@/lib/therapiePlaetzeAllowlist";
import { checkTherapistAccess } from "@/lib/authRoles";
import { loadAkteHistory } from "@/lib/akteHistory";
import {
  isValidClientIdFormat,
  normalizeClientIdForUrl,
} from "@/lib/clientId";
import { fetchIntakeStaffNameOptions } from "@/lib/intakeStaffOptions";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { loadTherapistClientDetail } from "@/lib/therapistClients";
import { userHasClientStaffOverride } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export default async function TherapistClientDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const clientId = normalizeClientIdForUrl(slug);

  if (!isValidClientIdFormat(clientId)) {
    notFound();
  }

  const { user, supabase, roles } = await checkTherapistAccess();
  const staffOverride = userHasClientStaffOverride(roles);
  const detail = await loadTherapistClientDetail(supabase, user.id, clientId);
  if (!detail) notFound();

  const canEdit = detail.isAssignedTherapist || staffOverride;
  const fromTeamleadList = staffOverride && !detail.isAssignedTherapist;
  const backHref = fromTeamleadList ? "/teamlead/clients" : "/therapist/clients";
  const backLabel = fromTeamleadList ? "← Klienten" : "← Meine Klienten";

  const admin = getSupabaseAdminClient();
  const [staffOptions, history] = await Promise.all([
    canEdit ? fetchIntakeStaffNameOptions(admin) : Promise.resolve(undefined),
    loadAkteHistory(admin, detail.userId),
  ]);

  const intake = detail.intake;
  const onHold = Boolean(intake.on_hold);
  const displayName = formatClientNameWithHold(detail.name, onHold);

  return (
    <div className="space-y-8">
      <Link href={backHref} className="text-sm text-[#63eca9] hover:underline">
        {backLabel}
      </Link>

      {!detail.isAssignedTherapist && !staffOverride ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/55">
          Plattformweite Einsicht — dieser Klient ist dir nicht zugewiesen (nur Lesen).
        </p>
      ) : null}

      {staffOverride && !detail.isAssignedTherapist ? (
        <p className="rounded-xl border border-[#63eca9]/25 bg-[#63eca9]/08 px-4 py-3 text-sm text-[#63eca9]/90">
          Teamleitung — Vollzugriff (Akte bearbeiten + Sitzungsakte).
        </p>
      ) : null}

      <LeadDetailCards
        name={displayName}
        clientId={detail.clientId}
        accessRevoked={detail.accessRevoked}
        intake={intake}
        eyebrow="Akte"
        pipelineStatus="client"
        statusHint={
          detail.archived ? "archiviert" : onHold ? "on hold" : null
        }
        editable={canEdit}
        staffOptions={staffOptions}
      />

      {canEdit ? (
        <>
          <ClientOnHoldSwitch
            clientId={detail.clientId}
            initialOnHold={onHold}
          />
          <TherapyCompletedSwitch
            clientId={detail.clientId}
            initialCompleted={detail.archived}
          />
          <div
            className="mx-1 border-t border-white/10"
            role="separator"
            aria-hidden
          />
          <TherapistClientTiles clientId={detail.clientId} />
        </>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-medium text-white">Historie</h2>
        <AkteHistoryPanel entries={history} />
      </section>
    </div>
  );
}
