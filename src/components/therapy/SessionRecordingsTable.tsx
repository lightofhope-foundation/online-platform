"use client";

import { useState } from "react";
import Link from "next/link";
import { VideoThumbnailPreview } from "@/components/dashboard/VideoThumbnailPreview";
import { CopyIcon } from "@/components/icons/Icons";
import { getRecordingShareUrl } from "@/lib/recordingShareUrl";
import { formatTherapySessionLabel } from "@/lib/therapySessions";
import type { SessionRecordingCard } from "@/components/therapy/SessionRecordingsGrid";

type SessionRecordingsTableProps = {
  sessions: SessionRecordingCard[];
  bunnyLibraryId: string;
  variant?: "client" | "staff";
  clientId?: string;
  onPlay?: (session: SessionRecordingCard, sessionLabel: string) => void;
};

function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Datei-URL kopieren:", url);
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-2 text-sm text-[#63eca9] hover:underline"
      title="Nur die Datei-URL — wechselt bei Neu-Upload. Für den Klienten den Gesamtlink oben nutzen."
    >
      <span>{copied ? "Kopiert" : "Datei-URL"}</span>
      <CopyIcon size={16} className="shrink-0 opacity-80" />
    </button>
  );
}

export function SessionRecordingsTable({
  sessions,
  bunnyLibraryId,
  variant = "client",
  clientId,
  onPlay,
}: SessionRecordingsTableProps) {
  const isStaff = variant === "staff";
  const slug = clientId?.toLowerCase() ?? "";

  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-white/10 text-xs uppercase tracking-wide text-white/45">
            <th className="px-4 py-3 font-medium">Vorschau</th>
            <th className="px-4 py-3 font-medium">Sitzung</th>
            <th className="px-4 py-3 font-medium">Titel</th>
            <th className="px-4 py-3 font-medium">Status</th>
            {isStaff ? (
              <th className="px-4 py-3 font-medium" title="Nicht der Klienten-Gesamtlink">
                Datei-URL
              </th>
            ) : null}
            <th className="px-4 py-3 font-medium text-right">Aktion</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => {
            const hasRecording = Boolean(session.recording_bunny_video_id?.trim());
            const canWatch = isStaff
              ? hasRecording
              : hasRecording && session.released_to_client;
            const sessionLabel = formatTherapySessionLabel(
              session.session_number,
              session.topic,
              session.is_special
            );
            const recordingTitle = session.recording_title?.trim();
            const shareUrl = hasRecording
              ? getRecordingShareUrl(
                  session.recording_bunny_video_id,
                  bunnyLibraryId
                )
              : null;

            const sessionHref = isStaff
              ? `/therapist/clients/${slug}/sitzungen?session=${session.id}`
              : session.is_special
                ? `/sitzungen?session=${session.id}`
                : `/sitzungen?sitzung=${session.session_number}`;

            const statusLabel = !hasRecording
              ? "Fehlt"
              : !session.released_to_client
                ? isStaff
                  ? "Nicht freigegeben"
                  : "Gesperrt"
                : "Freigegeben";

            return (
              <tr
                key={session.id}
                className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]"
              >
                <td className="px-4 py-3">
                  {canWatch && session.recording_bunny_video_id && onPlay ? (
                    <VideoThumbnailPreview
                      bunnyVideoId={session.recording_bunny_video_id}
                      title={sessionLabel}
                      onPlay={() => onPlay(session, sessionLabel)}
                      className="h-12 w-20"
                    />
                  ) : (
                    <span className="text-xs text-white/30">—</span>
                  )}
                </td>
                <td className="px-4 py-3 font-medium text-white/85">
                  {sessionLabel}
                </td>
                <td className="max-w-[200px] truncate px-4 py-3 text-white/55">
                  {recordingTitle || "—"}
                </td>
                <td className="px-4 py-3 text-white/50">
                  {hasRecording ? (
                    <span>
                      {statusLabel}
                      <span className="mt-0.5 block text-[11px] text-[#63eca9]/80">
                        Aufzeichnung hochgeladen
                      </span>
                    </span>
                  ) : (
                    statusLabel
                  )}
                </td>
                {isStaff ? (
                  <td className="px-4 py-3">
                    {shareUrl ? <CopyLinkButton url={shareUrl} /> : "—"}
                  </td>
                ) : null}
                <td className="px-4 py-3 text-right">
                  {canWatch && onPlay ? (
                    <button
                      type="button"
                      onClick={() => onPlay(session, sessionLabel)}
                      className="text-[#63eca9] hover:underline"
                    >
                      Abspielen
                    </button>
                  ) : (
                    <Link
                      href={sessionHref}
                      className="text-white/70 hover:text-white hover:underline"
                    >
                      {isStaff && !hasRecording ? "Hochladen" : "Öffnen"}
                    </Link>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}