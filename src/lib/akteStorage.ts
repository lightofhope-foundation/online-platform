/** Bunny Storage paths for Klientenakte attachments (hauptdrive zone). */

const STORAGE_ROOT = "Online-Plattform/akten";

function cleanNamePart(value: string): string {
  return value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9äöüÄÖÜß\-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Folder: Vorname-Nachname-ClientID
 * e.g. Abeline-Lingner-01abli108
 */
export function buildAkteClientFolderSlug(opts: {
  clientName: string;
  clientId: string;
}): string {
  const parts = opts.clientName.trim().split(/\s+/).filter(Boolean);
  const first = cleanNamePart(parts[0] ?? "Klient") || "Klient";
  const last =
    cleanNamePart(parts.length > 1 ? parts.slice(1).join("-") : "X") || "X";
  const id = cleanNamePart(opts.clientId) || "id";
  return `${first}-${last}-${id}`;
}

export function buildAkteAttachmentStoragePath(opts: {
  clientName: string;
  clientId: string;
  fileName: string;
}): { folderSlug: string; storagePath: string; fileName: string } {
  const folderSlug = buildAkteClientFolderSlug(opts);
  const raw = opts.fileName.trim() || "datei.bin";
  const safe = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._\-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  const stamp = Date.now().toString(36);
  const fileName = `${stamp}-${safe || "datei.bin"}`;
  const storagePath = `${STORAGE_ROOT}/${folderSlug}/${fileName}`;
  return { folderSlug, storagePath, fileName };
}
