"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { StaffTeamMember } from "@/lib/teamDirectory";
import { formatDisplayName } from "@/lib/formatDisplayName";

const FADE_MS = 220;

type Props = {
  member: StaffTeamMember;
  onClose: () => void;
};

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  const shown = value?.trim() || "—";
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3 border-b border-white/8 py-2.5 last:border-0 sm:grid-cols-[9rem_1fr]">
      <dt className="text-xs uppercase tracking-wide text-white/40">{label}</dt>
      <dd className="text-sm text-white/90">{shown}</dd>
    </div>
  );
}

export function StaffTeamSteckbriefModal({ member, onClose }: Props) {
  const [visible, setVisible] = useState(false);

  const displayName =
    member.displayAlias?.trim() ||
    formatDisplayName(member.firstName, member.lastName, member.email);
  const dob = member.dateOfBirth
    ? new Date(member.dateOfBirth).toLocaleDateString("de-DE")
    : null;
  const slots =
    member.therapySlotCapacity != null
      ? `${member.therapySlotCapacity} Plätze`
      : null;

  const requestClose = () => {
    setVisible(false);
    window.setTimeout(onClose, FADE_MS);
  };

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm transition-opacity duration-200 ease-out ${
        visible ? "bg-black/70 opacity-100" : "bg-black/70 opacity-0"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="steckbrief-title"
      onClick={requestClose}
    >
      <div
        className={`relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[22px] border border-white/10 bg-[#0b1220] shadow-2xl transition-all duration-200 ease-out ${
          visible
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-2 scale-[0.98] opacity-0"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={requestClose}
          className="absolute right-3 top-3 z-10 rounded-full border border-white/15 bg-black/50 px-3 py-1 text-sm text-white/70 hover:bg-white/10"
        >
          Schließen
        </button>

        <div className="grid gap-0 sm:grid-cols-[220px_1fr]">
          <div className="relative aspect-[3/4] w-full bg-black/40 sm:min-h-full">
            {member.teamProfilePhotoUrl ? (
              <Image
                src={member.teamProfilePhotoUrl}
                alt=""
                fill
                className="object-cover object-center"
                sizes="220px"
                unoptimized
              />
            ) : (
              <div className="flex h-full min-h-[260px] items-center justify-center text-5xl text-white/15">
                {(displayName[0] ?? "?").toUpperCase()}
              </div>
            )}
          </div>
          <div className="space-y-4 p-6">
            <div>
              <h2 id="steckbrief-title" className="text-2xl font-semibold text-white">
                {displayName}
              </h2>
              <p className="mt-1 text-sm text-white/55">
                {member.roleLabels.join(" · ")}
              </p>
            </div>
            <dl>
              <Row label="Vorname" value={member.firstName} />
              <Row label="Nachname" value={member.lastName} />
              <Row label="Alter" value={member.age != null ? String(member.age) : null} />
              <Row label="Geburtsdatum" value={dob} />
              <Row label="E-Mail" value={member.email} />
              <Row label="Telefon" value={member.phoneNumber} />
              <Row label="Rolle" value={member.roleLabels.join(", ")} />
              <Row label="Unterzeile" value={member.teamTagline} />
              <Row label="Therapieplätze" value={slots} />
              <Row label="Hinweis Plätze" value={member.therapySlotNotes} />
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}