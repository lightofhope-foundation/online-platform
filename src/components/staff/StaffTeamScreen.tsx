import Link from "next/link";
import { StaffTeamDirectory } from "@/components/staff/StaffTeamDirectory";
import { checkInternalStaffAccess } from "@/lib/authRoles";
import { loadStaffTeamDirectory } from "@/lib/teamDirectory";
import {
  loadTherapySlotColumns,
  type TherapySlotArea,
} from "@/lib/therapySlots";

type Props = {
  backHref: string;
  settingsHref?: string;
  area: TherapySlotArea;
};

export async function StaffTeamScreen({
  backHref,
  settingsHref,
  area,
}: Props) {
  const { supabase } = await checkInternalStaffAccess();
  const members = await loadStaffTeamDirectory(supabase);
  const slotColumns = await loadTherapySlotColumns(supabase, members, area);

  return (
    <div className="space-y-6">
      <div>
        <Link href={backHref} className="text-sm text-[#63eca9] hover:underline">
          ← Überblick
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Team</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/55">
          Light-of-Hope Team im Überblick. Profilbild und Steckbrief-Daten können
          Sie in den Einstellungen pflegen.
          {settingsHref ? (
            <>
              {" "}
              <Link href={settingsHref} className="text-[#63eca9] hover:underline">
                Zu den Einstellungen →
              </Link>
            </>
          ) : null}
        </p>
      </div>
      <StaffTeamDirectory
        members={members}
        slotColumns={slotColumns}
        showTherapySlots={area === "teamlead"}
      />
    </div>
  );
}