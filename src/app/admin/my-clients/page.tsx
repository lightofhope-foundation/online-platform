import type { Metadata } from "next";
import Link from "next/link";
import { StaffPeopleGroupedList } from "@/components/staff/StaffPeopleGroupedList";
import { opTitle } from "@/lib/opPageTitle";
import {
  fetchStaffPipelineRows,
  groupRowsByTherapist,
} from "@/lib/staffClientsData";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";

export const metadata: Metadata = opTitle("Admin", "Meine Klienten");

export const dynamic = "force-dynamic";

export default async function AdminMyClientsPage() {
  const user = await getAuthUserFromCookie();
  const supabase = getSupabaseAdminClient();
  const rows = user
    ? await fetchStaffPipelineRows(supabase, {
        pipelineStatuses: ["client"],
        area: "admin",
        onlyTherapistUserId: user.id,
        archiveFilter: "all",
      })
    : [];
  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Meine Klienten</h1>
        <p className="mt-1 text-sm text-white/55">
          Dir als Therapeut zugewiesen — Aktiv vs. Archiv (Therapie abgeschlossen).
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-white/55">
          Aktiv ({active.length})
        </h2>
        <StaffPeopleGroupedList
          groups={groupRowsByTherapist(active)}
          emptyHint="Dir sind derzeit keine aktiven Klienten zugewiesen."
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
