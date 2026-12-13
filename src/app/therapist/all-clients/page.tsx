import type { Metadata } from "next";
import Link from "next/link";
import { StaffPeopleGroupedList } from "@/components/staff/StaffPeopleGroupedList";
import { checkTherapistAccess } from "@/lib/authRoles";
import { opTitle } from "@/lib/opPageTitle";
import {
  fetchStaffPipelineRows,
  groupRowsByTherapist,
} from "@/lib/staffClientsData";

export const metadata: Metadata = opTitle("Therapeut", "Klienten");

export const dynamic = "force-dynamic";

export default async function TherapistAllClientsPage() {
  const { supabase } = await checkTherapistAccess();
  const rows = await fetchStaffPipelineRows(supabase, {
    pipelineStatuses: ["client"],
    area: "therapist",
    archiveFilter: "all",
  });
  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/therapist" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Klienten</h1>
        <p className="mt-1 text-sm text-white/55">
          Plattformweit, gruppiert nach Therapeut. Abgeschlossen = Archiv — wie
          unter „Meine Klienten“.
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
