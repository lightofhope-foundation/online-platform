import Link from "next/link";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { maybeSyncNotionOnLeadsOpen } from "@/lib/notion/maybeSyncOnLeadsOpen";
import { fetchStaffPipelineRows } from "@/lib/staffClientsData";
import { SOFT_RELEASE } from "@/lib/softRelease";

export const dynamic = "force-dynamic";

export default async function SetterLeadsPage() {
  const { supabase } = await checkSetterAccess();
  // Softlaunch SR-13c: RP→Lead im Hintergrund — Seite sofort rendern
  maybeSyncNotionOnLeadsOpen();
  const [openLeads, lostLeads] = await Promise.all([
    fetchStaffPipelineRows(supabase, {
      pipelineStatuses: ["lead"],
      area: "setter",
    }),
    fetchStaffPipelineRows(supabase, {
      pipelineStatuses: ["lost"],
      area: "setter",
    }),
  ]);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/setter" className="text-sm text-[#63eca9] hover:underline">
            ← Überblick
          </Link>
          <h1 className="mt-2 typo-page-title font-semibold">Leads</h1>
          <p className="mt-1 max-w-2xl text-sm text-white/55">
            Suche und Pagination (10 pro Seite) — Soft-Release-Pipeline in LOH.
          </p>
        </div>
        {SOFT_RELEASE.manualLeadCreate ? (
          <Link
            href="/setter/leads/new"
            className="rounded-full bg-[#63eca9] px-5 py-2 text-sm font-medium text-black"
          >
            + Neuer Lead
          </Link>
        ) : null}
      </div>

      <StaffDirectoryList
        items={openLeads}
        emptyHint="Keine offenen Leads."
        searchPlaceholder="Lead suchen (Name, E-Mail, ID) …"
        showPipelineStatus
      />

      {lostLeads.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-white/70">Verloren</h2>
          <StaffDirectoryList
            items={lostLeads}
            emptyHint=""
            searchPlaceholder="Verlorene Leads suchen …"
            showPipelineStatus
          />
        </section>
      ) : null}
    </div>
  );
}
