import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LeadDetailCards } from "@/components/lead-vault/LeadDetailCards";
import { ClientOnHoldSwitch } from "@/components/therapist/ClientOnHoldSwitch";
import { TherapyCompletedSwitch } from "@/components/therapist/TherapyCompletedSwitch";
import { formatClientNameWithHold } from "@/lib/therapiePlaetzeAllowlist";
import { AkteHistoryPanel } from "@/components/staff/AkteHistoryPanel";
import { loadAkteHistory } from "@/lib/akteHistory";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import {
  clientIdLookupVariants,
  isValidClientIdFormat,
  normalizeClientIdForUrl,
} from "@/lib/clientId";
import { fetchIntakeStaffNameOptions } from "@/lib/intakeStaffOptions";
import { hydrateIntakeForDisplay, parseIntake } from "@/lib/leadVault";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { normalizePipelineStatus } from "@/lib/pipelineStatus";

export const dynamic = "force-dynamic";

export default async function AdminUserInfoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const clientId = normalizeClientIdForUrl(slug);
  if (!isValidClientIdFormat(clientId)) notFound();

  const admin = getSupabaseAdminClient();
  const { data: profiles } = await admin
    .from("profiles")
    .select("user_id, role, first_name, last_name, client_id, display_alias")
    .in("client_id", clientIdLookupVariants(clientId))
    .limit(1);
  const profile = profiles?.[0];

  if (!profile?.client_id) notFound();
  if (profile.role !== "client") {
    redirect(`/admin/users/${encodeURIComponent(clientId)}`);
  }

  const { data: authUserRes } = await admin.auth.admin.getUserById(profile.user_id);
  const [{ data: clientRow }, staffOptions, history] = await Promise.all([
    admin
      .from("clients")
      .select(
        "intake_data, access_revoked, archived_at, pipeline_status, therapist_user_id"
      )
      .eq("user_id", profile.user_id)
      .maybeSingle(),
    fetchIntakeStaffNameOptions(admin),
    loadAkteHistory(admin, profile.user_id),
  ]);

  let therapistLabel: string | null = null;
  if (clientRow?.therapist_user_id) {
    const { data: th } = await admin
      .from("profiles")
      .select("first_name, last_name, display_alias")
      .eq("user_id", clientRow.therapist_user_id)
      .maybeSingle();
    if (th) {
      therapistLabel = resolvePersonLabel(
        th.first_name,
        th.last_name,
        null,
        th.display_alias
      );
    }
  }

  const intake = hydrateIntakeForDisplay(parseIntake(clientRow?.intake_data), {
    authEmail: authUserRes?.user?.email ?? null,
    therapistLabel,
  });

  const label = resolvePersonLabel(
    profile.first_name,
    profile.last_name,
    authUserRes?.user?.email,
    profile.display_alias
  );
  const pipelineStatus = normalizePipelineStatus(clientRow?.pipeline_status);

  return (
    <div className="space-y-6">
      <Link
        href={`/admin/users/${profile.client_id.toLowerCase()}`}
        className="text-sm text-[#63eca9] hover:underline"
      >
        ← Zurück zu {label}
      </Link>

      <LeadDetailCards
        name={formatClientNameWithHold(label, Boolean(intake.on_hold))}
        clientId={profile.client_id}
        accessRevoked={clientRow?.access_revoked ?? false}
        intake={intake}
        eyebrow="Informationen"
        pipelineStatus={pipelineStatus}
        statusHint={
          clientRow?.archived_at
            ? "archiviert"
            : intake.on_hold
              ? "on hold"
              : null
        }
        editable
        saveVia="admin"
        staffOptions={staffOptions}
      />

      <ClientOnHoldSwitch
        clientId={profile.client_id}
        initialOnHold={Boolean(intake.on_hold)}
      />

      <TherapyCompletedSwitch
        clientId={profile.client_id}
        initialCompleted={Boolean(clientRow?.archived_at)}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-medium text-white">Historie</h2>
        <AkteHistoryPanel entries={history} />
      </section>
    </div>
  );
}
