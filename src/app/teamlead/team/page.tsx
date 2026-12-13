import Link from "next/link";
import { TherapistTeamBoard } from "@/components/staff/TherapistTeamBoard";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { loadTeamleadTherapistSummaries } from "@/lib/teamleadTherapists";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Teamleitung", "Mein Team");


export const dynamic = "force-dynamic";

export default async function TeamleadMeinTeamPage() {
  const user = await getAuthUserFromCookie();
  if (!user) {
    return <p className="text-sm text-white/50">Nicht angemeldet.</p>;
  }

  const admin = getSupabaseAdminClient();
  const cards = await loadTeamleadTherapistSummaries(admin, user.id);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/teamlead" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Mein Team</h1>
        <p className="mt-1 text-sm text-white/55">
          Therapeut:innen mit Anzahl aktiver (nicht archivierter) Klienten —
          Karten oder Liste.
        </p>
      </div>
      <TherapistTeamBoard cards={cards} />
    </div>
  );
}
