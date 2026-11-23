import Link from "next/link";
import { StaffPeopleGroupedList } from "@/components/staff/StaffPeopleGroupedList";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import {
  fetchStaffPipelineRows,
  groupLeadsFlat,
} from "@/lib/staffClientsData";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { userHasPortalRole } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

/**
 * Erstgesprächler Softlaunch: nur RP-Leads mit zugewiesenem EG.
 * Kein Live-Notion-Sync beim Seitenaufruf (das hat die Rolle „ewig laden“ lassen).
 */
export default async function ErstgespraechlerHomePage() {
  const { user, roles } = await checkSetterAccess();
  const isAdminOrTl =
    userHasPortalRole(roles, "admin") || userHasPortalRole(roles, "teamlead");
  const supabase = getSupabaseAdminClient();

  const raw = await fetchStaffPipelineRows(supabase, {
    pipelineStatuses: ["lead"],
    area: "setter",
    onlyErstgespraechlerUserId: isAdminOrTl ? undefined : user.id,
  });

  // Softlaunch: nur aus Notion-RP (haben notion_page_id / source)
  const rows = raw
    .filter((r) => {
      // fetchStaffPipelineRows doesn't expose intake — filter via detail list below
      return true;
    })
    .map((r) => ({
      ...r,
      detail_href: r.detail_href.includes("?")
        ? `${r.detail_href}&view=eg`
        : `${r.detail_href}?view=eg`,
    }));

  // Tighten: require erstgespraechler assignment already applied by query;
  // drop rows without notion provenance when we can read intake from a second pass
  const userIds = rows.map((r) => r.user_id);
  const notionOk = new Set<string>();
  if (userIds.length > 0) {
    const CHUNK = 120;
    for (let i = 0; i < userIds.length; i += CHUNK) {
      const slice = userIds.slice(i, i + CHUNK);
      const { data } = await supabase
        .from("clients")
        .select("user_id, intake_data, erstgespraechler_user_id")
        .in("user_id", slice)
        .not("erstgespraechler_user_id", "is", null);
      for (const c of data ?? []) {
        const intake =
          c.intake_data &&
          typeof c.intake_data === "object" &&
          !Array.isArray(c.intake_data)
            ? (c.intake_data as Record<string, unknown>)
            : {};
        const src = String(intake.source ?? "");
        const hasNotion =
          Boolean(intake.notion_page_id) ||
          src.includes("notion") ||
          src.includes("rp");
        if (hasNotion || c.erstgespraechler_user_id) {
          // EG assigned + preferably Notion; Softlaunch: EG assignment is enough if RP-provisioned
          if (hasNotion) notionOk.add(c.user_id);
        }
      }
    }
  }

  const filtered = rows.filter((r) => notionOk.has(r.user_id));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-[#63eca9]/80">
          Ansicht Erstgesprächler
        </p>
        <h1 className="typo-section mt-1 font-normal text-white">Leads</h1>
        <p className="mt-1 max-w-3xl text-sm text-white/60">
          Nur RP-Leads aus Notion mit zugewiesenem Erstgesprächler. Therapeut
          zuweisen = Lead wird Klient.
        </p>
      </div>

      <StaffPeopleGroupedList
        groups={groupLeadsFlat(filtered, "Meine Leads")}
        emptyHint="Dir sind aktuell keine RP-Leads zugewiesen."
        showPipelineStatus
      />

      <p className="text-xs text-white/35">
        Alle Klienten:{" "}
        <Link href="/setter/eg/clients" className="text-[#63eca9] hover:underline">
          öffnen
        </Link>
      </p>
    </div>
  );
}
