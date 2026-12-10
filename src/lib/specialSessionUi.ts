import type { TherapySessionRow } from "@/lib/therapySessions";

export type SpecialKind = "notsitzung" | "sondersitzung";

/** Presets that stay clear of LOH green CI (#63eca9). */
export const SPECIAL_ACCENT_PRESETS: {
  id: string;
  label: string;
  color: string;
}[] = [
  { id: "coral", label: "Koralle", color: "#f87171" },
  { id: "amber", label: "Amber", color: "#e8a04a" },
  { id: "violet", label: "Violett", color: "#a78bfa" },
  { id: "sky", label: "Himmel", color: "#38bdf8" },
  { id: "rose", label: "Rose", color: "#fb7185" },
  { id: "sand", label: "Sand", color: "#d4a574" },
];

export function defaultAccentForKind(kind: SpecialKind): string {
  return kind === "sondersitzung" ? "#a78bfa" : "#f87171";
}

export function defaultTopicForKind(kind: SpecialKind): string {
  return kind === "sondersitzung" ? "Sondersitzung" : "Notsitzung";
}

export function defaultPathMarkForKind(kind: SpecialKind): string {
  return kind === "sondersitzung" ? "S" : "N";
}

/** Letters offered in the path-bubble picker (A–Z). */
export const PATH_MARK_OPTIONS: { value: string; label: string }[] =
  Array.from({ length: 26 }, (_, i) => {
    const letter = String.fromCharCode(65 + i);
    return { value: letter, label: letter };
  });

export function normalizePathMark(raw: string | null | undefined): string | null {
  const ch = raw?.trim().charAt(0);
  if (!ch) return null;
  return ch.toLocaleUpperCase("de-DE");
}

export function resolvePathMark(
  session: Pick<
    TherapySessionRow,
    "is_special" | "special_kind" | "topic" | "path_mark"
  >
): string {
  const stored = normalizePathMark(session.path_mark);
  if (stored) return stored;
  const kind = resolveSpecialKind(session);
  return kind ? defaultPathMarkForKind(kind) : "N";
}

export function resolveSpecialKind(
  session: Pick<TherapySessionRow, "is_special" | "special_kind" | "topic">
): SpecialKind | null {
  if (!session.is_special) return null;
  if (
    session.special_kind === "notsitzung" ||
    session.special_kind === "sondersitzung"
  ) {
    return session.special_kind;
  }
  const topic = session.topic?.trim() ?? "";
  if (/^sondersitzung$/i.test(topic) || /sondersitzung/i.test(topic)) {
    return "sondersitzung";
  }
  return "notsitzung";
}

export function resolveSpecialAccent(
  session: Pick<
    TherapySessionRow,
    "is_special" | "special_kind" | "topic" | "accent_color"
  >
): string | null {
  if (!session.is_special) return null;
  if (session.accent_color?.trim()) return session.accent_color.trim();
  const kind = resolveSpecialKind(session);
  return kind ? defaultAccentForKind(kind) : "#f87171";
}

export function hexToRgba(hex: string, alpha: number): string {
  const raw = hex.replace("#", "").trim();
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  if (full.length !== 6) return `rgba(248,113,113,${alpha})`;
  const n = Number.parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}
