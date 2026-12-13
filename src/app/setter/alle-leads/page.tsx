import { AllLeadsScreen } from "@/components/setter/AllLeadsScreen";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Setter", "Leadvault");


export const dynamic = "force-dynamic";

export default async function SetterAlleLeadsPage() {
  await checkSetterAccess();
  return <AllLeadsScreen area="setter" backHref="/setter" />;
}
