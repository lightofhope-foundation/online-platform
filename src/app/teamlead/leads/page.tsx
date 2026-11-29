import Link from "next/link";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { fetchStaffPipelineRows } from "@/lib/staffClientsData";
import { SOFT_RELEASE } from "@/lib/softRelease";

export const dynamic = "force-dynamic";

export default async function TeamleadLeadsPage() {
  const supabase = getSupabaseAdminClient();
  const rows = await fetchStaffPipelineRows(supabase, {
    pipelineStatuses: ["lead", "lost"],
    area: "teamlead",
  });
  const open = rows.filter((r) => r.pipeline_status !== "lost");
  const lost = rows.filter((r) => r.pipeline_status === "lost");

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/teamlead" className="text-sm text-[#63eca9] hover:underline">
            ← Überblick
          </Link>
          <h1 className="mt-2 typo-page-title font-semibold">Leads</h1>
          <p className="mt-1 text-sm text-white/55">
            Suche und Pagination (10 pro Seite) — ohne Therapeuten-Gruppierung.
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
        items={open}
        emptyHint="Keine offenen Leads."
        searchPlaceholder="Lead suchen (Name, E-Mail, ID) …"
        showPipelineStatus
      />

      {lost.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-white/70">Verloren</h2>
          <StaffDirectoryList
            items={lost}
            emptyHint=""
            searchPlaceholder="Verlorene Leads suchen …"
            showPipelineStatus
          />
        </section>
      ) : null}
    </div>
  );
}
