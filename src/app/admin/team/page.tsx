import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";

export const dynamic = "force-dynamic";

export default function AdminTeamPage() {
  return (
    <StaffTeamScreen
      area="admin"
      backHref="/admin"
      settingsHref="/admin/einstellungen/profil"
    />
  );
}