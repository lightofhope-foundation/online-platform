import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { NotionLeadboardBoard } from "@/components/setter/NotionLeadboardBoard";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import { SOFT_RELEASE } from "@/lib/softRelease";
import {
  fetchLastPipelineSyncRun,
  fetchMirroredPipelineLeads,
} from "@/lib/notion/pipelineMirror";
import { fetchTherapistOptions } from "@/lib/adminTherapistData";
import { opTitle } from "@/lib/opPageTitle";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export const metadata: Metadata = opTitle("Setter", "Pipeline");

export const dynamic = "force-dynamic";

/** Notion Arbeits-Pipeline (Spiegel) — Kontakte, noch keine Klienten. */
export default async function SetterLeadboardPage() {
  if (!SOFT_RELEASE.notionLeadboard) {
    redirect("/setter/leads");
  }

  const { user, supabase } = await checkSetterAccess();
  const [{ leads, error, syncedAt, count }, syncRun, therapists] =
    await Promise.all([
      fetchMirroredPipelineLeads(),
      fetchLastPipelineSyncRun(),
      fetchTherapistOptions(getSupabaseAdminClient()),
    ]);

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, last_name, display_alias")
    .eq("user_id", user.id)
    .maybeSingle();

  const label = resolvePersonLabel(
    profile?.first_name,
    profile?.last_name,
    user.email,
    profile?.display_alias
  );

  const viewerAliases = [
    profile?.display_alias,
    profile?.first_name,
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" "),
    label,
    user.email?.split("@")[0],
  ].filter((v): v is string => Boolean(v && v.trim()));

  const fetchedAt =
    syncedAt ?? syncRun.finishedAt ?? new Date().toISOString();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="typo-section font-normal text-white">Pipeline</h1>
        <p className="mt-1 max-w-3xl text-sm text-white/60">
          Arbeits-Pipeline aus Notion{" "}
          <span className="text-white/80">
            Pipeline in der aktuell gearbeitet wird
          </span>
          {count ? ` — ${count} Kontakte` : ""}. Klick öffnet die Kontaktkarte
          (noch kein Klient, bis ein Therapeut zugewiesen ist).
        </p>
        <p className="mt-1 text-xs text-white/40">
          Letzter Sync:{" "}
          {syncRun.finishedAt
            ? new Date(syncRun.finishedAt).toLocaleString("de-DE", {
                timeZone: "Europe/Berlin",
              })
            : "noch keiner"}
          {syncRun.ok === false && syncRun.error
            ? ` · Fehler: ${syncRun.error}`
            : ""}
          {leads.length === 0
            ? " · Board füllt sich nach dem nächsten Sync (Cron / Hintergrund)."
            : ""}
        </p>
      </div>

      <NotionLeadboardBoard
        leads={leads}
        error={error}
        fetchedAt={fetchedAt}
        viewerAliases={viewerAliases}
        therapists={therapists}
        defaultGroupBy="status"
      />
    </div>
  );
}
