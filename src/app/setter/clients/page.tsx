import Link from "next/link";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { fetchStaffPipelineRows } from "@/lib/staffClientsData";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Setter", "Klienten");


export const dynamic = "force-dynamic";

export default async function SetterAllClientsPage() {
  const { supabase } = await checkSetterAccess();
  const rows = await fetchStaffPipelineRows(supabase, {
    pipelineStatuses: ["client"],
    area: "setter",
    archiveFilter: "all",
  });
  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/setter" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Klienten</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/55">
          Aktiv vs. Archiv (Therapie abgeschlossen) — gleiche Regel überall.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-white/55">
          Aktiv ({active.length})
        </h2>
        <StaffDirectoryList
          items={active}
          emptyHint="Keine aktiven Klienten."
          searchPlaceholder="Klient suchen (Name, E-Mail, ID, Therapeut) …"
          showTherapist
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-white/55">
          Archiviert ({archived.length})
        </h2>
        <StaffDirectoryList
          items={archived}
          emptyHint="Keine abgeschlossenen Klienten."
          searchPlaceholder="Archiv durchsuchen …"
          showTherapist
        />
      </section>
    </div>
  );
}