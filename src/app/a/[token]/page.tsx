import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicRecordingsPage } from "@/components/therapy/PublicRecordingsPage";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { opTitle } from "@/lib/opPageTitle";
import { loadTherapySessionRecordingMeta } from "@/lib/therapySessions";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token: raw } = await params;
  const token = decodeURIComponent(raw ?? "").trim();
  if (!token || token.length < 16) {
    return opTitle("Sitzungsaufnahmen", "Freigabe");
  }
  const supabase = getSupabaseAdminClient();
  const { data: client } = await supabase
    .from("clients")
    .select("user_id")
    .eq("recordings_share_token", token)
    .maybeSingle();
  if (!client) return opTitle("Sitzungsaufnahmen", "Freigabe");
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, display_alias")
    .eq("user_id", client.user_id)
    .maybeSingle();
  const name = resolvePersonLabel(
    profile?.first_name,
    profile?.last_name,
    null,
    profile?.display_alias
  );
  return opTitle("Sitzungsaufnahmen", name || "Freigabe");
}

export default async function PublicRecordingsSharePage({ params }: Props) {
  const { token: raw } = await params;
  const token = decodeURIComponent(raw ?? "").trim();
  if (!token || token.length < 16) notFound();

  const supabase = getSupabaseAdminClient();
  const { data: client } = await supabase
    .from("clients")
    .select("user_id, access_revoked, deleted_at, recordings_share_token")
    .eq("recordings_share_token", token)
    .maybeSingle();

  if (!client || client.deleted_at || client.access_revoked) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, display_alias")
    .eq("user_id", client.user_id)
    .maybeSingle();

  const clientName = resolvePersonLabel(
    profile?.first_name,
    profile?.last_name,
    null,
    profile?.display_alias
  );

  const all = await loadTherapySessionRecordingMeta(supabase, client.user_id, {
    seed: false,
  });
  // Nur freigegebene Aufnahmen mit Video — kein Leak unreleased
  const sessions = all.filter(
    (s) =>
      Boolean(s.recording_bunny_video_id?.trim()) && s.released_to_client === true
  );

  const bunnyLibraryId = process.env.BUNNY_STREAM_LIBRARY_ID?.trim() ?? "";

  return (
    <PublicRecordingsPage
      clientName={clientName}
      sessions={sessions}
      bunnyLibraryId={bunnyLibraryId}
    />
  );
}
