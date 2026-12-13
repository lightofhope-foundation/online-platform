export type SessionNotesTab = "feedback" | "notes";
export type SessionsViewMode = "focus" | "board";

export type SessionResumeState = {
  sessionId: string;
  tab: SessionNotesTab;
  view: SessionsViewMode;
};

function storageKey(clientId: string) {
  return `loh-session-resume:${clientId.trim().toLowerCase()}`;
}

export function readSessionResume(clientId: string | null | undefined): SessionResumeState | null {
  if (!clientId?.trim() || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(clientId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionResumeState>;
    if (!parsed.sessionId || typeof parsed.sessionId !== "string") return null;
    const tab: SessionNotesTab =
      parsed.tab === "notes" ? "notes" : "feedback";
    const view: SessionsViewMode =
      parsed.view === "board" ? "board" : "focus";
    return { sessionId: parsed.sessionId, tab, view };
  } catch {
    return null;
  }
}

export function writeSessionResume(
  clientId: string | null | undefined,
  patch: Partial<SessionResumeState>
) {
  if (!clientId?.trim() || typeof window === "undefined") return;
  try {
    const prev = readSessionResume(clientId) ?? {
      sessionId: "",
      tab: "feedback" as const,
      view: "focus" as const,
    };
    const next: SessionResumeState = {
      sessionId: patch.sessionId ?? prev.sessionId,
      tab: patch.tab ?? prev.tab,
      view: patch.view ?? prev.view,
    };
    if (!next.sessionId) return;
    window.localStorage.setItem(storageKey(clientId), JSON.stringify(next));
  } catch {
    /* ignore quota / private mode */
  }
}
