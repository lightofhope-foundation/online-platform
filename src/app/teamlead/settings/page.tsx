import { StaffProfileSettingsForm } from "@/components/settings/StaffProfileSettingsForm";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Teamleitung", "Einstellungen");


export const dynamic = "force-dynamic";

export default function TeamleadSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="typo-page-title font-semibold">Einstellungen</h1>
        <p className="mt-1 text-sm text-white/60">
          Profil, Team-Steckbrief, Zoom- und Calendly-Link.
        </p>
      </div>
      <StaffProfileSettingsForm portalRole="teamlead" idPrefix="teamlead" />
    </div>
  );
}
