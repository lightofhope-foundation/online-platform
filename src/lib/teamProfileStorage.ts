const TEAM_STORAGE_ROOT = "Online-Plattform/team";

function slugPart(value: string | null | undefined): string {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** z. B. `max-mustermann` — Bunny legt den Ordner beim ersten PUT an. */
export function buildTeamMemberFolderSlug(opts: {
  firstName?: string | null;
  lastName?: string | null;
  userId?: string | null;
}): string {
  const first = slugPart(opts.firstName);
  const last = slugPart(opts.lastName);
  if (first && last) return `${first}-${last}`;
  if (first) return first;
  if (last) return last;
  const id = slugPart(opts.userId)?.slice(0, 8);
  return id ? `mitglied-${id}` : "mitglied";
}

export function buildTeamProfilePhotoStoragePath(opts: {
  firstName?: string | null;
  lastName?: string | null;
  userId: string;
  fileName?: string | null;
}): string {
  const folder = buildTeamMemberFolderSlug(opts);
  const base = (opts.fileName ?? "profil.jpg").replace(/[^\w.\-]+/g, "-");
  const ext = base.includes(".") ? base.split(".").pop()?.toLowerCase() : "jpg";
  const safeBase = base.includes(".") ? base : `${base}.jpg`;
  const finalName =
    ext === "jpeg" || ext === "jpg" || ext === "png" || ext === "webp"
      ? safeBase
      : `profil.${ext ?? "jpg"}`;
  return `${TEAM_STORAGE_ROOT}/${folder}/${finalName}`;
}