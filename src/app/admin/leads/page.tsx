import Link from "next/link";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { fetchStaffPipelineRows } from "@/lib/staffClientsData";
import { SOFT_RELEASE } from "@/lib/softRelease";

export const dynamic = "force-dynamic";

export default async function AdminLeadsPage() {
  const supabase = getSupabaseAdminClient();
  const [openLeads, lostLeads] = await Promise.all([
    fetchStaffPipelineRows(supabase, {
      pipelineStatuses: ["lead"],
      area: "admin",
    }),
    fetchStaffPipelineRows(supabase, {
      pipelineStatuses: ["lost"],
      area: "admin",
    }),
  ]);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm text-[#63eca9] hover:underline">
            ← Überblick
          </Link>
          <h1 className="mt-2 typo-page-title font-semibold">Leads</h1>
          <p className="mt-1 text-sm text-white/55">
            Suche und Pagination (10 pro Seite).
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
