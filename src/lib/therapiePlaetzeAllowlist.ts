import allowlistJson from "@/data/therapiePlaetzeAllowlist.json";
import { normalizePersonKey } from "@/lib/parseLeadVaultMd";

type Allowlist = Record<string, string[]>;

const RAW = allowlistJson as Allowlist;

function therapistKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ä/g, "ae")
    .split(/\s+/)[0]
    .trim();
}

function nameKeyFromFull(full: string): string {
  const parts = full.trim().split(/\s+/);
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

/** True if client is listed under this therapist on Therapie-Plätze 22.11. */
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

export function therapiePlaetzeNameKeys(): Set<string> {
  return ALL;
}
