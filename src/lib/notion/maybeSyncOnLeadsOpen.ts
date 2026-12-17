import { after } from "next/server";
import {
  provisionLeadsFromNotionRp,
  syncNotionPipeline,
} from "@/lib/notion/pipelineSync";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

const MIN_INTERVAL_MS = 4 * 60 * 1000;

/**
 * Softlaunch: EG öffnet „Leads“ → Notion/RP im Hintergrund nachziehen.
 * Darf die Seiten-TTFB **nicht** blockieren (voller Sync = Minuten).
 */
export function maybeSyncNotionOnLeadsOpen(): void {
  after(async () => {
    try {
      const admin = getSupabaseAdminClient();
      const { data: last } = await admin
        .from("notion_sync_runs")
        .select("finished_at, ok")
        .eq("ok", true)
        .order("finished_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      let stale = true;
      if (last?.finished_at) {
        const age = Date.now() - new Date(last.finished_at).getTime();
        if (age >= 0 && age < MIN_INTERVAL_MS) stale = false;
      }

      if (stale) {
        await syncNotionPipeline({
          source: "eg_leads_open",
          provisionClients: true,
          provisionMode: "rp_leads",
        });
        return;
      }

      // Auch bei frischem Sync: neue RP-Leads inkl. Notion-Body-Abschnitte
      await provisionLeadsFromNotionRp({ fetchPageExtras: true });
    } catch {
      /* background only */
    }
  });
}
