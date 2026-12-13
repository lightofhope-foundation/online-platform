import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";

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