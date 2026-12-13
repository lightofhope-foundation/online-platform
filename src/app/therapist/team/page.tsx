import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Therapeut", "Team");


export const dynamic = "force-dynamic";

export default function TherapistTeamPage() {
  return (
    <StaffTeamScreen
      area="therapist"
      backHref="/therapist"
      settingsHref="/therapist/settings"
    />
  );
}
