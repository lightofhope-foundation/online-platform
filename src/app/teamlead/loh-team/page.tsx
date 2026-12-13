import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Teamleitung", "Team");


export const dynamic = "force-dynamic";

export default function TeamleadLohTeamPage() {
  return (
    <StaffTeamScreen
      area="teamlead"
      backHref="/teamlead"
      settingsHref="/teamlead/settings"
    />
  );
}
