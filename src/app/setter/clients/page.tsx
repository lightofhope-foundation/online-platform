import Link from "next/link";
import { StaffDirectoryList } from "@/components/staff/StaffDirectoryList";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { fetchStaffPipelineRows } from "@/lib/staffClientsData";

export const dynamic = "force-dynamic";

export default async function SetterAllClientsPage() {
  const { supabase } = await checkSetterAccess();
  const rows = await fetchStaffPipelineRows(supabase, {
    pipelineStatuses: ["client"],
    area: "setter",
  });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/setter" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Klienten</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/55">
          Flache Liste · Sofortsuche · 10 pro Seite.
        </p>
      </div>
      <StaffDirectoryList
        items={rows}
        emptyHint="Noch keine Klienten in der Pipeline."
        searchPlaceholder="Klient suchen (Name, E-Mail, ID, Therapeut) …"
        showTherapist
      />
    </div>
  );
}
