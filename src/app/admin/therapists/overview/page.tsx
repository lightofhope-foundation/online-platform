import Link from "next/link";
import { TherapistTeamBoard } from "@/components/staff/TherapistTeamBoard";
import { TherapistViewTabs } from "@/components/admin/TherapistViewTabs";
import { checkAdminAccess } from "@/lib/checkAdminAccess";
import { loadAllTherapistSummaries } from "@/lib/teamleadTherapists";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Admin", "Therapeuten");


export const dynamic = "force-dynamic";

/** Admin: all therapists with active client counts. */
export default async function AdminTherapistsOverviewPage() {
  const { supabase } = await checkAdminAccess();
  const cards = await loadAllTherapistSummaries(supabase);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin" className="text-sm text-[#63eca9] hover:underline">
          ← Zurück zum Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Therapeuten</h1>
        <p className="mt-1 text-sm text-white/60">
          Alle Therapeut:innen mit Anzahl aktiver (nicht archivierter) Klienten.
        </p>
      </div>

      <TherapistViewTabs active="overview" />

      <TherapistTeamBoard
        cards={cards}
        emptyHint="Keine Therapeuten gefunden."
      />
    </div>
  );
}
