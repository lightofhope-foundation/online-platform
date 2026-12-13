import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Admin", "Team");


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
