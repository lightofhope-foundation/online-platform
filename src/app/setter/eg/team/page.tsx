import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Erstgesprächler", "Team");


export const dynamic = "force-dynamic";

export default function EgTeamPage() {
  return (
    <StaffTeamScreen
      area="setter"
      backHref="/setter/eg"
      settingsHref="/setter/settings?view=eg"
    />
  );
}
