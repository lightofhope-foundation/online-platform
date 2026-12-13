import { NewLeadButton } from "@/components/setter/NewLeadButton";
import { fetchLeadChannels } from "@/lib/leadChannels";
import { SOFT_RELEASE } from "@/lib/softRelease";
import {
  fetchEgPickOptions,
  fetchTherapistPickOptions,
} from "@/lib/staffLeadCreateOptions";

type Area = "admin" | "therapist" | "teamlead" | "eg" | "setter";

/** Plus unter der Leads-Überschrift — öffnet das Anlage-Formular als Popup. */
export async function NewLeadLauncher({
  area,
  defaultEgUserId = null,
  lockEg = false,
}: {
  area: Area;
  defaultEgUserId?: string | null;
  lockEg?: boolean;
}) {
  if (!SOFT_RELEASE.manualLeadCreate) return null;

  const [channels, egOptions, therapistOptions] = await Promise.all([
    fetchLeadChannels(),
    fetchEgPickOptions(),
    fetchTherapistPickOptions(),
  ]);

  return (
    <NewLeadButton
      area={area}
      channels={channels}
      egOptions={egOptions}
      therapistOptions={therapistOptions}
      defaultEgUserId={defaultEgUserId}
      lockEg={lockEg}
    />
  );
}
