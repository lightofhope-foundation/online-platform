import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TherapistClientRecordingsOverview } from "@/components/therapist/TherapistClientRecordingsOverview";
import { RecordingsSharePanel } from "@/components/therapist/RecordingsSharePanel";
import { checkTherapistAccess } from "@/lib/authRoles";
import {
  assertTherapistOwnsClient,
  resolveClientProfileByClientId,
} from "@/lib/clientVideoUnlock";
import {
  isValidClientIdFormat,
  normalizeClientIdForUrl,
} from "@/lib/clientId";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { opTitleForClientSlug } from "@/lib/opPageTitle";
import {
  ensureRecordingsShareToken,
  recordingsShareAbsoluteUrl,
} from "@/lib/recordingsShare";
import { loadTherapySessionRecordingMeta } from "@/lib/therapySessions";
import { userHasClientStaffOverride } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return opTitleForClientSlug(slug, "Sitzungsaufnahmen");
}

export default async function TherapistClientRecordingsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const clientId = normalizeClientIdForUrl(slug);
  if (!isValidClientIdFormat(clientId)) notFound();

  const { user, supabase, roles } = await checkTherapistAccess();
  const resolved = await resolveClientProfileByClientId(supabase, clientId);
  await assertTherapistOwnsClient(supabase, user.id, resolved.userId, roles);

  const staffOverride = userHasClientStaffOverride(roles);
  const { data: clientRow } = await supabase
    .from("clients")
    .select("therapist_user_id, recordings_share_token")
    .eq("user_id", resolved.userId)
    .maybeSingle();

  const isAssigned = clientRow?.therapist_user_id === user.id;
  if (!isAssigned && !staffOverride) notFound();

  const displayName = resolvePersonLabel(
    resolved.profile.first_name,
    resolved.profile.last_name,
    null,
    null
  );

  const sessions = await loadTherapySessionRecordingMeta(
    supabase,
    resolved.userId
  );
  const bunnyLibraryId = process.env.BUNNY_STREAM_LIBRARY_ID?.trim() ?? "";

  let shareUrl: string | null = null;
  const existing =
    typeof clientRow?.recordings_share_token === "string"
      ? clientRow.recordings_share_token.trim()
      : "";
  if (existing) {
    shareUrl = recordingsShareAbsoluteUrl(existing);
  } else {
    const token = await ensureRecordingsShareToken(supabase, resolved.userId);
    shareUrl = recordingsShareAbsoluteUrl(token);
  }

  const backHref = `/therapist/clients/${resolved.clientId.toLowerCase()}`;

  return (
    <div className="space-y-8">
      <div>
        <Link href={backHref} className="text-sm text-[#63eca9] hover:underline">
          ← Zurück zur Klienten-Akte
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold text-white">
          Sitzungsaufnahmen
        </h1>
        <p className="mt-1 text-sm text-white/55">
          {displayName} · Übersicht, Freigabe-Status und Gesamtlink für den
          Klienten.
        </p>
      </div>

      <RecordingsSharePanel
        clientId={resolved.clientId}
        initialUrl={shareUrl}
      />

      <TherapistClientRecordingsOverview
        clientId={resolved.clientId}
        sessions={sessions}
        bunnyLibraryId={bunnyLibraryId}
      />
    </div>
  );
}
