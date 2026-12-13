import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";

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