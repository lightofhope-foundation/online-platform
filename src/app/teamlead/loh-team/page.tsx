import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";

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