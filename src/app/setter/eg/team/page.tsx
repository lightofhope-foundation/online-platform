import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";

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