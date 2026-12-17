import { notionHeaders } from "@/lib/notion/pipelineDb";

export type NotionPageBodySections = {
  bodyText: string | null;
  commentsText: string | null;
  addressHint: string | null;
  problems: string | null;
  sideNote: string | null;
  goals: string | null;
  expectations: string | null;
  valueSet: string | null;
  consequences: string | null;
  therapistNotes: string | null;
};

type NotionRich = { plain_text?: string }[];

type NotionBlock = {
  id: string;
  type?: string;
  has_children?: boolean;
  paragraph?: { rich_text?: NotionRich };
  heading_1?: { rich_text?: NotionRich };
  heading_2?: { rich_text?: NotionRich };
  heading_3?: { rich_text?: NotionRich };
  bulleted_list_item?: { rich_text?: NotionRich };
  numbered_list_item?: { rich_text?: NotionRich };
  callout?: { rich_text?: NotionRich };
  quote?: { rich_text?: NotionRich };
  to_do?: { rich_text?: NotionRich };
  toggle?: { rich_text?: NotionRich };
  synced_block?: Record<string, unknown>;
  column_list?: Record<string, unknown>;
  column?: Record<string, unknown>;
};

type FlatLine = { text: string; kind: "heading" | "toggle" | "text" };

const EMPTY: NotionPageBodySections = {
  bodyText: null,
  commentsText: null,
  addressHint: null,
  problems: null,
  sideNote: null,
  goals: null,
  expectations: null,
  valueSet: null,
  consequences: null,
  therapistNotes: null,
};

function plainRichText(rich: NotionRich | undefined): string {
  return (rich ?? []).map((t) => t.plain_text ?? "").join("").trim();
}

function blockText(block: NotionBlock): string {
  const type = block.type ?? "";
  const payload = (block as Record<string, { rich_text?: NotionRich } | undefined>)[
    type
  ];
  return plainRichText(payload?.rich_text);
}

function normalizeHeading(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type SectionKey =
  | "problems"
  | "sideNote"
  | "goals"
  | "expectations"
  | "valueSet"
  | "consequences"
  | "therapistNotes";

function matchSectionKey(title: string): SectionKey | null {
  const n = normalizeHeading(title);
  if (!n) return null;
  if (/^probleme?\b/.test(n) || n === "problem") return "problems";
  if (/^side\s*notes?\b/.test(n) || n === "sidenote" || n === "side note") {
    return "sideNote";
  }
  if (/^(losungen|loesungen)\b/.test(n) || /\bziele?\b/.test(n)) return "goals";
  if (/^erwartungen\b/.test(n)) return "expectations";
  if (/^value\s*set\b/.test(n)) return "valueSet";
  if (/^konsequenzen\b/.test(n)) return "consequences";
  if (/^therapeut\b/.test(n) && !/therapeutin|therapeuten/.test(n)) {
    return "therapistNotes";
  }
  return null;
}

async function fetchChildBlocks(
  blockId: string,
  headers: HeadersInit,
  depth: number
): Promise<NotionBlock[]> {
  if (depth > 6) return [];
  const out: NotionBlock[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 8; page += 1) {
    const url = new URL(`https://api.notion.com/v1/blocks/${blockId}/children`);
    url.searchParams.set("page_size", "100");
    if (cursor) url.searchParams.set("start_cursor", cursor);
    const res = await fetch(url, { headers, cache: "no-store" });
    if (!res.ok) break;
    const json = (await res.json()) as {
      results?: NotionBlock[];
      has_more?: boolean;
      next_cursor?: string | null;
    };
    out.push(...(json.results ?? []));
    if (!json.has_more || !json.next_cursor) break;
    cursor = json.next_cursor;
  }
  return out;
}

async function walkBlocks(
  blocks: NotionBlock[],
  headers: HeadersInit,
  depth: number,
  lines: FlatLine[]
): Promise<void> {
  for (const block of blocks) {
    const type = block.type ?? "";
    const text = blockText(block);

    if (type === "column_list" || type === "column" || type === "synced_block") {
      if (block.has_children) {
        const kids = await fetchChildBlocks(block.id, headers, depth + 1);
        await walkBlocks(kids, headers, depth + 1, lines);
      }
      continue;
    }

    if (type.startsWith("heading_")) {
      if (text) lines.push({ text, kind: "heading" });
      if (block.has_children) {
        const kids = await fetchChildBlocks(block.id, headers, depth + 1);
        await walkBlocks(kids, headers, depth + 1, lines);
      }
      continue;
    }

    if (type === "toggle") {
      if (text) lines.push({ text, kind: "toggle" });
      if (block.has_children) {
        const kids = await fetchChildBlocks(block.id, headers, depth + 1);
        await walkBlocks(kids, headers, depth + 1, lines);
      }
      continue;
    }

    if (text) lines.push({ text, kind: "text" });
    if (block.has_children) {
      const kids = await fetchChildBlocks(block.id, headers, depth + 1);
      await walkBlocks(kids, headers, depth + 1, lines);
    }
  }
}

function isAntwortenMarker(line: FlatLine): boolean {
  const n = normalizeHeading(line.text);
  return /^antworten?\b/.test(n);
}

function isFragenMarker(line: FlatLine): boolean {
  const n = normalizeHeading(line.text);
  return /^fragen?\b/.test(n);
}

function extractSectionContent(lines: FlatLine[], startIdx: number): string {
  const chunk: FlatLine[] = [];
  for (let i = startIdx + 1; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (
      (line.kind === "heading" || line.kind === "toggle") &&
      matchSectionKey(line.text)
    ) {
      break;
    }
    chunk.push(line);
  }

  // Prefer content under "Antworten" (toggle, heading, or plain label)
  const antwortIdx = chunk.findIndex(isAntwortenMarker);
  let usable: FlatLine[];
  if (antwortIdx >= 0) {
    usable = [];
    for (let i = antwortIdx + 1; i < chunk.length; i += 1) {
      const line = chunk[i]!;
      if (isFragenMarker(line)) break;
      if (isAntwortenMarker(line)) continue;
      usable.push(line);
    }
  } else {
    usable = chunk.filter(
      (l) => !isFragenMarker(l) && !isAntwortenMarker(l)
    );
  }

  return usable
    .map((l) => l.text.trim())
    .filter((t) => t && !/^antworten?\b/i.test(t) && !/^fragen?\b/i.test(t))
    .join("\n")
    .trim();
}

function sectionsFromLines(lines: FlatLine[]): Partial<NotionPageBodySections> {
  const out: Partial<NotionPageBodySections> = {};
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    if (line.kind !== "heading" && line.kind !== "toggle") continue;
    const key = matchSectionKey(line.text);
    if (!key) continue;
    const content = extractSectionContent(lines, i);
    if (content) out[key] = content;
  }
  return out;
}

function addressFromBody(bodyText: string): string | null {
  const addr = bodyText.match(
    /(?:adresse|address|wohnsitz)\s*[:\-]?\s*([^\n]{8,120})/i
  );
  if (addr?.[1]) return addr[1].trim();
  const street = bodyText.match(
    /\b([A-ZÄÖÜ][a-zäöüß\-]+(?:str(?:aße|\.)?|weg|platz|allee)\s+\d+[a-zA-Z]?[^\n]{0,40})/
  );
  return street?.[1]?.trim() ?? null;
}

async function fetchCommentsText(
  pageId: string,
  headers: HeadersInit
): Promise<string | null> {
  try {
    const cRes = await fetch(
      `https://api.notion.com/v1/comments?block_id=${encodeURIComponent(pageId)}`,
      { headers, cache: "no-store" }
    );
    if (!cRes.ok) return null;
    const cJson = (await cRes.json()) as {
      results?: {
        rich_text?: NotionRich;
        created_by?: { name?: string | null };
      }[];
    };
    const lines = (cJson.results ?? [])
      .map((c) => {
        const t = plainRichText(c.rich_text);
        if (!t) return "";
        const who = c.created_by?.name?.trim();
        return who ? `${who}: ${t}` : t;
      })
      .filter(Boolean);
    return lines.length ? lines.join("\n") : null;
  } catch {
    return null;
  }
}

/** Full Notion page body → Akte sections (Probleme, Side Notes, …). Best-effort. */
export async function fetchNotionPageBodySections(
  pageId: string
): Promise<NotionPageBodySections> {
  const token = process.env.NOTION_ACCESS_TOKEN?.trim();
  if (!token) return EMPTY;
  const headers = notionHeaders(token);

  try {
    const root = await fetchChildBlocks(pageId, headers, 0);
    const lines: FlatLine[] = [];
    await walkBlocks(root, headers, 0, lines);

    const bodyText =
      lines
        .map((l) => l.text.trim())
        .filter(Boolean)
        .join("\n")
        .trim() || null;

    const sections = sectionsFromLines(lines);
    const commentsText = await fetchCommentsText(pageId, headers);
    const sideNote =
      sections.sideNote ||
      commentsText ||
      null;

    return {
      bodyText,
      commentsText,
      addressHint: bodyText ? addressFromBody(bodyText) : null,
      problems: sections.problems ?? null,
      sideNote,
      goals: sections.goals ?? null,
      expectations: sections.expectations ?? null,
      valueSet: sections.valueSet ?? null,
      consequences: sections.consequences ?? null,
      therapistNotes: sections.therapistNotes ?? null,
    };
  } catch {
    return EMPTY;
  }
}
