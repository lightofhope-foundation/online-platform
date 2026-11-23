/**
 * Parse Therapie-Plätze MD → allowlist JSON (+ on-hold names).
 *
 *   npx tsx scripts/build-therapie-plaetze-allowlist.ts
 */
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";

const MD = resolve(
  process.cwd(),
  "../loh-team/therapeuten/Therapie-Plätze-261123_1659.md"
);
const OUT = resolve(process.cwd(), "src/data/therapiePlaetzeAllowlist.json");
const OUT_META = resolve(
  process.cwd(),
  "src/data/therapiePlaetzeMeta.json"
);

const THERAPIST_HEADERS = [
  "Ömer",
  "Omer",
  "Marla",
  "Soliyana",
  "Kevin",
  "Sandra",
  "Boris",
  "Nathalie",
  "Klaudija",
  "Enisa",
  "Mert",
  "Julie",
];

function therapistKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ä/g, "ae")
    .split(/\s+/)[0]!
    .replace(/[^a-z]/g, "");
}

function main() {
  const md = readFileSync(MD, "utf8");
  const lines = md.split(/\r?\n/);

  const byTherapist: Record<string, string[]> = {};
  const onHold: string[] = [];
  let current: string | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    const h2 = line.match(/^##\s+\**\s*(.+?)\s*\**$/);
    if (h2) {
      let title = h2[1]!.replace(/\s*-\s*.*$/, "").trim();
      // "Nathalie -  8 Plätze..." already stripped by replace
      title = title.replace(/\*+/g, "").trim();
      const match = THERAPIST_HEADERS.find(
        (t) =>
          title.toLowerCase().startsWith(t.toLowerCase()) ||
          title.toLowerCase() === t.toLowerCase()
      );
      if (match) {
        current = therapistKey(match === "Omer" ? "Ömer" : match);
        if (!byTherapist[current]) byTherapist[current] = [];
      } else if (
        /plätze|voll|retreat|härte|test|bereits|nachmittag/i.test(title)
      ) {
        // keep current therapist under subsections like "Voll (Retreats)"
      } else {
        current = null;
      }
      continue;
    }

    const item = line.match(/^\d+\.\s*(.+)$/);
    if (!item || !current) continue;
    let name = item[1]!.trim();
    if (!name || name === "—" || name === "-") continue;
    const held = /^\(.*\)$/.test(name);
    if (held) {
      name = name.slice(1, -1).trim();
      if (name && !onHold.includes(name)) onHold.push(name);
    }
    if (!byTherapist[current]!.includes(name)) {
      byTherapist[current]!.push(name);
    }
  }

  writeFileSync(OUT, JSON.stringify(byTherapist, null, 2) + "\n", "utf8");
  writeFileSync(
    OUT_META,
    JSON.stringify(
      {
        source: "Therapie-Plätze-261123_1659.md",
        generatedAt: new Date().toISOString(),
        onHold,
        counts: Object.fromEntries(
          Object.entries(byTherapist).map(([k, v]) => [k, v.length])
        ),
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  console.log("Wrote", OUT);
  console.log("Counts", Object.fromEntries(Object.entries(byTherapist).map(([k,v])=>[k,v.length])));
  console.log("On hold", onHold.length, onHold);
}

main();
