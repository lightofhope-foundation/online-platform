"use client";

import { SessionRecordingsGrid } from "@/components/therapy/SessionRecordingsGrid";
import type { SessionRecordingCard } from "@/components/therapy/SessionRecordingsGrid";

type Props = {
  clientName: string;
  sessions: SessionRecordingCard[];
  bunnyLibraryId: string;
};

/** Öffentliche, login-freie Übersicht — mobil zuerst. */
export function PublicRecordingsPage({
  clientName,
  sessions,
  bunnyLibraryId,
}: Props) {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <div
        className="pointer-events-none fixed inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(99,236,169,0.18), transparent 55%)",
        }}
        aria-hidden
      />
      <main className="relative mx-auto w-full max-w-3xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <p className="text-xs uppercase tracking-[0.2em] text-[#63eca9]/70">
          Light of Hope
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Sitzungsaufnahmen
        </h1>
        <p className="mt-2 text-sm text-white/55 sm:text-base">
          {clientName
            ? `Für ${clientName} freigegebene Aufnahmen — tippen zum Abspielen.`
            : "Freigegebene Aufnahmen — tippen zum Abspielen."}
        </p>

        <div className="mt-8">
          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-12 text-center text-sm text-white/45">
              Noch keine freigegebenen Aufnahmen.
            </div>
          ) : (
            <SessionRecordingsGrid
              sessions={sessions}
              bunnyLibraryId={bunnyLibraryId}
              variant="public"
            />
          )}
        </div>

        <p className="mt-10 text-center text-xs text-white/30">
          Privater Link · bitte nicht weitergeben, wenn er nicht für dich
          bestimmt ist.
        </p>
      </main>
    </div>
  );
}
