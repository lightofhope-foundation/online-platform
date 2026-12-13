import type { Metadata } from "next";
import { AdminCockpit } from "@/components/admin/AdminCockpit";
import {
  buildAdminDashboardLabel,
  loadAdminCockpit,
  parseCockpitRange,
  type CockpitData,
} from "@/lib/adminCockpit";
import { opTitle } from "@/lib/opPageTitle";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";

export const metadata: Metadata = opTitle("Admin", "Überblick");

export const dynamic = "force-dynamic";

function emptyCockpit(range: ReturnType<typeof parseCockpitRange>): CockpitData {
  return {
    range,
    rangeLabel: "Letzte 30 Tage",
    adminLabel: "Admin",
    kpis: [],
    series: [],
    mix: [],
    mixTotal: 0,
    recent: [],
    topTherapists: [],
  };
}

export default async function AdminHome({
  searchParams,
}: {
  searchParams: Promise<{ zeitraum?: string }>;
}) {
  const sp = await searchParams;
  const range = parseCockpitRange(sp.zeitraum);

  try {
    const supabase = getSupabaseAdminClient();
    const authUser = await getAuthUserFromCookie();
    let adminLabel = "Admin";
    if (authUser) {
      const { data: adminProfile } = await supabase
        .from("profiles")
        .select("first_name, last_name, display_alias")
        .eq("user_id", authUser.id)
        .maybeSingle();
      adminLabel = buildAdminDashboardLabel(
        adminProfile?.first_name ?? null,
        adminProfile?.last_name ?? null,
        authUser.email,
        adminProfile?.display_alias ?? null
      );
    }
    const data = await loadAdminCockpit(supabase, range, adminLabel);
    return <AdminCockpit data={data} />;
  } catch (error) {
    console.error("Admin-Cockpit:", error);
    return <AdminCockpit data={emptyCockpit(range)} />;
  }
}
