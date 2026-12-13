"use client";

import { useMemo, useState, useTransition } from "react";
import type { TherapySessionWithNotes } from "@/lib/therapySessions";
import { formatTherapySessionLabel } from "@/lib/therapySessions";
import { formatGermanDateTime } from "@/lib/clientId";
import {
  packSessionNote,
  unpackSessionNote,
  type SessionNoteTitleStyle,
} from "@/lib/sessionNoteHtml";
import {
  hexToRgba,
  resolveSpecialAccent,
} from "@/lib/specialSessionUi";
import { VideoThumbnailPreview } from "@/components/dashboard/VideoThumbnailPreview";
import { SessionNoteComposer } from "@/components/therapy/SessionNoteComposer";
import { SessionPrivateNoteCard } from "@/components/therapy/SessionPrivateNoteCard";
import { BunnyVideoModal } from "@/components/video/BunnyVideoModal";

const DEFAULT_TITLE_STYLE: SessionNoteTitleStyle = {
  color: "#ffffff",
  fontSize: "md",
  underline: true,
};

type Props = {
  sessions: TherapySessionWithNotes[];
  canWrite: boolean;
  bunnyLibraryId?: string;
  onOpenSession: (sessionId: string) => void;
  onAddPrivateNote: (sessionId: string, html: string) => Promise<void>;
  onUpdatePrivateNote?: (noteId: string, html: string) => Promise<void>;
  onDeletePrivateNote?: (noteId: string) => Promise<void>;
};

type ActiveRecording = {
  bunnyVideoId: string;
  title: string;
  subtitle?: string;
};

function privateNotesOf(session: TherapySessionWithNotes) {
  return session.notes.filter(
    (n) =>
      (n.therapist_body?.trim() ?? "").length > 0 &&
      !(n.client_body?.trim() ?? "").length
  );
}

export function SessionsBoardView({
  sessions,
  canWrite,
  bunnyLibraryId = "",
  onOpenSession,
  onAddPrivateNote,
  onUpdatePrivateNote,
  onDeletePrivateNote,
}: Props) {
  const [activeRecording, setActiveRecording] = useState<ActiveRecording | null>(
    null
  );
  const [composerFor, setComposerFor] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftHtml, setDraftHtml] = useState("");
  const [draftTitleStyle, setDraftTitleStyle] =
    useState<SessionNoteTitleStyle>(DEFAULT_TITLE_STYLE);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const columns = useMemo(
    () =>
      [...sessions].sort(
        (a, b) =>
          a.path_order - b.path_order || a.session_number - b.session_number
      ),
    [sessions]
  );

  const resetComposer = () => {
    setComposerFor(null);
    setEditingNoteId(null);
    setDraftTitle("");
    setDraftHtml("");
    setDraftTitleStyle(DEFAULT_TITLE_STYLE);
  };

  const saveNote = (sessionId: string) => {
    const packed = packSessionNote(draftTitle, draftHtml, draftTitleStyle);
    if (!draftTitle.trim() && !packed.replace(/<[^>]*>/g, "").trim()) return;
    startTransition(async () => {
      try {
        setError(null);
        if (editingNoteId && onUpdatePrivateNote) {
          await onUpdatePrivateNote(editingNoteId, packed);
        } else {
          await onAddPrivateNote(sessionId, packed);
        }
        resetComposer();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen");
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">Alle Sitzungen</h2>
          <p className="mt-0.5 text-xs text-white/45">
            Übersicht · private Notizen als Karten · Reihenfolge inkl. Not-/Sondersitzungen
          </p>
        </div>
        <p className="text-[11px] text-white/35">
          Umbruch in die nächste Zeile · Titel öffnet Einzelansicht
        </p>
      </div>

      {error ? <p className="text-sm text-red-300">{error}</p> : null}

      <div className="flex flex-wrap gap-3">
        {columns.map((session) => {
          const notes = privateNotesOf(session);
          const isSpecial = session.is_special;
          const accent = resolveSpecialAccent(session);
          const composing =
            composerFor === session.id ||
            notes.some((n) => n.id === editingNoteId);
          return (
            <section
              key={session.id}
              className="flex w-full max-w-full flex-col rounded-2xl border sm:w-[calc(50%-0.375rem)] lg:w-[calc(33.333%-0.5rem)] xl:w-[calc(25%-0.5625rem)] 2xl:w-[calc(20%-0.6rem)]"
              style={{
                borderColor: isSpecial
                  ? hexToRgba(accent ?? "#f87171", 0.45)
                  : "rgba(255,255,255,0.12)",
                background: isSpecial
                  ? hexToRgba(accent ?? "#f87171", 0.08)
                  : "rgba(255,255,255,0.03)",
              }}
            >
              <header className="border-b border-white/10 px-3 py-3">
                <button
                  type="button"
                  onClick={() => onOpenSession(session.id)}
                  className="w-full text-left"
                >
                  <p
                    className="text-sm font-semibold leading-snug text-white"
                    style={
                      isSpecial && accent ? { color: accent } : undefined
                    }
                  >
                    {formatTherapySessionLabel(
                      session.session_number,
                      session.topic,
                      session.is_special
                    )}
                  </p>
                  <p className="mt-1 text-[11px] text-white/45">
                    {session.scheduled_at
                      ? `Datum: ${formatGermanDateTime(session.scheduled_at)}`
                      : "Kein Termin"}
                    {session.released_to_client ? " · freigegeben" : ""}
                  </p>
                </button>
                {session.recording_bunny_video_id?.trim() ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const label = formatTherapySessionLabel(
                        session.session_number,
                        session.topic,
                        session.is_special
                      );
                      const recTitle = session.recording_title?.trim();
                      setActiveRecording({
                        bunnyVideoId: session.recording_bunny_video_id!,
                        title: recTitle || `${label} — Aufnahme`,
                        subtitle:
                          recTitle && recTitle.toLowerCase() !== label.toLowerCase()
                            ? recTitle
                            : undefined,
                      });
                    }}
                    className="mt-2 flex w-full items-center gap-2 rounded-lg border border-[#63eca9]/25 bg-[#63eca9]/8 p-1.5 text-left hover:border-[#63eca9]/50 hover:bg-[#63eca9]/12"
                  >
                    <VideoThumbnailPreview
                      bunnyVideoId={session.recording_bunny_video_id}
                      title={formatTherapySessionLabel(
                        session.session_number,
                        session.topic,
                        session.is_special
                      )}
                      className="h-10 w-16"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-white">
                        {session.recording_title?.trim() || "Aufnahme"}
                      </span>
                      <span className="text-[11px] text-[#63eca9]/85">
                        Aufzeichnung hochgeladen · Abspielen
                      </span>
                    </span>
                  </button>
                ) : null}
              </header>

              <div className="flex flex-1 flex-col gap-2 p-2.5">
                {notes.length === 0 && !composing ? (
                  <p className="rounded-xl border border-dashed border-white/12 px-3 py-6 text-center text-[11px] text-white/35">
                    Noch keine Notizen
                  </p>
                ) : (
                  notes.map((note) =>
                    editingNoteId === note.id ? (
                      <SessionNoteComposer
                        key={`edit-${note.id}`}
                        title={draftTitle}
                        bodyHtml={draftHtml}
                        titleStyle={draftTitleStyle}
                        onTitleChange={setDraftTitle}
                        onBodyChange={setDraftHtml}
                        onTitleStyleChange={setDraftTitleStyle}
                        onSave={() => saveNote(session.id)}
                        onCancel={resetComposer}
                        pending={pending}
                        compact
                        saveLabel="Speichern"
                      />
                    ) : (
                      <SessionPrivateNoteCard
                        key={note.id}
                        html={note.therapist_body ?? ""}
                        createdAt={note.created_at}
                        authorLabel={note.author_label}
                        compact
                        canManage={canWrite}
                        onEdit={
                          onUpdatePrivateNote
                            ? () => {
                                const u = unpackSessionNote(
                                  note.therapist_body ?? ""
                                );
                                setComposerFor(session.id);
                                setEditingNoteId(note.id);
                                setDraftTitle(
                                  u.hasStructuredTitle ? u.title : ""
                                );
                                setDraftHtml(u.bodyHtml);
                                setDraftTitleStyle(u.titleStyle);
                              }
                            : undefined
                        }
                        onDelete={
                          onDeletePrivateNote
                            ? () => {
                                startTransition(async () => {
                                  try {
                                    await onDeletePrivateNote(note.id);
                                  } catch (e) {
                                    setError(
                                      e instanceof Error
                                        ? e.message
                                        : "Löschen fehlgeschlagen"
                                    );
                                  }
                                });
                              }
                            : undefined
                        }
                      />
                    )
                  )
                )}

                {canWrite ? (
                  composerFor === session.id && !editingNoteId ? (
                    <SessionNoteComposer
                      title={draftTitle}
                      bodyHtml={draftHtml}
                      titleStyle={draftTitleStyle}
                      onTitleChange={setDraftTitle}
                      onBodyChange={setDraftHtml}
                      onTitleStyleChange={setDraftTitleStyle}
                      onSave={() => saveNote(session.id)}
                      onCancel={resetComposer}
                      pending={pending}
                      compact
                    />
                  ) : !editingNoteId ||
                    !notes.some((n) => n.id === editingNoteId) ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(null);
                        setComposerFor(session.id);
                        setDraftTitle("");
                        setDraftHtml("");
                        setDraftTitleStyle(DEFAULT_TITLE_STYLE);
                      }}
                      className="rounded-xl border border-dashed border-white/15 px-3 py-2 text-xs text-white/45 transition hover:border-[#63eca9]/35 hover:text-[#63eca9]"
                    >
                      + Notiz hinzufügen
                    </button>
                  ) : null
                ) : null}
              </div>
            </section>
          );
        })}
      </div>

      {activeRecording ? (
        <BunnyVideoModal
          open
          onClose={() => setActiveRecording(null)}
          bunnyLibraryId={bunnyLibraryId}
          bunnyVideoId={activeRecording.bunnyVideoId}
          title={activeRecording.title}
          subtitle={activeRecording.subtitle}
        />
      ) : null}
    </div>
  );
}
