import Link from "next/link";
import { StaffPeopleGroupedList } from "@/components/staff/StaffPeopleGroupedList";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import {
  fetchStaffPipelineRows,
  groupRowsByTherapist,
} from "@/lib/staffClientsData";

export const dynamic = "force-dynamic";

export default async function AdminMyClientsPage() {
  const user = await getAuthUserFromCookie();
  const supabase = getSupabaseAdminClient();
  const [active, archived] = user
    ? await Promise.all([
        fetchStaffPipelineRows(supabase, {
          pipelineStatuses: ["client"],
          area: "admin",
          onlyTherapistUserId: user.id,
          archiveFilter: "active",
        }),
        fetchStaffPipelineRows(supabase, {
          pipelineStatuses: ["client"],
          area: "admin",
          onlyTherapistUserId: user.id,
          archiveFilter: "archived",
        }),
      ])
    : [[], []];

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
