/**
 * Notion Lead-Quellen → LOH Mirror (read-only).
 * Softlaunch: aktive Setter-DBs mit RP-Checkbox (nicht Quartals-Archive).
 */

/** @deprecated Prefer NOTION_RP_SOURCE_DATABASES — kept for older imports. */
export const NOTION_PIPELINE_DATABASE_ID =
  "5d695061-a44b-4245-9095-7f80ddabb943";

/** Softlaunch ad/lead channel for EG filters (colors in UI). */
export type NotionLeadChannel = "bark" | "google" | "meta";

/** Active Notion DBs that create LOH leads when RP is paid. */
export const NOTION_RP_SOURCE_DATABASES: {
  id: string;
  label: string;
  channel: NotionLeadChannel;
}[] = [
  {
    id: "5d695061-a44b-4245-9095-7f80ddabb943",
    label: "Pipeline in der aktuell gearbeitet wird",
    channel: "bark",
  },
  {
    id: "9a58dde6-efe8-83a7-9214-0194ded21d97",
    label: "Google Ads",
    channel: "google",
  },
  {
    id: "3208dde6-efe8-805f-8370-c2f7ba664f2e",
    label: "Meta",
    channel: "meta",
  },
];

export function channelFromNotionSourceDb(
  databaseId: string | null | undefined
): NotionLeadChannel {
  const hit = NOTION_RP_SOURCE_DATABASES.find((d) => d.id === databaseId);
  return hit?.channel ?? "bark";
}

export const LEAD_CHANNEL_META: Record<
  NotionLeadChannel,
  { label: string; color: string; bg: string; border: string }
> = {
  google: {
    label: "Google",
    color: "#63eca9",
    bg: "rgba(99,236,169,0.14)",
    border: "rgba(99,236,169,0.45)",
  },
  meta: {
    label: "Meta",
    color: "#38bdf8",
    bg: "rgba(56,189,248,0.14)",
    border: "rgba(56,189,248,0.45)",
  },
  bark: {
    label: "Bark",
    color: "#f5f5f5",
    bg: "rgba(255,255,255,0.08)",
    border: "rgba(255,255,255,0.35)",
  },
};

export const NOTION_VERSION = "2022-06-28";

/** Setter-Board column order (Status property). */
export const PIPELINE_STATUS_COLUMN_ORDER = [
  "Neuer Kontakt",
  "Kontaktiert",
  "nicht erreicht",
  "1st Reminder",
  "2nd Reminder",
  "3rd Reminder",
  "antwortet/in Bearbeitung",
  "Set terminiert",
  "Setting terminiert",
  "🕭 !!!",
  "Terminiert EG",
  "Warteliste",
  "WartelisteEG",
  "⚠️ KRISE",
  "Rückruf gewünscht",
  "Terminlink gesendet",
  "EG Nachfrage",
  "Bedenkzeit",
  "Commited!",
  "Lost Set",
  "Lost EG",
];

export type NotionProp = {
  type?: string;
  title?: { plain_text?: string }[];
  rich_text?: { plain_text?: string }[];
  select?: { name?: string } | null;
  status?: { name?: string } | null;
  multi_select?: { name?: string }[];
  checkbox?: boolean;
  number?: number | null;
  url?: string | null;
  email?: string | null;
  phone_number?: string | null;
  date?: { start?: string | null; end?: string | null } | null;
  people?: { name?: string | null }[];
  files?: {
    name?: string;
    type?: string;
    file?: { url?: string };
    external?: { url?: string };
  }[];
  formula?: {
    type?: string;
    string?: string | null;
    number?: number | null;
    boolean?: boolean | null;
    date?: { start?: string | null } | null;
  };
  relation?: { id?: string }[];
  rollup?: { type?: string; number?: number | null; array?: unknown[] };
  created_time?: string;
  last_edited_time?: string;
  created_by?: { name?: string | null };
  last_edited_by?: { name?: string | null };
};

export type PipelineContactMapped = {
  notion_page_id: string;
  name: string;
  status: string | null;
  status_set: string | null;
  status_eg: string | null;
  setter_names: string | null;
  eg_names: string | null;
  therapeut_notion: string | null;
  rp: boolean | null;
  rp_select: string | null;
  terminated_at: string | null;
  email: string | null;
  phone: string | null;
  therapieart: string | null;
  infotext: string | null;
  credits: number | null;
  notion_url: string | null;
  raw_properties: Record<string, unknown>;
  notion_last_edited: string | null;
  notion_created_at: string | null;
  archived: boolean;
  /** bark | google | meta */
  source_channel: NotionLeadChannel;
};

export type PipelineBoardLead = {
  id: string;
  name: string;
  status: string | null;
  statusSet: string | null;
  statusEg: string | null;
  setter: string | null;
  eg: string | null;
  therapist: string | null;
  rp: boolean | null;
  rpSelect: string | null;
  terminatedAt: string | null;
  lastEdited: string | null;
  url: string | null;
  email: string | null;
  phone: string | null;
  therapieart: string | null;
  infotext: string | null;
  credits: number | null;
  lohUserId: string | null;
  isClient: boolean;
  clientProvisionError: string | null;
};

export type PipelineLeadField = { key: string; value: string };

export type PipelineBoardLeadDetail = PipelineBoardLead & {
  fields: PipelineLeadField[];
  createdTime: string | null;
  syncedAt: string | null;
};

function plainText(chunks: { plain_text?: string }[] | undefined): string {
  return (chunks ?? []).map((x) => x.plain_text ?? "").join("").trim();
}

export function plainTitle(props: Record<string, NotionProp>): string {
  for (const p of Object.values(props)) {
    if (p?.type === "title") {
      const t = plainText(p.title);
      if (t) return t;
    }
  }
  return "(ohne Titel)";
}

function peopleNames(prop: NotionProp | undefined): string | null {
  if (!prop || prop.type !== "people") return null;
  const names = (prop.people ?? [])
    .map((p) => (p.name ?? "").trim())
    .filter(Boolean);
  return names.length ? names.join(", ") : null;
}

function statusName(prop: NotionProp | undefined): string | null {
  if (!prop) return null;
  if (prop.type === "status") return prop.status?.name ?? null;
  if (prop.type === "select") return prop.select?.name ?? null;
  return null;
}

function formatPropValue(prop: NotionProp | undefined): string | null {
  if (!prop?.type) return null;
  switch (prop.type) {
    case "title":
      return plainText(prop.title) || null;
    case "rich_text":
      return plainText(prop.rich_text) || null;
    case "select":
      return prop.select?.name ?? null;
    case "status":
      return prop.status?.name ?? null;
    case "multi_select": {
      const names = (prop.multi_select ?? []).map((x) => x.name).filter(Boolean);
      return names.length ? names.join(", ") : null;
    }
    case "people":
      return peopleNames(prop);
    case "checkbox":
      return prop.checkbox ? "Ja" : "Nein";
    case "number":
      return prop.number == null ? null : String(prop.number);
    case "url":
      return prop.url?.trim() || null;
    case "email":
      return prop.email?.trim() || null;
    case "phone_number":
      return prop.phone_number?.trim() || null;
    case "date":
      if (!prop.date?.start) return null;
      return prop.date.end
        ? `${prop.date.start} – ${prop.date.end}`
        : prop.date.start;
    case "created_time":
      return prop.created_time ?? null;
    case "last_edited_time":
      return prop.last_edited_time ?? null;
    case "created_by":
      return prop.created_by?.name ?? null;
    case "last_edited_by":
      return prop.last_edited_by?.name ?? null;
    default:
      return null;
  }
}

export function mapAllPipelineFields(
  props: Record<string, NotionProp>
): PipelineLeadField[] {
  const fields: PipelineLeadField[] = [];
  for (const [key, prop] of Object.entries(props)) {
    const value = formatPropValue(prop);
    if (value == null || value === "") continue;
    fields.push({ key: key || "Name", value });
  }
  fields.sort((a, b) => a.key.localeCompare(b.key, "de"));
  return fields;
}

function serializeRaw(props: Record<string, NotionProp>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, prop] of Object.entries(props)) {
    const value = formatPropValue(prop);
    if (value == null || value === "") continue;
    out[key || "Name"] = value;
  }
  return out;
}

/** Bark/Zapier often duplicates the "Additional details" paragraph. */
function dedupeBarkInfotext(raw: string | null): string | null {
  if (!raw?.trim()) return null;
  let text = raw.trim();
  const re = /\nAdditional [Dd]etails:?\s*\n/g;
  const parts = text.split(re);
  if (parts.length >= 3) {
    text = [parts[0], parts[1]].join("\nAdditional details\n").trim();
  } else if (parts.length === 2) {
    const detail = parts[1].trim();
    // Identical details pasted twice without second marker
    const half = Math.floor(detail.length / 2);
    if (half > 40 && detail.slice(0, half).trim() === detail.slice(half).trim()) {
      text = `${parts[0].trim()}\nAdditional details\n${detail.slice(0, half).trim()}`;
    }
  }
  return text;
}

/** RP bezahlt = Checkbox RP ODER Select „RP.“ Yes/Ja/bezahlt. */
export function isNotionRpPaid(
  rp: boolean | null | undefined,
  rpSelect: string | null | undefined
): boolean {
  if (rp === true) return true;
  const s = (rpSelect ?? "").trim();
  return /^(yes|ja|bezahlt)$/i.test(s);
}

export function mapNotionPageToContact(
  page: {
    id: string;
    url?: string;
    archived?: boolean;
    created_time?: string;
    last_edited_time?: string;
    properties?: Record<string, NotionProp>;
  },
  channel: NotionLeadChannel = "bark"
): PipelineContactMapped {
  const props = page.properties ?? {};
  const therapieartProp = props.Therapieart;
  const infotextProp = props.Infotext;
  const creditsProp = props.Credits;
  const rpCheckbox =
    props.RP?.type === "checkbox" ? Boolean(props.RP.checkbox) : null;
  const rpSelect =
    props["RP."]?.type === "select" ? props["RP."].select?.name ?? null : null;

  // Google Ads / Meta often use Fragebogen-Selects instead of Infotext
  const fragebogenBits = [
    props.Erhoffe?.type === "select" ? props.Erhoffe.select?.name : null,
    props.Belastung?.type === "select" ? props.Belastung.select?.name : null,
    props.Veraenderung?.type === "select"
      ? props.Veraenderung.select?.name
      : null,
    props.Offenheit?.type === "select" ? props.Offenheit.select?.name : null,
    props.Beschreibung?.type === "rich_text"
      ? plainText(props.Beschreibung.rich_text)
      : null,
  ].filter((x): x is string => Boolean(x?.trim()));

  const infotextFromProp =
    infotextProp?.type === "rich_text"
      ? dedupeBarkInfotext(plainText(infotextProp.rich_text) || null)
      : null;

  return {
    notion_page_id: page.id,
    name: plainTitle(props),
    status: statusName(props.Status),
    status_set: statusName(props["Status SET"]),
    status_eg: statusName(props["Status EG"]),
    setter_names: peopleNames(props.Setter),
    eg_names: peopleNames(props.EG),
    therapeut_notion:
      props.Therapeut?.type === "select"
        ? props.Therapeut.select?.name ?? null
        : null,
    // Mirror: effective paid also when only Select „RP.“ = Yes
    rp: isNotionRpPaid(rpCheckbox, rpSelect) ? true : rpCheckbox,
    rp_select: rpSelect,
    terminated_at:
      props.Terminiert?.type === "date"
        ? props.Terminiert.date?.start ?? null
        : null,
    email:
      props.Email?.type === "email" ? props.Email.email?.trim() || null : null,
    phone:
      props.Telefon?.type === "phone_number"
        ? props.Telefon.phone_number?.trim() || null
        : props.phone_number?.type === "phone_number"
          ? props.phone_number.phone_number?.trim() || null
          : null,
    therapieart:
      therapieartProp?.type === "rich_text"
        ? plainText(therapieartProp.rich_text) || null
        : therapieartProp?.type === "select"
          ? therapieartProp.select?.name ?? null
          : null,
    infotext:
      infotextFromProp ||
      (fragebogenBits.length ? fragebogenBits.join("\n") : null),
    credits:
      creditsProp?.type === "number" && creditsProp.number != null
        ? Number(creditsProp.number)
        : null,
    notion_url: page.url ?? null,
    raw_properties: serializeRaw(props),
    notion_last_edited: page.last_edited_time ?? null,
    notion_created_at: page.created_time ?? null,
    archived: Boolean(page.archived),
    source_channel: channel,
  };
}

export function notionHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json",
  };
}

export function pipelineContactDetailPath(id: string): string {
  return `/setter/pipeline/${encodeURIComponent(id)}`;
}
