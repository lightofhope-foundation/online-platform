import Link from "next/link";
import { TherapistTeamBoard } from "@/components/staff/TherapistTeamBoard";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { loadTeamleadTherapistCards } from "@/lib/teamleadTherapists";

export const dynamic = "force-dynamic";

export default async function TeamleadMeinTeamPage() {
  const user = await getAuthUserFromCookie();
  if (!user) {
    return (
      <p className="text-sm text-white/50">Nicht angemeldet.</p>
    );
  }

  const admin = getSupabaseAdminClient();
  const cards = await loadTeamleadTherapistCards(admin, user.id);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/teamlead" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Mein Team</h1>
        <p className="mt-1 text-sm text-white/55">
          Nur die dir zugeordneten Therapeut:innen mit ihren Klienten (aktiv +
          archiviert).
        </p>
      </div>
      <TherapistTeamBoard cards={cards} />
    </div>
  );
}
