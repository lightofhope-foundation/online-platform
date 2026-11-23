/**
 * Nutzer-ID (client_id) format: BB + II + II + SSS (9 chars, lowercase in URLs)
 * BB = batch 01–99 (999 users per batch, then batch increments)
 * II = first two letters of first name (a–z)
 * II = first two letters of surname
 * SSS = sequence 001–999 within batch
 * Example: 01angr001 → Andreas Gretzinger, first user in batch 01
 *
 * German umlauts (ö/ä/ü) may appear in generated IDs — always NFC-normalize
 * before compare/lookup, and encodeURIComponent for hrefs.
 */

/** NFC so ö in URL and DB match (avoids 404 on 01bivö137). */
export function normalizeClientIdForUrl(clientId: string): string {
  try {
    return decodeURIComponent(clientId).trim().normalize("NFC").toLowerCase();
  } catch {
    return clientId.trim().normalize("NFC").toLowerCase();
  }
}

/** Lookup variants for Postgres equality (NFC vs NFD umlauts). */
export function clientIdLookupVariants(clientId: string): string[] {
  const nfc = normalizeClientIdForUrl(clientId);
  const nfd = nfc.normalize("NFD");
  return [...new Set([nfc, nfd, nfc.toLowerCase(), nfd.toLowerCase()])];
}

/** Safe path segment for /users/[slug] etc. */
export function encodeClientIdForUrl(clientId: string): string {
  return encodeURIComponent(normalizeClientIdForUrl(clientId));
}

export function namePartTwoLetters(value: string | null | undefined): string {
  const normalized = (value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^a-zäöüß]/gi, "")
    .slice(0, 2);
  return (normalized + "xx").slice(0, 2);
}

export function buildClientIdParts(
  batchNum: number,
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  seqNum: number
): string {
  const batch = String(batchNum).padStart(2, "0");
  const seq = String(seqNum).padStart(3, "0");
  const first = namePartTwoLetters(firstName);
  const last = namePartTwoLetters(lastName);
  return `${batch}${first}${last}${seq}`.toLowerCase().normalize("NFC");
}

export function isValidClientIdFormat(clientId: string): boolean {
  const id = normalizeClientIdForUrl(clientId);
  // Allow Unicode letters (e.g. ö in generated IDs from German names)
  return /^[0-9]{2}\p{L}{4}[0-9]{3}$/iu.test(id);
}

/** German 24h display for unlock dates etc. */
export function formatGermanDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  const d = date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Berlin",
  });
  const t = date.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Berlin",
  });
  return `${d} - ${t}`;
}

/** Unlock schedule label, e.g. 01.06.2026 - 10:00 Uhr */
export function formatGermanUnlockAt(iso: string | Date | null | undefined): string {
  const formatted = formatGermanDateTime(iso);
  return formatted === "—" ? formatted : `${formatted} Uhr`;
}
