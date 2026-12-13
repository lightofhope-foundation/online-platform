"use client";

import { useState } from "react";
import Link from "next/link";
import { VideoThumbnailPreview } from "@/components/dashboard/VideoThumbnailPreview";
import { PlayIcon } from "@/components/icons/Icons";
import { BunnyVideoModal } from "@/components/video/BunnyVideoModal";
import { isStorageRecordingRef } from "@/lib/sessionRecordingStorage";
import {
  formatTherapySessionLabel,
  type TherapySessionRow,
} from "@/lib/therapySessions";

export type SessionRecordingCard = Pick<
  TherapySessionRow,
  | "id"
  | "session_number"
  | "recording_title"
  | "recording_bunny_video_id"
  | "released_to_client"
  | "topic"
  | "is_special"
>;

type SessionRecordingsGridProps = {
  sessions: SessionRecordingCard[];
  bunnyLibraryId: string;
  /**
   * client: nur freigegebene Aufnahmen abspielbar (Klient-View).
   * staff: alle vorhandenen Aufnahmen abspielbar; fehlende bleiben leer.
   */
  variant?: "client" | "staff";
  /** Für Staff-Links in die Sitzungsakte */
  clientId?: string;
};

type ActiveRecording = {
  bunnyVideoId: string;
  sessionLabel: string;
  videoTitle?: string;
};

export function SessionRecordingsGrid({
  sessions,
  bunnyLibraryId,
  variant = "client",
  clientId,
}: SessionRecordingsGridProps) {
  const [active, setActive] = useState<ActiveRecording | null>(null);
  const isStaff = variant === "staff";
  const slug = clientId?.toLowerCase() ?? "";

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
          const showRecordingTitle =
            recordingTitle &&
            recordingTitle.toLowerCase() !== sessionLabel.toLowerCase();

          const openPlayer = () => {
            if (!session.recording_bunny_video_id) return;
            setActive({
              bunnyVideoId: session.recording_bunny_video_id,
              sessionLabel,
              videoTitle: showRecordingTitle ? recordingTitle : undefined,
            });
          };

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
            <article
              key={session.id}
              className={`flex flex-col overflow-hidden rounded-[20px] border backdrop-blur-sm ${
                canWatch
                  ? session.is_special
                    ? "border-red-400/35 bg-red-500/[0.06]"
                    : "border-[#63eca9]/30 bg-[#63eca9]/[0.06]"
                  : "border-white/10 bg-white/[0.03]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <span
                  className={`text-sm font-semibold leading-snug ${
                    canWatch
                      ? session.is_special
                        ? "text-red-300"
                        : "text-[#63eca9]"
                      : "text-white/70"
                  }`}
                >
                  {sessionLabel}
                </span>
                <span
                  className={`shrink-0 text-[10px] uppercase tracking-wide ${
                    hasRecording && session.released_to_client
                      ? "text-[#63eca9]/80"
                      : hasRecording
                        ? "text-amber-300/80"
                        : "text-white/35"
                  }`}
                >
                  {statusLabel}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-3 p-4">
                {canWatch && session.recording_bunny_video_id ? (
                  <>
                    <div className="flex items-start gap-3">
                      <VideoThumbnailPreview
                        bunnyVideoId={session.recording_bunny_video_id}
                        title={sessionLabel}
                        onPlay={openPlayer}
                        className="h-16 w-28 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug text-white">
                          {recordingTitle || `${sessionLabel} — Aufnahme`}
                        </p>
                        <p className="mt-0.5 text-xs text-[#63eca9]/85">
                          Aufzeichnung hochgeladen
                        </p>
                        <p className="truncate font-mono text-[11px] text-white/40">
                          {isStorageRecordingRef(session.recording_bunny_video_id)
                            ? "Bunny Storage"
                            : "Bunny Stream"}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={openPlayer}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#63eca9]/40 bg-[#63eca9]/15 px-3 py-1.5 text-xs text-[#63eca9] hover:bg-[#63eca9]/25"
                          >
                            <PlayIcon size={14} />
                            Ansehen
                          </button>
                          <Link
                            href={
                              isStaff
                                ? sessionHref
                                : session.is_special
                                  ? sessionHref
                                  : `/sitzungsaufnahmen/${session.session_number}`
                            }
                            className="inline-flex items-center rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/70 hover:bg-white/5"
                          >
                            Zur Sitzung
                          </Link>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center">
                    <p className="text-sm text-white/35">
                      {hasRecording && !session.released_to_client && !isStaff
                        ? "Aufnahme wird freigegeben, sobald Ihr Therapeut die Sitzung freischaltet."
                        : "Noch keine Aufnahme hinterlegt."}
                    </p>
                    {isStaff ? (
                      <Link
                        href={sessionHref}
                        className="mt-3 text-xs text-[#63eca9] hover:underline"
                      >
                        Zur Sitzung hochladen →
                      </Link>
                    ) : null}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {active && (
        <BunnyVideoModal
          open
          onClose={() => setActive(null)}
          bunnyLibraryId={bunnyLibraryId}
          bunnyVideoId={active.bunnyVideoId}
          title={active.sessionLabel}
          subtitle={active.videoTitle}
        />
      )}
    </>
  );
}
