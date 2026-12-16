import { Suspense } from "react";
import Link from "next/link";
import { MeineEgLeadsList } from "@/components/setter/MeineEgLeadsList";
import { NewLeadLauncher } from "@/components/setter/NewLeadLauncher";
import { fetchMeineEgLeads } from "@/lib/egMeineLeads";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function TeamleadMeineLeadsPage() {
  const user = await getAuthUserFromCookie();
  if (!user) redirect("/login");

  const supabase = getSupabaseAdminClient();
  const items = await fetchMeineEgLeads(supabase, user.id);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href="/teamlead"
              className="text-sm text-[#63eca9] hover:underline"
            >
              ← Überblick
            </Link>
            <h1 className="mt-2 typo-page-title font-semibold">Meine Leads</h1>
          </div>
          <Suspense fallback={<div className="h-12 w-40" />}>
            <NewLeadLauncher
              area="teamlead"
              defaultEgUserId={user.id}
              lockEg
            />
          </Suspense>
        </div>
        <p className="mt-3 max-w-3xl text-sm text-white/60">
          Nur dir zugewiesene Leads. Ein neuer Lead von hier wird dir als
          Erstgesprächler automatisch zugewiesen.
        </p>
      </div>
      <MeineEgLeadsList items={items} />
    </div>
  );
}
