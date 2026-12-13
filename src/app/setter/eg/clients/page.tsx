import Link from "next/link";
import { StaffPeopleGroupedList } from "@/components/staff/StaffPeopleGroupedList";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import {
  fetchStaffPipelineRows,
  groupRowsByTherapist,
} from "@/lib/staffClientsData";

export const dynamic = "force-dynamic";

/** EG-Kontext: gleiche Klienten-Liste, ohne Setter-Rollenwechsel */
export default async function ErstgespraechlerClientsPage() {
  const { supabase } = await checkSetterAccess();
  const [active, archived] = await Promise.all([
    fetchStaffPipelineRows(supabase, {
      pipelineStatuses: ["client"],
      area: "setter",
      archiveFilter: "active",
    }),
    fetchStaffPipelineRows(supabase, {
      pipelineStatuses: ["client"],
      area: "setter",
      archiveFilter: "archived",
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/setter/eg" className="text-sm text-[#63eca9] hover:underline">
          ← Zugewiesene Leads
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Klienten</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/55">
          Aktiv vs. Archiv — gleiche Regel wie Therapeut / Teamlead.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-white/55">
          Aktiv ({active.length})
        </h2>
        <StaffPeopleGroupedList
          groups={groupRowsByTherapist(active)}
          emptyHint="Keine aktiven Klienten."
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-white/55">
          Archiviert ({archived.length})
        </h2>
        <StaffPeopleGroupedList
          groups={groupRowsByTherapist(archived)}
          emptyHint="Keine abgeschlossenen Klienten."
        />
      </section>
    </div>
  );
}
