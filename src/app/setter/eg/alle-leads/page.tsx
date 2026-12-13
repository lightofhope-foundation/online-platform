import type { Metadata } from "next";
import { AllLeadsScreen } from "@/components/setter/AllLeadsScreen";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { opTitle } from "@/lib/opPageTitle";
import { userHasPortalRole } from "@/lib/userRoles";

export const metadata: Metadata = opTitle("Erstgesprächler", "Leadvault");

export const dynamic = "force-dynamic";

export default async function EgAlleLeadsPage() {
  const { roles } = await checkSetterAccess();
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
  return <AllLeadsScreen area="eg" backHref="/setter/eg" />;
}
