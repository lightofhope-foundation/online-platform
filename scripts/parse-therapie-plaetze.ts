/**
 * Parse Milanote Therapie-Plätze markdown → knowledge JSON snapshot.
 *
 * Usage:
 *   npx tsx scripts/parse-therapie-plaetze.ts ../loh-team/therapeuten/Therapie-Plätze-261122_1744.md
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";

const SKIP_SECTION =
  /^(therapie-plätze|bereits voll|test|muster|table element)$/i;

const NOTE_ONLY_H2 =
  /^(härtegrad|bitte |am besten|nachmittags|nur frauen|haut rein|keine )/i;

type SnapClient = { name: string; inactive_or_paused: boolean; raw: string };
type SnapTherapist = {
  therapist: string;
  capacity_note: string | null;
  capacity: number | null;
  notes: string[];
  clients: SnapClient[];
  section: string;
};

function cleanTherapistTitle(raw: string): string {
  return raw
    .replace(/\*\*/g, "")
    .replace(/\s*[-–—]\s*\d+\s*plätze.*$/i, "")
    .replace(/\s*\d+\s*plätze.*$/i, "")
    .replace(/\s*ab\s+härtegrad.*$/i, "")
    .trim();
}

function parseCapacity(text: string): number | null {
  const m = text.replace(/\*\*/g, "").match(/(\d+)\s*plätze/i);
  return m ? Number(m[1]) : null;
}

function parseClientLine(line: string): SnapClient | null {
  const m = line.match(/^\s*\d+\.\s*(.+)$/);
  if (!m) return null;
  const raw = m[1].trim().replace(/\u00a0/g, " ").replace(/\s+/g, " ");
  if (!raw || raw === "-" || /^table element/i.test(raw)) return null;
  const inactive = /^\(.*\)$/.test(raw);
  const name = raw.replace(/^\(|\)$/g, "").trim();
  if (!name || name.length < 2) return null;
  return { name, inactive_or_paused: inactive, raw };
}

function parseTherapiePlaetzeMd(md: string, source: string): {
  source: string;
  snapshot: string;
  therapist_count: number;
  total_named_clients: number;
  therapists: SnapTherapist[];
} {
  const lines = md.split(/\r?\n/);
  const therapists: SnapTherapist[] = [];
  let section = "open";
  let current: SnapTherapist | null = null;

  const flush = () => {
    if (current && current.therapist && !SKIP_SECTION.test(current.therapist)) {
      therapists.push(current);
    }
    current = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1) {
      const title = h1[1].replace(/\*\*/g, "").trim();
      if (/bereits voll/i.test(title)) section = "bereits voll";
      else if (/^test$/i.test(title)) section = "test";
      else if (/therapie-plätze/i.test(title)) section = "open";
      continue;
    }

    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      const rawTitle = h2[1].trim();
      const plain = rawTitle.replace(/\*\*/g, "").trim();

      // Pure capacity line: "## 21 Plätze" / "## **22 Plätze**"
      const capacityOnly = /^\**\s*\d+\s*plätze\s*\**$/i.test(plain);
      // Named therapist with capacity: "## Nathalie - 8 Plätze ..."
      const namedWithCapacity = /^[A-Za-zÄÖÜäöüßÖ][\wÄÖÜäöüß.\-]*(?:\s+[A-Za-zÄÖÜäöüßÖ][\wÄÖÜäöüß.\-]*)*\s*[-–—]/.test(
        plain
      );
      const noteOnly =
        NOTE_ONLY_H2.test(plain) ||
        (capacityOnly && !namedWithCapacity);

      if (current && noteOnly) {
        const cap = parseCapacity(plain);
        if (cap != null) {
          current.capacity = cap;
          current.capacity_note = plain;
        } else if (plain && !/^\d+\./.test(plain)) {
          current.notes.push(plain);
        }
        continue;
      }

      // Retreats block under Mert (or previous open therapist)
      if (/^voll\s*\(/i.test(plain) || /^voll \(retreats\)$/i.test(plain)) {
        if (current) {
          current.notes.push(plain);
          continue;
        }
        section = "voll";
        continue;
      }

      if (SKIP_SECTION.test(plain)) {
        flush();
        continue;
      }

      flush();
      const name = cleanTherapistTitle(plain) || plain;
      current = {
        therapist: name,
        capacity_note: parseCapacity(plain) != null ? plain.replace(/\*\*/g, "") : null,
        capacity: parseCapacity(plain),
        notes: [],
        clients: [],
        section,
      };
      continue;
    }

    if (!current) continue;

    // Free-text notes between heading and list
    if (!/^\s*\d+\./.test(line) && line.trim() && !line.startsWith("#")) {
      const t = line.trim().replace(/\u00a0/g, " ");
      if (
        t.length > 3 &&
        !/^[-–—]+$/.test(t) &&
        !current.notes.includes(t) &&
        current.clients.length === 0
      ) {
        current.notes.push(t);
      }
    }

    const client = parseClientLine(line);
    if (client) current.clients.push(client);
  }
  flush();

  // Dedupe by therapist name (keep last = usually after "Test" re-listing)
  const byName = new Map<string, SnapTherapist>();
  for (const t of therapists) {
    const key = t.therapist.toLowerCase();
    const prev = byName.get(key);
    if (!prev || t.clients.length >= prev.clients.length) {
      byName.set(key, t);
    }
  }
  const deduped = [...byName.values()];

  return {
    source,
    snapshot: basename(source),
    therapist_count: deduped.length,
    total_named_clients: deduped.reduce((n, t) => n + t.clients.length, 0),
    therapists: deduped,
  };
}

function main() {
  const input = resolve(
    process.argv[2] ||
      "../loh-team/therapeuten/Therapie-Plätze-261122_1744.md"
  );
  const md = readFileSync(input, "utf8");
  const snap = parseTherapiePlaetzeMd(md, input);
  const outJson = resolve(
    __dirname,
    "../../knowledge/milanote-therapie-plaetze-2026-11-22.json"
  );
  const outMd = resolve(
    __dirname,
    "../../knowledge/milanote-therapie-plaetze-2026-11-22.md"
  );
  writeFileSync(outJson, JSON.stringify(snap, null, 2), "utf8");

  const lines = [
    `# Milanote Therapie-Plätze — Snapshot 22.11.2026`,
    ``,
    `Quelle: \`${basename(input)}\``,
    ``,
    `| Therapeut | Plätze | Klienten | Section |`,
    `|---|---:|---:|---|`,
    ...snap.therapists.map(
      (t) =>
        `| ${t.therapist} | ${t.capacity ?? "—"} | ${t.clients.length} | ${t.section} |`
    ),
    ``,
    `Gesamt benannte Klienten: **${snap.total_named_clients}**`,
  ];
  writeFileSync(outMd, lines.join("\n"), "utf8");

  console.log(
    JSON.stringify(
      {
        outJson,
        therapist_count: snap.therapist_count,
        total_named_clients: snap.total_named_clients,
        therapists: snap.therapists.map((t) => ({
          name: t.therapist,
          clients: t.clients.length,
          capacity: t.capacity,
          section: t.section,
        })),
      },
      null,
      2
    )
  );
}

main();
