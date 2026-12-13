import { AllLeadsScreen } from "@/components/setter/AllLeadsScreen";
import { checkTherapistAccess } from "@/lib/authRoles";

export const dynamic = "force-dynamic";

export default async function TherapistAlleLeadsPage() {
  await checkTherapistAccess();
  return <AllLeadsScreen area="therapist" backHref="/therapist" />;
}
