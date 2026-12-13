import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Setter", "Team");


export const dynamic = "force-dynamic";

export default function SetterTeamPage() {
  return (
    <StaffTeamScreen
      area="setter"
      backHref="/setter"
      settingsHref="/setter/settings"
    />
  );
}
