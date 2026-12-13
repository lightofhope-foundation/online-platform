import Link from "next/link";
import { SessionRecordingsView } from "@/components/therapy/SessionRecordingsView";
import type { SessionRecordingCard } from "@/components/therapy/SessionRecordingsGrid";

type Props = {
  clientId: string;
  sessions: SessionRecordingCard[];
  bunnyLibraryId: string;
};

/** Klienten-individuelle Übersicht: welche Aufnahmen da sind / fehlen. Nur Anzeige. */
export function TherapistClientRecordingsOverview({
  clientId,
  sessions,
  bunnyLibraryId,
}: Props) {
  const withRecording = sessions.filter((s) =>
    Boolean(s.recording_bunny_video_id?.trim())
  ).length;
  const missing = sessions.length - withRecording;

  return (
    <section id="sitzungsaufnahmen" className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="typo-section font-normal text-white">
            Sitzungsaufnahmen
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-white/55">
            Übersicht wie beim Klienten: welche Aufnahmen hochgeladen sind und
            welche noch fehlen. Bestehende Inhalte bleiben unverändert.
          </p>
        </div>
        <p className="text-xs text-white/40">
          {withRecording} vorhanden
          {missing > 0 ? ` · ${missing} fehlen` : ""}
        </p>
      </div>

      {sessions.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-center text-sm text-white/45">
          Noch keine Sitzungen angelegt.{" "}
          <Link
            href={`/therapist/clients/${clientId.toLowerCase()}/sitzungen`}
            className="text-[#63eca9] hover:underline"
          >
            Zur Sitzungsakte
          </Link>
        </div>
      ) : (
        <SessionRecordingsView
          sessions={sessions}
          bunnyLibraryId={bunnyLibraryId}
          variant="staff"
          clientId={clientId}
          allowListView
        />
      )}
    </section>
  );
}
