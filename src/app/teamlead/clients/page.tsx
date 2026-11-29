import Link from "next/link";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { fetchStaffPipelineRows } from "@/lib/staffClientsData";

export const dynamic = "force-dynamic";

export default async function TeamleadClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ therapeut?: string }>;
}) {
  const sp = await searchParams;
  const initialQuery = sp.therapeut?.trim() ?? "";

  const supabase = getSupabaseAdminClient();
  const rows = await fetchStaffPipelineRows(supabase, {
    pipelineStatuses: ["client"],
    area: "teamlead",
  });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/teamlead" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Klienten</h1>
        <p className="mt-1 text-sm text-white/55">
          Flache Liste (nicht nach Therapeut gruppiert) · Sofortsuche · 10 pro Seite.
        </p>
      </div>
      <StaffDirectoryList
        items={rows}
        emptyHint="Noch keine Klienten."
        searchPlaceholder="Klient suchen (Name, E-Mail, ID, Therapeut) …"
        showTherapist
        initialQuery={initialQuery}
      />
    </div>
  );
}
