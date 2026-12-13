"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { uploadBunnyStorageFileDirect } from "@/lib/bunnyStorageUploadClient";
import { cropImageFileToPortrait } from "@/lib/cropImageToAspect";

type TeamSteckbriefFieldsProps = {
  idPrefix: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  teamTagline: string;
  teamProfilePhotoUrl: string;
  email?: string | null;
  onFirstNameChange: (v: string) => void;
  onLastNameChange: (v: string) => void;
  onDateOfBirthChange: (v: string) => void;
  onTeamTaglineChange: (v: string) => void;
  onTeamProfilePhotoUrlChange: (v: string) => void;
  therapySlotCapacity: string;
  therapySlotNotes: string;
  onTherapySlotCapacityChange: (v: string) => void;
  onTherapySlotNotesChange: (v: string) => void;
};

export function TeamSteckbriefFields({
  idPrefix,
  firstName,
  lastName,
  dateOfBirth,
  teamTagline,
  teamProfilePhotoUrl,
  email,
  onFirstNameChange,
  onLastNameChange,
  onDateOfBirthChange,
  onTeamTaglineChange,
  onTeamProfilePhotoUrlChange,
  therapySlotCapacity,
  therapySlotNotes,
  onTherapySlotCapacityChange,
  onTherapySlotNotesChange,
}: TeamSteckbriefFieldsProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handlePhoto = async (file: File) => {
    setUploadError(null);
    setUploadPct(0);
    try {
      const cropped = await cropImageFileToPortrait(file);
      const prepRes = await fetch("/api/staff/team-profile-photo/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: cropped.name,
          firstName,
          lastName,
        }),
      });
      const prepJson = (await prepRes.json()) as {
        error?: string;
        putUrl?: string;
        accessKey?: string;
        publicUrl?: string;
      };
      if (!prepRes.ok || !prepJson.putUrl || !prepJson.accessKey || !prepJson.publicUrl) {
        throw new Error(prepJson.error ?? "Upload-Vorbereitung fehlgeschlagen");
      }
      await uploadBunnyStorageFileDirect(
        prepJson.putUrl,
        prepJson.accessKey,
        cropped,
        setUploadPct
      );
      onTeamProfilePhotoUrlChange(`${prepJson.publicUrl}?v=${Date.now()}`);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Upload fehlgeschlagen");
    } finally {
      setUploadPct(null);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-violet-500/20 bg-violet-500/[0.04] p-5">
      <div>
        <h3 className="text-sm font-medium text-white/80">Team-Steckbrief</h3>
        <p className="mt-1 text-xs text-white/45">
          Erscheint auf der Team-Seite. Profilbild liegt unter{" "}
          <span className="font-mono text-white/55">Online-Plattform/team/</span>
          (Ordner wird beim ersten Upload angelegt). Fotos werden automatisch auf
          Hochformat <strong className="font-medium text-white/70">3:4</strong>{" "}
          zugeschnitten (wie die Team-Karten).
        </p>
      </div>

      {email ? (
        <div>
          <label className="mb-1.5 block text-xs text-white/50">E-Mail</label>
          <input
            type="email"
            value={email}
            readOnly
            disabled
            className="w-full cursor-not-allowed rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/50"
          />
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-first`} className="mb-1.5 block text-xs text-white/50">
            Vorname
          </label>
          <input
            id={`${idPrefix}-first`}
            value={firstName}
            onChange={(e) => onFirstNameChange(e.target.value)}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-[#63eca9]/50"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-last`} className="mb-1.5 block text-xs text-white/50">
            Nachname
          </label>
          <input
            id={`${idPrefix}-last`}
            value={lastName}
            onChange={(e) => onLastNameChange(e.target.value)}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-[#63eca9]/50"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-dob`} className="mb-1.5 block text-xs text-white/50">
          Geburtsdatum
        </label>
        <input
          id={`${idPrefix}-dob`}
          type="date"
          value={dateOfBirth}
          onChange={(e) => onDateOfBirthChange(e.target.value)}
          className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-[#63eca9]/50"
        />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-tagline`} className="mb-1.5 block text-xs text-white/50">
          Unterzeile auf Team-Karte
        </label>
        <input
          id={`${idPrefix}-tagline`}
          value={teamTagline}
          onChange={(e) => onTeamTaglineChange(e.target.value)}
          placeholder="z. B. Light of Hope Therapeut"
          className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-[#63eca9]/50"
        />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-slots`} className="mb-1.5 block text-xs text-white/50">
          Therapieplätze (Kapazität)
        </label>
        <input
          id={`${idPrefix}-slots`}
          type="number"
          min={0}
          max={200}
          inputMode="numeric"
          value={therapySlotCapacity}
          onChange={(e) => onTherapySlotCapacityChange(e.target.value)}
          placeholder="z. B. 12"
          className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-[#63eca9]/50"
        />
        <p className="mt-1 text-xs text-white/40">
          Wird als 10/12 angezeigt. Bei voller Auslastung rot: 12/12 (voll).
        </p>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-slot-notes`} className="mb-1.5 block text-xs text-white/50">
          Hinweis zu den Plätzen
        </label>
        <textarea
          id={`${idPrefix}-slot-notes`}
          rows={3}
          value={therapySlotNotes}
          onChange={(e) => onTherapySlotNotesChange(e.target.value)}
          placeholder="z. B. Bitte gerne auch vormittags oder nachmittags flexibel"
          className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white outline-none focus:border-[#63eca9]/50"
        />
      </div>

      <div>
        <span className="mb-2 block text-xs text-white/50">Profilbild (3:4 Hochformat)</span>
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative aspect-[3/4] h-28 overflow-hidden rounded-xl border border-white/15 bg-black/50">
            {teamProfilePhotoUrl ? (
              <Image
                src={teamProfilePhotoUrl}
                alt=""
                fill
                className="object-cover object-top"
                unoptimized
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-white/35">
                Kein Bild
              </div>
            )}
          </div>
          <div className="space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handlePhoto(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-full border border-white/20 bg-white/5 px-4 py-2 text-sm text-white/80 hover:bg-white/10"
            >
              Bild hochladen
            </button>
            {uploadPct != null ? (
              <p className="text-xs text-white/50">Upload… {Math.round(uploadPct)} %</p>
            ) : null}
            {uploadError ? (
              <p className="text-xs text-red-300">{uploadError}</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}