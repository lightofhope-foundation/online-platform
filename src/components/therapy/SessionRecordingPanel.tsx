"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  therapistLinkSessionRecording,
  therapistSaveSessionRecording,
} from "@/app/actions/therapySessions";
import { VideoThumbnailPreview } from "@/components/dashboard/VideoThumbnailPreview";
import { PlayIcon } from "@/components/icons/Icons";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { BunnyVideoModal } from "@/components/video/BunnyVideoModal";
import { uploadBunnyStorageFileDirect } from "@/lib/bunnyStorageUploadClient";
import { isStorageRecordingRef } from "@/lib/sessionRecordingStorage";

function defaultRecordingTitle(sessionLabel: string): string {
  const base = sessionLabel.trim() || "Sitzung";
  if (/aufnahme$/i.test(base)) return base;
  return `${base} — Aufnahme`;
}

type SessionRecordingPanelProps = {
  clientId: string;
  sessionId: string;
  sessionNumber: number;
  sessionLabel: string;
  recordingTitle: string | null;
  bunnyVideoId: string | null;
  bunnyLibraryId: string;
  /** Link zur klienten-individuellen Übersicht */
  recordingsOverviewHref: string;
  onUpdated: () => void;
};

export function SessionRecordingPanel({
  clientId,
  sessionId,
  sessionNumber,
  sessionLabel,
  recordingTitle,
  bunnyVideoId,
  bunnyLibraryId,
  recordingsOverviewHref,
  onUpdated,
}: SessionRecordingPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [title, setTitle] = useState(() =>
    recordingTitle?.trim() || defaultRecordingTitle(sessionLabel)
  );
  const [linkInput, setLinkInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [showPlayer, setShowPlayer] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Beim Sitzungswechsel Titel an den aktuellen Sitzungsnamen anpassen
  useEffect(() => {
    setTitle(recordingTitle?.trim() || defaultRecordingTitle(sessionLabel));
    setError(null);
    setLinkInput("");
    setShowPlayer(false);
  }, [sessionId, sessionLabel, recordingTitle]);

  const hasRecording = Boolean(bunnyVideoId?.trim());
  const displayTitle =
    recordingTitle?.trim() || defaultRecordingTitle(sessionLabel);

  const handleUpload = async (file: File) => {
    const uploadTitle = title.trim() || defaultRecordingTitle(sessionLabel);
    setBusy(true);
    setError(null);
    setUploadPct(0);
    try {
      if (hasRecording) {
        const arch = await fetch("/api/therapist/session-recording/archive", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientId, sessionId }),
        });
        const archJson = (await arch.json()) as { error?: string };
        if (!arch.ok) {
          throw new Error(archJson.error || "Alte Aufnahme konnte nicht archiviert werden");
        }
      }

      const prepRes = await fetch("/api/therapist/session-recording/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          sessionId,
          title: uploadTitle,
          fileName: file.name,
        }),
      });
      const prepJson = (await prepRes.json()) as {
        error?: string;
        putUrl?: string;
        accessKey?: string;
        publicUrl?: string;
      };
      if (!prepRes.ok || !prepJson.putUrl || !prepJson.accessKey || !prepJson.publicUrl) {
        throw new Error(prepJson.error || `Prepare fehlgeschlagen (${prepRes.status})`);
      }

      await uploadBunnyStorageFileDirect(
        prepJson.putUrl,
        prepJson.accessKey,
        file,
        (p) => setUploadPct(p)
      );

      await therapistSaveSessionRecording(
        clientId,
        sessionId,
        prepJson.publicUrl,
        uploadTitle
      );
      setUploadPct(null);
      onUpdated();
    } catch (e) {
      setUploadPct(null);
      const msg = e instanceof Error ? e.message : "Upload fehlgeschlagen";
      setError(
        msg.includes("Server Components render") || msg.includes("digest")
          ? "Upload fehlgeschlagen (Serverfehler). Bitte Bunny-Storage-Env in Vercel prüfen oder erneut versuchen."
          : msg
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLink = async () => {
    const uploadTitle = title.trim() || defaultRecordingTitle(sessionLabel);
    setBusy(true);
    setError(null);
    try {
      await therapistLinkSessionRecording(
        clientId,
        sessionId,
        linkInput,
        uploadTitle
      );
      setLinkInput("");
      onUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verknüpfung fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/therapist/session-recording/archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, sessionId }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Entfernen fehlgeschlagen");
      setConfirmClear(false);
      onUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Löschen fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  };

  const onDropFiles = (files: FileList | File[]) => {
    const file = Array.from(files).find((f) => f.type.startsWith("video/")) ?? Array.from(files)[0];
    if (!file) return;
    void handleUpload(file);
  };

  const progressLabel =
    uploadPct !== null
      ? `Wird hochgeladen ${uploadPct.toFixed(1)}%`
      : "Video hochladen";

  return (
    <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <h3 className="text-sm font-medium uppercase tracking-wide text-white/50">
        Sitzungsaufnahme
      </h3>
      <p className="mt-1 text-xs text-white/40">
        Upload geht direkt zu Bunny Storage (beliebige Dateigröße) unter
        Online-Plattform/sitzungsaufnahmen/[therapeut]/[klient]/… — der
        Therapeuten-Ordner entsteht automatisch beim ersten Upload — und
        erscheint für den Klienten, sobald die Sitzung freigegeben ist.
      </p>

      {hasRecording && bunnyVideoId ? (
        <div className="mt-4 space-y-3 rounded-xl border border-[#63eca9]/25 bg-[#63eca9]/5 p-3">
          <div className="flex flex-wrap items-center gap-4">
            <VideoThumbnailPreview
              bunnyVideoId={bunnyVideoId}
              title={displayTitle}
              onPlay={() => setShowPlayer(true)}
              className="h-16 w-28 shrink-0 cursor-pointer"
            />
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setShowPlayer(true)}
                className="text-left font-medium text-white hover:text-[#63eca9]"
              >
                {displayTitle}
              </button>
              <p className="mt-0.5 truncate font-mono text-xs text-white/45">
                {isStorageRecordingRef(bunnyVideoId)
                  ? "Bunny Storage"
                  : bunnyVideoId}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowPlayer(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#63eca9]/40 bg-[#63eca9]/15 px-3 py-1.5 text-xs text-[#63eca9] hover:bg-[#63eca9]/25"
                >
                  <PlayIcon size={14} />
                  Ansehen
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmClear(true)}
                  className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/60 hover:bg-white/5"
                >
                  Entfernen (Archiv)
                </button>
              </div>
            </div>
          </div>
          <Link
            href={recordingsOverviewHref}
            className="inline-flex text-sm text-[#63eca9] hover:underline"
          >
            zu den Sitzungsaufnahmen →
          </Link>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="text-white/60">Videotitel</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-white"
          />
          <span className="mt-1 block text-xs text-white/35">
            Übernimmt automatisch den Sitzungsnamen ({sessionLabel || `Sitzung ${sessionNumber}`}).
          </span>
        </label>

        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleUpload(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOver(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragOver(false);
            if (busy) return;
            onDropFiles(e.dataTransfer.files);
          }}
          className={`w-full rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm transition ${
            dragOver
              ? "border-[#63eca9] bg-[#63eca9]/20 text-[#63eca9]"
              : "border-[#63eca9]/35 bg-[#63eca9]/8 text-[#63eca9] hover:bg-[#63eca9]/15"
          } disabled:opacity-50`}
        >
          {uploadPct !== null ? (
            <span>{progressLabel}</span>
          ) : (
            <>
              <span className="block font-medium">
                Video hierher ziehen oder klicken
              </span>
              <span className="mt-1 block text-xs text-white/45">
                mp4 / mov / webm — direkt zu Bunny. Falsche Datei: Entfernen
                schiebt sie nach …/archiv/.
              </span>
            </>
          )}
        </button>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder="Storage-CDN-URL oder Stream-GUID einfügen"
            className="flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-white"
          />
          <button
            type="button"
            disabled={busy || !linkInput.trim()}
            onClick={() => void handleLink()}
            className="rounded-xl border border-white/20 bg-white/[0.06] px-4 py-2 text-sm text-white hover:bg-white/10 disabled:opacity-50"
          >
            Link verknüpfen
          </button>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>

      <ConfirmModal
        open={confirmClear}
        title="Aufnahme entfernen?"
        message="Die Datei wird nicht gelöscht, sondern nach Online-Plattform/sitzungsaufnahmen/…/archiv/ verschoben."
        confirmLabel="Entfernen"
        cancelLabel="Abbrechen"
        danger
        pending={busy}
        onCancel={() => {
          if (!busy) setConfirmClear(false);
        }}
        onConfirm={() => void handleClear()}
      />

      {hasRecording && bunnyVideoId ? (
        <BunnyVideoModal
          open={showPlayer}
          onClose={() => setShowPlayer(false)}
          bunnyLibraryId={bunnyLibraryId}
          bunnyVideoId={bunnyVideoId}
          title={sessionLabel || `Sitzung ${sessionNumber}`}
          subtitle={
            displayTitle.toLowerCase() !==
            (sessionLabel || "").toLowerCase()
              ? displayTitle
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
