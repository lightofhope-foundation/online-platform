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

function previewValue(v: unknown, max = 160): string {
  if (v == null || v === "") return "—";
  if (typeof v === "boolean") return v ? "ja" : "nein";
  if (typeof v === "number") return String(v);
  if (typeof v === "string") {
    const t = v.replace(/\s+/g, " ").trim();
    if (!t) return "—";
    return t.length > max ? `${t.slice(0, max)}…` : t;
  }
  try {
    const s = JSON.stringify(v);
    return s.length > max ? `${s.slice(0, max)}…` : s;
  } catch {
    return String(v);
  }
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
    return {
      detail: `${diffs.length} Feld${diffs.length === 1 ? "" : "er"} geändert`,
      diffs,
    };
  }

  if (o.setter_name) bits.push(`Setter: ${String(o.setter_name)}`);
  if (o.closer_name) bits.push(`EG: ${String(o.closer_name)}`);
  if (o.fields && Array.isArray(o.fields)) {
    bits.push(`Felder: ${(o.fields as string[]).slice(0, 12).join(", ")}`);
  }
  if (o.changed && Array.isArray(o.changed)) {
    bits.push(`Geändert: ${(o.changed as string[]).slice(0, 12).join(", ")}`);
  } else if (o.changed && typeof o.changed === "object") {
    bits.push(
      `Geändert: ${Object.keys(o.changed as object).slice(0, 12).join(", ")}`
    );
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
      .limit(300),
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
      detail: "clients.created_at",
    });
    entries.sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
    );
  }

  return entries;
}
