import { Suspense } from "react";
import Link from "next/link";
import { AllLeadsList } from "@/components/setter/AllLeadsList";
import { NewLeadLauncher } from "@/components/setter/NewLeadLauncher";
import { ALL_LEADS_LIMIT, fetchAllLeads } from "@/lib/allLeads";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

type Area = "admin" | "therapist" | "teamlead" | "eg" | "setter";

function detailHref(area: Area, slug: string): string {
  if (area === "therapist") return `/therapist/clients/${slug}`;
  if (area === "eg") return `/setter/users/${slug}?view=eg`;
  return `/setter/users/${slug}`;
}

/** Gemeinsame Leadvault-Ansicht für Staff (ohne Therapeuten-Nav). */
export async function AllLeadsScreen({
  area,
  backHref,
  backLabel = "← Überblick",
}: {
  area: Area;
  backHref: string;
  backLabel?: string;
}) {
  const supabase = getSupabaseAdminClient();
  const items = await fetchAllLeads(supabase, (slug) => detailHref(area, slug));

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={backHref}
              className="text-sm text-[#63eca9] hover:underline"
            >
              {backLabel}
            </Link>
            <h1 className="mt-2 typo-page-title font-semibold">Leadvault</h1>
          </div>
          <Suspense fallback={<div className="h-12 w-40" />}>
            <NewLeadLauncher area={area} />
          </Suspense>
        </div>
        <p className="mt-3 max-w-3xl text-sm text-white/60">
          Alle offenen Leads. Filter nach Kanal und Erstgesprächler, Suche über
          Name, Kontakt, Setter und ID. Neuer Lead bleibt ein Lead, bis ein
          Therapeut zugewiesen wird.
        </p>
        {items.length >= ALL_LEADS_LIMIT ? (
          <p className="mt-2 text-xs text-white/40">
            Angezeigt werden die {ALL_LEADS_LIMIT} neuesten Leads.
          </p>
        ) : null}
      </div>
      <AllLeadsList items={items} />
    </div>
  );
}
