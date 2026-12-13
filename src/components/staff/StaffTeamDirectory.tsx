"use client";

import { useEffect, useState } from "react";
import { ViewModeSwitcher } from "@/components/ui/ViewModeSwitcher";
import type { StaffTeamMember } from "@/lib/teamDirectory";
import { formatDisplayName } from "@/lib/formatDisplayName";
import { StaffTeamCard } from "@/components/staff/StaffTeamCard";
import { StaffTeamSteckbriefModal } from "@/components/staff/StaffTeamSteckbriefModal";
import { TherapySlotsBoard } from "@/components/staff/TherapySlotsBoard";
import type { TherapySlotColumn } from "@/lib/therapySlots";

const VIEW_STORAGE_KEY = "loh-staff-team-view";
type TeamViewMode = "cards" | "list" | "slots";

type Props = {
  members: StaffTeamMember[];
  slotColumns: TherapySlotColumn[];
  /** Nur Teamlead: Switcher „Therapieplätze“ */
  showTherapySlots?: boolean;
};

export function StaffTeamDirectory({
  members,
  slotColumns,
  showTherapySlots = false,
}: Props) {
  const [view, setView] = useState<TeamViewMode>("cards");
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (stored === "cards" || stored === "list") {
        setView(stored);
      } else if (stored === "slots" && showTherapySlots) {
        setView("slots");
      } else if (stored === "slots" && !showTherapySlots) {
        setView("cards");
      }
    } catch {
      /* ignore */
    }
  }, [showTherapySlots]);

  const changeView = (next: TeamViewMode) => {
    if (next === "slots" && !showTherapySlots) return;
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const openMember = members.find((m) => m.userId === openId) ?? null;

  if (members.length === 0) {
    return (
      <p className="text-sm text-white/50">Noch keine Team-Mitglieder sichtbar.</p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <ViewModeSwitcher
          value={view === "slots" && !showTherapySlots ? "cards" : view}
          onChange={changeView}
          options={[
            { id: "cards", label: "Kacheln" },
            { id: "list", label: "Liste" },
            ...(showTherapySlots
              ? [{ id: "slots" as const, label: "Therapieplätze" }]
              : []),
          ]}
        />
      </div>

      {view === "slots" && showTherapySlots ? (
        <TherapySlotsBoard columns={slotColumns} />
      ) : view === "list" ? (
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase tracking-wide text-white/45">
                <th className="px-4 py-3 font-medium">Nachname</th>
                <th className="px-4 py-3 font-medium">Vorname</th>
                <th className="px-4 py-3 font-medium">Alter</th>
                <th className="px-4 py-3 font-medium">E-Mail</th>
                <th className="px-4 py-3 font-medium">Rolle</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr
                  key={m.userId}
                  className="cursor-pointer border-b border-white/5 last:border-0 hover:bg-white/[0.03]"
                  onClick={() => setOpenId(m.userId)}
                >
                  <td className="px-4 py-3 text-white/85">
                    {m.lastName?.trim() || "—"}
                  </td>
                  <td className="px-4 py-3 text-white/75">
                    {m.firstName?.trim() || "—"}
                  </td>
                  <td className="px-4 py-3 text-white/55">
                    {m.age != null ? String(m.age) : "—"}
                  </td>
                  <td className="px-4 py-3 text-white/55">{m.email ?? "—"}</td>
                  <td className="px-4 py-3 text-white/55">
                    {m.roleLabels.join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {members.map((m) => {
            const displayName =
              m.displayAlias?.trim() ||
              formatDisplayName(m.firstName, m.lastName, m.email);
            const roleLine = m.roleLabels[0] ?? "";
            return (
              <StaffTeamCard
                key={m.userId}
                displayName={displayName}
                roleLine={roleLine}
                tagline={m.teamTagline}
                photoUrl={m.teamProfilePhotoUrl}
                onOpen={() => setOpenId(m.userId)}
              />
            );
          })}
        </div>
      )}

      {openMember ? (
        <StaffTeamSteckbriefModal
          member={openMember}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}