import { AllLeadsScreen } from "@/components/setter/AllLeadsScreen";
import { checkSetterAccess } from "@/lib/checkSetterAccess";

export const dynamic = "force-dynamic";

export default async function SetterAlleLeadsPage() {
  await checkSetterAccess();
  return <AllLeadsScreen area="setter" backHref="/setter" />;
}