import type { TherapySessionRow } from "@/lib/therapySessions";

/** Root under Bunny Storage zone — therapist folder is created implicitly on first PUT. */
const STORAGE_ROOT = "Online-Plattform/sitzungsaufnahmen";

type SessionPathBits = Pick<
  TherapySessionRow,
  "id" | "session_number" | "is_special" | "path_order"
>;

function sortByPathOrder<T extends { path_order: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.path_order - b.path_order);
}

function slugPart(value: string | null | undefined): string {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Therapist folder under sitzungsaufnahmen — e.g. `boris`.
 * Prefer first name (LOH convention); fall back to first-last or short user id.
 * Bunny creates the folder automatically on first upload PUT.
 */
export function buildTherapistRecordingFolderSlug(opts: {
  firstName?: string | null;
  lastName?: string | null;
  therapistUserId?: string | null;
}): string {
  const first = slugPart(opts.firstName);
  if (first) return first;
  const last = slugPart(opts.lastName);
  if (last) return last;
  const id = slugPart(opts.therapistUserId)?.slice(0, 8);
  return id ? `therapeut-${id}` : "therapeut";
}

/** Folder: vorname-nachname-klientenid */
export function buildClientRecordingFolderSlug(opts: {
  firstName?: string | null;
  lastName?: string | null;
  clientId: string;
}): string {
  const first = slugPart(opts.firstName) || "klient";
  const last = slugPart(opts.lastName) || "x";
  const id = slugPart(opts.clientId) || "id";
  return `${first}-${last}-${id}`;
}

/**
 * Client-facing ordinal: `1` (standard) or `1.1` / `3.2` (Notsitzung after Sitzung N).
 * Never uses the word „Notsitzung“ — path index only.
 */
export function buildClientSessionOrdinal(
  session: SessionPathBits,
  allSessions: SessionPathBits[]
): string {
  if (!session.is_special) {
    return String(session.session_number);
  }

  const ordered = sortByPathOrder(allSessions);
  const idx = ordered.findIndex((s) => s.id === session.id);
  let prevStandard = 0;
  let specialIndex = 0;
  for (let i = 0; i <= idx; i++) {
    const row = ordered[i];
    if (!row) continue;
    if (!row.is_special) {
      prevStandard = row.session_number;
      specialIndex = 0;
    } else if (i === idx) {
      specialIndex += 1;
    } else if (prevStandard > 0) {
      specialIndex += 1;
    }
  }
  const n = prevStandard > 0 ? prevStandard : 0;
  const sub = specialIndex > 0 ? specialIndex : 1;
  return `${n}.${sub}`;
}

/**
 * Standard: `1-sitzung`
 * Notsitzung after Sitzung N: `1.1-notsitzung`, `1.2-notsitzung`, …
 */
export function buildSessionRecordingFileBase(
  session: SessionPathBits,
  allSessions: SessionPathBits[]
): string {
  if (!session.is_special) {
    return `${session.session_number}-sitzung`;
  }
  return `${buildClientSessionOrdinal(session, allSessions)}-notsitzung`;
}

export function buildSessionRecordingStoragePath(opts: {
  therapistFirstName?: string | null;
  therapistLastName?: string | null;
  therapistUserId?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  clientId: string;
  session: SessionPathBits;
  allSessions: SessionPathBits[];
  extension: string;
}): {
  therapistSlug: string;
  folderSlug: string;
  fileBase: string;
  storagePath: string;
} {
  const therapistSlug = buildTherapistRecordingFolderSlug({
    firstName: opts.therapistFirstName,
    lastName: opts.therapistLastName,
    therapistUserId: opts.therapistUserId,
  });
  const folderSlug = buildClientRecordingFolderSlug(opts);
  const fileBase = buildSessionRecordingFileBase(opts.session, opts.allSessions);
  const ext = opts.extension.replace(/^\./, "").toLowerCase() || "mp4";
  const storagePath = `${STORAGE_ROOT}/${therapistSlug}/${folderSlug}/${fileBase}.${ext}`;
  return { therapistSlug, folderSlug, fileBase, storagePath };
}

export function isStorageRecordingRef(ref: string | null | undefined): boolean {
  if (!ref) return false;
  const t = ref.trim();
  return (
    t.startsWith("http://") ||
    t.startsWith("https://") ||
    t.includes("/") ||
    t.startsWith("storage:")
  );
}

export function resolveRecordingPublicUrl(ref: string): string {
  const t = ref.trim();
  if (t.startsWith("storage:")) return t.slice("storage:".length);
  return t;
}

const CDN_HOSTS = [
  "lightofhope.b-cdn.net",
  (process.env.NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOST ?? "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, ""),
  (process.env.BUNNY_STORAGE_CDN_HOST ?? "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, ""),
].filter(Boolean);

/** Öffentliche CDN-URL oder storage:… → Pfad in der Storage-Zone. */
export function storagePathFromRecordingRef(
  ref: string | null | undefined
): string | null {
  if (!ref?.trim()) return null;
  const url = resolveRecordingPublicUrl(ref).trim();
  if (url.startsWith("/")) return url.replace(/^\//, "").split("?")[0] ?? null;

  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (!CDN_HOSTS.includes(host) && !host.endsWith(".b-cdn.net")) {
      return null;
    }
    return parsed.pathname.replace(/^\//, "");
  } catch {
    if (url.includes("/") && !url.includes("://")) {
      return url.replace(/^\//, "").split("?")[0] ?? null;
    }
    return null;
  }
}

/** Live: …/1-sitzung.mp4 → Archiv: …/archiv/2026-12-13T184500Z-1-sitzung.mp4 */
export function buildSessionRecordingArchivePath(storagePath: string): string {
  const clean = storagePath.replace(/^\//, "").split("?")[0] ?? storagePath;
  const slash = clean.lastIndexOf("/");
  const dir = slash >= 0 ? clean.slice(0, slash) : STORAGE_ROOT;
  const file = slash >= 0 ? clean.slice(slash + 1) : clean;
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  if (dir.endsWith("/archiv")) {
    return `${dir}/${stamp}-${file}`;
  }
  return `${dir}/archiv/${stamp}-${file}`;
}
