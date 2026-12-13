import { StaffProfileSettingsForm } from "@/components/settings/StaffProfileSettingsForm";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Setter", "Einstellungen");


export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ view?: string }>;
};

export default async function SetterSettingsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const isEg = sp.view === "eg";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="typo-page-title font-semibold">Einstellungen</h1>
        <p className="mt-1 text-sm text-white/60">
          Profil, Team-Steckbrief, Profilbild
          {isEg ? "" : ", Zoom-Link und Calendly für Setter & Closer"}.
        </p>
      </div>
      <StaffProfileSettingsForm
        portalRole={isEg ? "erstgespraechler" : "setter_closer"}
        idPrefix={isEg ? "eg" : "setter"}
        showBookingLinks={!isEg}
      />
    </div>
  );
}
