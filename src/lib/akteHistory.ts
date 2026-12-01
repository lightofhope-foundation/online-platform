import type { SupabaseClient } from "@supabase/supabase-js";
import { resolvePersonLabel } from "@/lib/formatDisplayName";

export type AkteHistoryEntry = {
  id: string;
  at: string;
  action: string;
  label: string;
  actorLabel: string | null;
  detail: string | null;
  /** Structured field diffs for rich Historie UI */
  diffs?: { field: string; from: string; to: string }[];
};

const ACTION_LABELS: Record<string, string> = {
  notion_rp_provisioned_lead: "Akte angelegt (Notion RP)",
  notion_rp_checked: "RP in Notion gesetzt",
  notion_contact_provisioned_client: "Klient aus Notion provisioniert",
  admin_intake_updated: "Akte bearbeitet (Admin)",
  therapist_intake_updated: "Akte bearbeitet (Therapeut)",
  setter_intake_updated: "Akte bearbeitet (Staff)",
  therapy_completed: "Therapie abgeschlossen",
  therapy_reopened: "Therapie wieder geöffnet",
  lead_converted_to_client: "Lead → Klient",
  lead_marked_lost: "Als verloren markiert",
  akte_created: "Akte angelegt",
  client_on_hold: "On hold gesetzt",
  client_off_hold: "On hold aufgehoben",
};

const DIFF_SKIP = new Set([
  "notion_page_id",
  "source",
  "milanote_name",
  "custom_fields",
]);

/** Deutsche Labels für Intake-/Akte-Felder (Historie-UI). */
export const AKTE_FIELD_LABELS: Record<string, string> = {
  setter_name: "Setter",
  closer_name: "EG / Closer",
  email: "E-Mail",
  phone: "Telefon",
  address: "Adresse",
  therapist_name: "Therapeut",
  therapist_user_id: "Therapeut (ID)",
  price_per_session: "€ / Sitzung",
  session_start: "Start",
  agreement_signed: "Vereinbarung unterschrieben",
  platform_added: "Onlineplattform hinzugefügt",
  free_notes: "Unterlagen / Notiz",
  problems: "Probleme",
  side_note: "Side Note",
  goals: "Lösungen / Ziele",
  expectations: "Erwartungen",
  consequences: "Konsequenzen",
  value_set: "Value Set",
  value_tags: "Value-Tags",
  notion_infotext: "Notion-Infotext",
  card_layout: "Karten-Layout",
  custom_cards: "Eigene Felder",
  akte_files: "Anhänge",
  milanote_url: "Milanote-Link",
  on_hold: "On hold",
  pipeline_status: "Pipeline-Status",
};

export function labelAkteField(field: string): string {
  if (AKTE_FIELD_LABELS[field]) return AKTE_FIELD_LABELS[field];
  if (field.startsWith("custom:")) {
    return `Eigenes Feld (${field.slice("custom:".length)})`;
  }
  if (field.startsWith("akte_files.")) {
    const key = field.slice("akte_files.".length);
    return `Anhänge · ${labelAkteField(key)}`;
  }
  return field.replace(/_/g, " ");
}

function stripHtmlToText(raw: string): string {
  const imgCount = (raw.match(/<img\b/gi) ?? []).length;
  let t = raw
    .replace(/<img[^>]*>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|div|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+\n/g, "\n")
    .replace(/\n\s+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (imgCount > 0) {
    const label =
      imgCount === 1 ? "1 Bild im Text" : `${imgCount} Bilder im Text`;
    t = t ? `${t} · ${label}` : label;
  }
  return t;
}

function previewValue(v: unknown, max = 160): string {
  if (v == null || v === "") return "—";
  if (typeof v === "boolean") return v ? "ja" : "nein";
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) {
    if (
      v.length > 0 &&
      v.every(
        (x) =>
          x &&
          typeof x === "object" &&
          ("url" in (x as object) || "name" in (x as object))
      )
    ) {
      const names = v
        .map((x) => {
          const o = x as { name?: string; url?: string };
          return o.name || "Datei";
        })
        .filter(Boolean);
      const head = `${v.length} Anhang${v.length === 1 ? "" : "e"}`;
      const list = names.slice(0, 4).join(", ");
      const more = names.length > 4 ? ` +${names.length - 4}` : "";
      const full = list ? `${head}: ${list}${more}` : head;
      return full.length > max ? `${full.slice(0, max)}…` : full;
    }
    if (v.every((x) => typeof x === "string")) {
      const joined = (v as string[]).filter(Boolean).join(", ");
      if (!joined) return "—";
      return joined.length > max ? `${joined.slice(0, max)}…` : joined;
    }
  }
  if (typeof v === "string") {
    const looksHtml = /<\/?[a-z][\s\S]*>/i.test(v);
    const t = (looksHtml ? stripHtmlToText(v) : v).replace(/\s+/g, " ").trim();
    if (!t) return looksHtml ? "(leerer Rich-Text)" : "—";
    return t.length > max ? `${t.slice(0, max)}…` : t;
  }
  if (typeof v === "object") {
    // card_layout / nested maps → kurze Info statt JSON-Mauer
    if ("0" in (v as object) || Array.isArray((v as { columns?: unknown }).columns)) {
      return "Layout angepasst";
    }
    try {
      const s = JSON.stringify(v);
      return s.length > max ? `${s.slice(0, max)}…` : s;
    } catch {
      return "geändert";
    }
  }
  try {
    const s = JSON.stringify(v);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return String(v);
  }
}

/** Bereinigt bereits gespeicherte Diff-Strings (HTML/JSON) für die Anzeige. */
export function humanizeAkteDiffValue(raw: string, max = 220): string {
  if (!raw || raw === "—") return "—";
  const trimmed = raw.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      return previewValue(JSON.parse(trimmed), max);
    } catch {
      /* fall through */
    }
  }
  if (/<\/?[a-z][\s\S]*>/i.test(trimmed)) {
    const t = stripHtmlToText(trimmed).replace(/\s+/g, " ").trim();
    if (!t) return "(leerer Rich-Text)";
    return t.length > max ? `${t.slice(0, max)}…` : t;
  }
  const t = trimmed.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** Keys that changed between two intake snapshots. */
export function intakeChangedKeys(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>
): string[] {
  return intakeFieldDiffs(before, after).map((d) => d.field);
}

/** Per-field before→after for audit + Historie. */
export function intakeFieldDiffs(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>
): { field: string; from: string; to: string }[] {
  const keys = new Set([
    ...Object.keys(before ?? {}),
    ...Object.keys(after),
  ]);
  const diffs: { field: string; from: string; to: string }[] = [];
  for (const k of keys) {
    if (DIFF_SKIP.has(k)) continue;
    const a = (before ?? {})[k] ?? null;
    const b = after[k] ?? null;
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    diffs.push({
      field: k,
      from: previewValue(a),
      to: previewValue(b),
    });
  }
  return diffs;
}

function summarizeAfter(after: unknown): {
  detail: string | null;
  diffs?: { field: string; from: string; to: string }[];
} {
  if (!after || typeof after !== "object" || Array.isArray(after)) {
    return { detail: null };
  }
  const o = after as Record<string, unknown>;
  const bits: string[] = [];

  if (Array.isArray(o.diffs) && o.diffs.length > 0) {
    const diffs = (o.diffs as { field?: string; from?: string; to?: string }[])
      .filter((d) => d?.field)
      .map((d) => ({
        field: String(d.field),
        from: String(d.from ?? "—"),
        to: String(d.to ?? "—"),
      }));
    const labels = diffs.slice(0, 3).map((d) => labelAkteField(d.field));
    const more =
      diffs.length > 3 ? ` +${diffs.length - 3} weitere` : "";
    return {
      detail:
        diffs.length === 1
          ? `1 Feld: ${labels[0]}`
          : `${diffs.length} Felder: ${labels.join(", ")}${more}`,
      diffs,
    };
  }

  if (o.setter_name) bits.push(`Setter: ${String(o.setter_name)}`);
  if (o.closer_name) bits.push(`EG: ${String(o.closer_name)}`);
  if (o.fields && Array.isArray(o.fields)) {
    const labels = (o.fields as string[])
      .slice(0, 8)
      .map((f) => labelAkteField(String(f)));
    bits.push(`Felder: ${labels.join(", ")}`);
  }
  if (o.changed && Array.isArray(o.changed)) {
    const labels = (o.changed as string[])
      .slice(0, 8)
      .map((f) => labelAkteField(String(f)));
    bits.push(
      (o.changed as string[]).length === 1
        ? `Geändert: ${labels[0]}`
        : `Geändert: ${labels.join(", ")}`
    );
  } else if (o.changed && typeof o.changed === "object") {
    const keys = Object.keys(o.changed as object).slice(0, 8);
    bits.push(`Geändert: ${keys.map((f) => labelAkteField(f)).join(", ")}`);
  }
  if (o.rp === true) bits.push("RP = true");
  if (o.at) bits.push(`Notion-Zeit: ${String(o.at)}`);
  if (o.rp_set_at) bits.push(`RP gesetzt: ${String(o.rp_set_at)}`);
  if (o.therapist_user_id) bits.push("Therapeut zugewiesen");
  if (o.archived === true) bits.push("archiviert");
  if (o.archived === false) bits.push("reaktiviert");
  if (o.email) bits.push(`E-Mail: ${String(o.email)}`);
  return { detail: bits.length ? bits.join(" · ") : null };
}

export async function loadAkteHistory(
  supabase: SupabaseClient,
  clientUserId: string
): Promise<AkteHistoryEntry[]> {
  const [{ data: logs }, { data: clientMeta }] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, created_at, action, actor_id, before, after")
      .eq("entity", "clients")
      .eq("entity_id", clientUserId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("clients")
      .select("created_at")
      .eq("user_id", clientUserId)
      .maybeSingle(),
  ]);

  const actorIds = [
    ...new Set(
      (logs ?? [])
        .map((l) => l.actor_id)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  const actorNames = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("user_id, first_name, last_name, display_alias")
      .in("user_id", actorIds);
    for (const p of profiles ?? []) {
      actorNames.set(
        p.user_id,
        resolvePersonLabel(p.first_name, p.last_name, null, p.display_alias)
      );
    }
  }

  const entries: AkteHistoryEntry[] = (logs ?? []).map((l) => {
    const summary = summarizeAfter(l.after);
    return {
      id: String(l.id),
      at: l.created_at,
      action: l.action,
      label: ACTION_LABELS[l.action] ?? l.action,
      actorLabel: l.actor_id
        ? actorNames.get(l.actor_id) ?? "System"
        : "System / Notion",
      detail: summary.detail,
      diffs: summary.diffs,
    };
  });

  // Always surface DB created_at if no provision/create audit exists
  const hasCreate = entries.some((e) =>
    [
      "notion_rp_provisioned_lead",
      "notion_contact_provisioned_client",
      "akte_created",
    ].includes(e.action)
  );
  if (clientMeta?.created_at && !hasCreate) {
    entries.push({
      id: `created-${clientUserId}`,
      at: clientMeta.created_at,
      action: "akte_created",
      label: ACTION_LABELS.akte_created,
      actorLabel: "System",
      detail: "Datensatz in der Datenbank angelegt",
    });
    entries.sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
    );
  }

  return entries;
}
