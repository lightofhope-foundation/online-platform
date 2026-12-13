"use client";

import { useEffect, useState } from "react";
import { ViewModeSwitcher } from "@/components/ui/ViewModeSwitcher";
import { BunnyVideoModal } from "@/components/video/BunnyVideoModal";
import {
  SessionRecordingsGrid,
  type SessionRecordingCard,
} from "@/components/therapy/SessionRecordingsGrid";
import { SessionRecordingsTable } from "@/components/therapy/SessionRecordingsTable";
import {
  playRecordingMobile,
  prefersMobileVideoPlayback,
} from "@/lib/playRecordingMobile";

const VIEW_STORAGE_KEY = "loh-recordings-view";
type RecordingsViewMode = "grid" | "list";

type SessionRecordingsViewProps = {
  sessions: SessionRecordingCard[];
  bunnyLibraryId: string;
  variant?: "client" | "staff";
  clientId?: string;
  /** Listenansicht + Link kopieren nur für Staff */
  allowListView?: boolean;
};

type ActiveRecording = {
  bunnyVideoId: string;
  sessionLabel: string;
  videoTitle?: string;
};

export function SessionRecordingsView({
  sessions,
  bunnyLibraryId,
  variant = "client",
  clientId,
  allowListView = variant === "staff",
}: SessionRecordingsViewProps) {
  const [view, setView] = useState<RecordingsViewMode>("grid");
  const [active, setActive] = useState<ActiveRecording | null>(null);

  useEffect(() => {
    if (!allowListView) return;
    try {
      const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (stored === "grid" || stored === "list") setView(stored);
    } catch {
      /* ignore */
    }
  }, [allowListView]);

  const changeView = (next: RecordingsViewMode) => {
    setView(next);
    if (!allowListView) return;
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const openFromTable = (
    session: SessionRecordingCard,
    sessionLabel: string
  ) => {
    const id = session.recording_bunny_video_id?.trim();
    if (!id) return;
    if (prefersMobileVideoPlayback()) {
      void playRecordingMobile(id, bunnyLibraryId);
      return;
    }
    const recordingTitle = session.recording_title?.trim();
    const showRecordingTitle =
      recordingTitle &&
      recordingTitle.toLowerCase() !== sessionLabel.toLowerCase();
    setActive({
      bunnyVideoId: id,
      sessionLabel,
      videoTitle: showRecordingTitle ? recordingTitle : undefined,
    });
  };

  return (
    <div className="space-y-4">
      {allowListView ? (
        <div className="flex justify-end">
          <ViewModeSwitcher
            value={view}
            onChange={changeView}
            options={[
              { id: "grid", label: "Kacheln" },
              { id: "list", label: "Liste" },
            ]}
          />
        </div>
      ) : null}

      {view === "list" && allowListView ? (
        <SessionRecordingsTable
          sessions={sessions}
          bunnyLibraryId={bunnyLibraryId}
          variant={variant}
          clientId={clientId}
          onPlay={openFromTable}
        />
      ) : (
        <SessionRecordingsGrid
          sessions={sessions}
          bunnyLibraryId={bunnyLibraryId}
          variant={variant}
          clientId={clientId}
        />
      )}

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
    </div>
  );
}