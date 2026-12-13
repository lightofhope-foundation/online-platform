import { StaffProfileSettingsForm } from "@/components/settings/StaffProfileSettingsForm";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Therapeut", "Einstellungen");


export const dynamic = "force-dynamic";

export default function TherapistSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="typo-page-title font-semibold">Einstellungen</h1>
        <p className="mt-1 text-sm text-white/60">
          Anzeigename, Team-Steckbrief, Profilbild, Zoom- und Calendly-Link.
        </p>
      </div>
      <StaffProfileSettingsForm portalRole="therapist" idPrefix="therapist" />
    </div>
  );
}
