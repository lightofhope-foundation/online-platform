import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeadDetailCards } from "@/components/lead-vault/LeadDetailCards";
import { SetterClientTherapistAssignment } from "@/components/setter/SetterClientTherapistAssignment";
import { AkteHistoryLazy } from "@/components/staff/AkteHistoryLazy";
import { TherapistClientTiles } from "@/components/therapist/TherapistClientTiles";
import { ClientOnHoldSwitch } from "@/components/therapist/ClientOnHoldSwitch";
import { TherapyCompletedSwitch } from "@/components/therapist/TherapyCompletedSwitch";
import { fetchTherapistOptions } from "@/lib/adminTherapistData";
import { formatClientNameWithHold } from "@/lib/therapiePlaetzeAllowlist";
import { checkTherapistAccess } from "@/lib/authRoles";
import {
  isValidClientIdFormat,
  normalizeClientIdForUrl,
} from "@/lib/clientId";
import { opTitleForClientSlug } from "@/lib/opPageTitle";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { loadTherapistClientDetail } from "@/lib/therapistClients";
import { userHasClientStaffOverride } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return opTitleForClientSlug(slug);
}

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

  const isLeadLike =
    detail.pipelineStatus === "lead" || detail.pipelineStatus === "lost";
  // Leads müssen für Therapeuten öffnen + bearbeitbar sein (Suche / manuelle Anlage)
  const canEdit =
    detail.isAssignedTherapist || staffOverride || isLeadLike;
  const fromTeamleadList = staffOverride && !detail.isAssignedTherapist;
  const backHref = isLeadLike
    ? "/therapist/clients"
    : fromTeamleadList
      ? "/teamlead/clients"
      : "/therapist/clients";
  const backLabel = isLeadLike
    ? "← Meine Klienten"
    : fromTeamleadList
      ? "← Klienten"
      : "← Meine Klienten";

  const intake = detail.intake;
  const onHold = Boolean(intake.on_hold);
  const displayName = formatClientNameWithHold(detail.name, onHold);

  const therapists = isLeadLike
    ? await fetchTherapistOptions(getSupabaseAdminClient())
    : [];
  const currentTherapistLabel =
    typeof intake.therapist_name === "string" && intake.therapist_name.trim()
      ? intake.therapist_name.trim()
      : null;

  return (
    <div className="space-y-8">
      <Link href={backHref} className="text-sm text-[#63eca9] hover:underline">
        {backLabel}
      </Link>

      {isLeadLike ? (
        <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100/90">
          Dies ist noch ein <strong className="font-medium">Lead</strong>
          {detail.pipelineStatus === "lost" ? " (verloren)" : ""}. Weise einen
          Therapeuten zu — dann wird daraus ein Klient und erscheint unter „Meine
          Klienten“.
        </p>
      ) : null}

      {!detail.isAssignedTherapist && !staffOverride && !isLeadLike ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/55">
          Plattformweite Einsicht — dieser Klient ist dir nicht zugewiesen (nur Lesen).
        </p>
      ) : null}

      {staffOverride && !detail.isAssignedTherapist && !isLeadLike ? (
        <p className="rounded-xl border border-[#63eca9]/25 bg-[#63eca9]/08 px-4 py-3 text-sm text-[#63eca9]/90">
          Teamleitung — Vollzugriff (Akte bearbeiten + Sitzungsakte).
        </p>
      ) : null}

      <LeadDetailCards
        name={displayName}
        clientId={detail.clientId}
        accessRevoked={detail.accessRevoked}
        intake={intake}
        eyebrow={isLeadLike ? "Akte | Lead" : "Akte"}
        pipelineStatus={detail.pipelineStatus}
        statusHint={
          detail.archived ? "archiviert" : onHold ? "on hold" : null
        }
        editable={canEdit && detail.pipelineStatus !== "lost"}
      />

      {isLeadLike && detail.pipelineStatus === "lead" ? (
        <>
          <div
            className="mx-1 border-t border-white/10"
            role="separator"
            aria-hidden
          />
          <section className="rounded-[20px] border border-white/12 bg-white/[0.03] p-5">
            <h2 className="mb-1 text-lg font-medium text-white">
              Therapeut zuweisen
            </h2>
            <p className="mb-4 text-sm text-white/50">
              Zuweisung macht den Lead zum Klienten — erscheint dann unter „Meine
              Klienten“ des Therapeuten.
            </p>
            <SetterClientTherapistAssignment
              clientUserId={detail.userId}
              currentTherapistUserId={detail.therapistUserId}
              currentTherapistLabel={currentTherapistLabel}
              therapists={therapists}
              redirectOnAssign={`/therapist/clients/${detail.clientId.toLowerCase()}`}
            />
          </section>
        </>
      ) : null}

      {canEdit && !isLeadLike ? (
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
        <AkteHistoryLazy clientUserId={detail.userId} />
      </section>
    </div>
  );
}
