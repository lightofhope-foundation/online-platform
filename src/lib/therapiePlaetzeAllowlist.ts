import allowlistJson from "@/data/therapiePlaetzeAllowlist.json";
import metaJson from "@/data/therapiePlaetzeMeta.json";
import { normalizePersonKey } from "@/lib/parseLeadVaultMd";

type Allowlist = Record<string, string[]>;

const RAW = allowlistJson as Allowlist;
const ON_HOLD_NAMES = new Set(
  ((metaJson as { onHold?: string[] }).onHold ?? []).map((n) =>
    nameKeyFromFull(n)
  )
);

function therapistKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ä/g, "ae")
    .split(/\s+/)[0]!
    .replace(/[^a-z]/g, "")
    .trim();
}

function nameKeyFromFull(full: string): string {
  const clean = full.replace(/^\(|\)$/g, "").trim();
  const parts = clean.split(/\s+/);
  return normalizePersonKey(parts[0] ?? "", parts.slice(1).join(" "));
}

const BY_THERAPIST = new Map<string, Set<string>>();
const ALL = new Set<string>();

for (const [therapist, names] of Object.entries(RAW)) {
  const set = new Set<string>();
  for (const n of names) {
    const key = nameKeyFromFull(n);
    if (!key) continue;
    set.add(key);
    ALL.add(key);
  }
  BY_THERAPIST.set(therapistKey(therapist), set);
}

/** Softlaunch: nur Klienten aus aktueller Therapie-Plätze-Liste. */
export function isOnTherapiePlaetzeForTherapist(
  therapistFirstName: string | null | undefined,
  clientFirstName: string | null | undefined,
  clientLastName: string | null | undefined,
  displayAlias?: string | null
): boolean {
  if (ALL.size === 0) return true;
  const key = normalizePersonKey(clientFirstName ?? "", clientLastName ?? "");
  const aliasKey = displayAlias ? nameKeyFromFull(displayAlias) : "";
  const tk = therapistKey(therapistFirstName ?? "");
  const allowed = BY_THERAPIST.get(tk);
  if (!allowed || allowed.size === 0) {
    return ALL.has(key) || (aliasKey ? ALL.has(aliasKey) : false);
  }
  return allowed.has(key) || (aliasKey ? allowed.has(aliasKey) : false);
}

export function isOnAnyTherapiePlaetze(
  clientFirstName: string | null | undefined,
  clientLastName: string | null | undefined,
  displayAlias?: string | null
): boolean {
  const key = normalizePersonKey(clientFirstName ?? "", clientLastName ?? "");
  const aliasKey = displayAlias ? nameKeyFromFull(displayAlias) : "";
  return ALL.has(key) || (aliasKey ? ALL.has(aliasKey) : false);
}

export function isPlaetzeOnHoldName(
  clientFirstName: string | null | undefined,
  clientLastName: string | null | undefined,
  displayAlias?: string | null
): boolean {
  const key = normalizePersonKey(clientFirstName ?? "", clientLastName ?? "");
  const aliasKey = displayAlias ? nameKeyFromFull(displayAlias) : "";
  return ON_HOLD_NAMES.has(key) || (aliasKey ? ON_HOLD_NAMES.has(aliasKey) : false);
}

export function therapiePlaetzeNameKeys(): Set<string> {
  return ALL;
}

export function formatClientNameWithHold(
  name: string,
  onHold: boolean
): string {
  const clean = name.replace(/^\(|\)$/g, "").trim();
  return onHold ? `(${clean})` : clean;
}
