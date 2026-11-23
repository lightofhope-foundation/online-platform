/**
 * Display names from Notion people / emails like hana.moussa → Hana Moussa.
 * Prefer a full human name when Notion already provides one.
 */

function titleCaseWord(w: string): string {
  if (!w) return w;
  // Keep particles short
  const lower = w.toLowerCase();
  if (["von", "van", "de", "da", "di", "del", "der", "la", "le"].includes(lower)) {
    return lower;
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** hana.moussa / hana_moussa / hana-moussa → Hana Moussa */
export function expandDottedHandle(raw: string): string {
  const s = raw.trim();
  if (!s) return s;
  if (/\s/.test(s)) {
    // Already spaced — title-case words lightly
    return s
      .split(/\s+/)
      .map(titleCaseWord)
      .join(" ");
  }
  if (s.includes("@")) {
    const local = s.split("@")[0] ?? s;
    return expandDottedHandle(local);
  }
  if (/[._-]/.test(s)) {
    return s
      .split(/[._-]+/)
      .filter(Boolean)
      .map(titleCaseWord)
      .join(" ");
  }
  return titleCaseWord(s);
}

/**
 * Best display name: prefer full Notion people name, else expand handle.
 * For multi-person strings ("A, B") expand each.
 */
export function formatStaffDisplayName(raw: string | null | undefined): string {
  if (!raw?.trim()) return "";
  return raw
    .split(",")
    .map((part) => expandDottedHandle(part.trim()))
    .filter(Boolean)
    .join(", ");
}
