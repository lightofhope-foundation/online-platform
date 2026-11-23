import Link from "next/link";
import { TherapistTeamBoard } from "@/components/staff/TherapistTeamBoard";
import { TherapistViewTabs } from "@/components/admin/TherapistViewTabs";
import { checkAdminAccess } from "@/lib/checkAdminAccess";
import { loadAllTherapistsWithClients } from "@/lib/teamleadTherapists";

export const dynamic = "force-dynamic";

/** Admin: all therapists with their clients (active + archived). */
export default async function AdminTherapistsOverviewPage() {
  const { supabase } = await checkAdminAccess();
  const cards = await loadAllTherapistsWithClients(supabase);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin" className="text-sm text-[#63eca9] hover:underline">
          ← Zurück zum Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Therapeuten</h1>
        <p className="mt-1 text-sm text-white/60">
          Alle Therapeut:innen mit zugewiesenen Klienten — aktiv und archiviert.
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
