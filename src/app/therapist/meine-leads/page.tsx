import { Suspense } from "react";
import Link from "next/link";
import { MeineEgLeadsList } from "@/components/setter/MeineEgLeadsList";
import { NewLeadLauncher } from "@/components/setter/NewLeadLauncher";
import { checkTherapistAccess } from "@/lib/authRoles";
import { fetchMeineEgLeads } from "@/lib/egMeineLeads";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { userHasPortalRole } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export default async function TherapistMeineLeadsPage() {
  const { user, roles } = await checkTherapistAccess();
  const autoEg =
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "setter_closer") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead");

  const supabase = getSupabaseAdminClient();
  const items = autoEg ? await fetchMeineEgLeads(supabase, user.id) : [];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/therapist" className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Meine Leads</h1>
        <Suspense fallback={<div className="mt-3 h-12" />}>
          <NewLeadLauncher
            area="therapist"
            defaultEgUserId={autoEg ? user.id : null}
            lockEg={autoEg}
          />
        </Suspense>
        <p className="mt-3 max-w-3xl text-sm text-white/60">
          {autoEg
            ? "Nur deine zugewiesenen Leads. Ein neuer Lead von hier wird dir als Erstgesprächler automatisch zugewiesen."
            : "Leads, die dir als Erstgesprächler zugewiesen sind. Als Therapeut ohne Erstgespräch-Rolle legst du neue Leads unter Alle Leads an."}
        </p>
      </div>
      <MeineEgLeadsList items={items} />
    </div>
  );
}
