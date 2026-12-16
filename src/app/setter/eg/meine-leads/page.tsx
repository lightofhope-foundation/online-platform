import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { MeineEgLeadsList } from "@/components/setter/MeineEgLeadsList";
import { NewLeadLauncher } from "@/components/setter/NewLeadLauncher";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { fetchMeineEgLeads } from "@/lib/egMeineLeads";
import { opTitle } from "@/lib/opPageTitle";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { userHasPortalRole } from "@/lib/userRoles";

export const metadata: Metadata = opTitle("Erstgesprächler", "Meine Leads");

export const dynamic = "force-dynamic";

/** EG RP leads with channel filter. No Notion full sync — Supabase only (Regel 9). */
export default async function MeineEgLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string }>;
}) {
  const { user, roles } = await checkSetterAccess();
  const allowed =
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead");

  if (!allowed) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-white/60">
        Dieser Bereich ist für Erstgesprächler.
      </div>
    );
  }

  const params = await searchParams;
  const channelRaw = params.channel?.trim().toLowerCase();
  const initialChannel =
    channelRaw === "google" ||
    channelRaw === "meta" ||
    channelRaw === "bark" ||
    channelRaw === "all"
      ? channelRaw
      : "all";

  const supabase = getSupabaseAdminClient();
  const items = await fetchMeineEgLeads(supabase, user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/setter/eg"
            className="text-sm text-[#63eca9] hover:underline"
          >
            ← Überblick
          </Link>
          <p className="mt-3 text-xs uppercase tracking-[0.18em] text-[#63eca9]/80">
            Erstgesprächler
          </p>
          <h1 className="typo-section mt-1 font-normal text-white">Meine Leads</h1>
          <p className="mt-3 max-w-3xl text-sm text-white/60">
            Zugewiesene Leads: Notion RP bezahlt oder manuell angelegt. Filter:
            Google (grün), Meta (blau), Bark (weiß).
          </p>
        </div>
        <Suspense fallback={<div className="h-12 w-40" />}>
          <NewLeadLauncher area="eg" defaultEgUserId={user.id} lockEg />
        </Suspense>
      </div>

      <MeineEgLeadsList
        key={initialChannel}
        items={items}
        initialChannel={initialChannel}
      />
    </div>
  );
}
