import type { Database, Json } from "@/lib/database.types";

export type LeadVaultKind =
  | "folder"
  | "month"
  | "day"
  | "lead"
  | "template"
  | "column"
  | "archive";

export type LeadVaultBoard = {
  id: string;
  parent_id: string | null;
  title: string;
  kind: LeadVaultKind;
  accent: string;
  icon_key: string | null;
  pos_x: number;
  pos_y: number;
  sort_order: number;
  client_user_id: string | null;
  meta: Json;
  created_at: string;
  updated_at: string;
  child_count?: number;
};

export type LeadVaultArea = "admin" | "teamlead";

export function leadVaultBasePath(area: LeadVaultArea): string {
  // Teamlead teilt vorerst Admin-Pfad bis eigenes Portal existiert
  return "/admin/lead-vault";
}

export function accentClass(accent: string): string {
  switch (accent) {
    case "orange":
      return "bg-[#e8a04a]";
    case "yellow":
      return "bg-[#d4b84a]";
    case "blue":
      return "bg-[#5b8fd9]";
    case "teal":
      return "bg-[#4aabb8]";
    case "brown":
      return "bg-[#a67c52]";
    case "white":
      return "bg-white/90";
    case "green":
    default:
      return "bg-[#5cb87a]";
  }
}

export type CustomIntakeCard = {
  id: string;
  column: 0 | 1 | 2;
  title: string;
  body?: string;
  /** Tailwind accent class e.g. bg-[#5cb87a] */
  accent?: string;
};

export type LeadIntakeView = {
  setter_name?: string;
  closer_name?: string;
  phone?: string;
  email?: string;
  address?: string;
  therapist_name?: string;
  price_per_session?: string;
  session_start?: string;
  agreement_signed?: boolean;
  platform_added?: boolean;
  /** Pause (Krankheit/Schwangerschaft) — in Listen als (Name) */
  on_hold?: boolean;
  problems?: string;
  side_note?: string;
  goals?: string;
  expectations?: string;
  consequences?: string;
  value_set?: string;
  value_tags?: string[];
  free_notes?: string;
  /** Bark→Zapier→Notion Infotext (einmalig; nicht mit Probleme verdoppeln) */
  notion_infotext?: string;
  custom_cards?: CustomIntakeCard[];
};

const INTAKE_VIEW_KEYS: (keyof LeadIntakeView)[] = [
  "setter_name",
  "closer_name",
  "phone",
  "email",
  "address",
  "therapist_name",
  "price_per_session",
  "session_start",
  "agreement_signed",
  "platform_added",
  "on_hold",
  "problems",
  "side_note",
  "goals",
  "expectations",
  "consequences",
  "value_set",
  "value_tags",
  "free_notes",
  "notion_infotext",
  "custom_cards",
];

/** Nur bekannte Akte-Felder — verhindert Milanote-/Sync-Junk im RSC-Payload. */
export function parseIntake(raw: Json | null | undefined): LeadIntakeView {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: LeadIntakeView = {};
  for (const key of INTAKE_VIEW_KEYS) {
    if (key in src) {
      (out as Record<string, unknown>)[key] = src[key];
    }
  }
  return out;
}

/** Platzhalter-Mails aus Seed/Milanote-Sync — nie als echte Kontakt-Mail zeigen. */
export function isSyntheticClientEmail(email: string | null | undefined): boolean {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return false;
  return (
    e.endsWith("@client.lightofhope.local") ||
    e.endsWith("@contacts.loh.internal") ||
    e.endsWith("@demo.lightofhope.local")
  );
}

/**
 * Akte-Anzeige: kein .local-Fallback; Therapeut-Name aus Zuweisung wenn Intake leer.
 */
export function hydrateIntakeForDisplay(
  intake: LeadIntakeView,
  opts?: {
    authEmail?: string | null;
    therapistLabel?: string | null;
  }
): LeadIntakeView {
  const next = { ...intake };
  if (isSyntheticClientEmail(next.email)) {
    next.email = undefined;
  }
  if (!next.email?.trim() && opts?.authEmail && !isSyntheticClientEmail(opts.authEmail)) {
    next.email = opts.authEmail.trim();
  }
  if (!next.therapist_name?.trim() && opts?.therapistLabel?.trim()) {
    next.therapist_name = opts.therapistLabel.trim();
  }
  return next;
}

/** Row shape until database.types regenerates */
export type LeadVaultBoardRow = Database["public"]["Tables"] extends {
  lead_vault_boards: infer T;
}
  ? T extends { Row: infer R }
    ? R
    : never
  : {
      id: string;
      parent_id: string | null;
      title: string;
      kind: string;
      accent: string;
      icon_key: string | null;
      pos_x: number;
      pos_y: number;
      sort_order: number;
      client_user_id: string | null;
      meta: Json;
      created_at: string;
      updated_at: string;
    };
