/**
 * Bunny Storage (pull zone) helpers for static assets (e.g. Sitzungsakte backgrounds).
 * Requires BUNNY_STORAGE_ZONE_NAME + BUNNY_STORAGE_ACCESS_KEY + NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOST
 */

function getStorageConfig() {
  const zone = process.env.BUNNY_STORAGE_ZONE_NAME?.trim();
  const accessKey = process.env.BUNNY_STORAGE_ACCESS_KEY?.trim();
  const cdnHost = (
    process.env.NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOST ??
    process.env.BUNNY_STORAGE_CDN_HOST ??
    "lightofhope.b-cdn.net"
  )
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");

  if (!zone || !accessKey) {
    throw new Error(
      "Bunny Storage ist nicht konfiguriert. Bitte BUNNY_STORAGE_ZONE_NAME und BUNNY_STORAGE_ACCESS_KEY setzen — oder einen CDN-Link einfügen."
    );
  }

  return { zone, accessKey, cdnHost };
}

export function isBunnyStorageConfigured(): boolean {
  return Boolean(
    process.env.BUNNY_STORAGE_ZONE_NAME?.trim() &&
      process.env.BUNNY_STORAGE_ACCESS_KEY?.trim()
  );
}

export function publicBunnyStorageUrl(path: string): string {
  const host = (
    process.env.NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOST ??
    process.env.BUNNY_STORAGE_CDN_HOST ??
    "lightofhope.b-cdn.net"
  )
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
  const clean = path.replace(/^\//, "");
  return `https://${host}/${clean}`;
}

export async function uploadBunnyStorageFile(
  path: string,
  body: Buffer | ArrayBuffer | Uint8Array,
  contentType: string
): Promise<string> {
  const { zone, accessKey, cdnHost } = getStorageConfig();
  const cleanPath = path.replace(/^\//, "");
  const url = `https://storage.bunnycdn.com/${zone}/${cleanPath}`;

  const bytes =
    body instanceof ArrayBuffer ? new Uint8Array(body) : new Uint8Array(body);

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      AccessKey: accessKey,
      "Content-Type": contentType,
    },
    body: new Blob([bytes], { type: contentType }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Bunny Storage Upload fehlgeschlagen (${res.status}): ${text}`);
  }

  return `https://${cdnHost}/${cleanPath}`;
}

/** Credentials for direct browser → Bunny Storage PUT (avoids Vercel payload limits). */
export function getBunnyStorageDirectUploadTarget(path: string): {
  putUrl: string;
  accessKey: string;
  publicUrl: string;
  storagePath: string;
  zone: string;
} {
  const { zone, accessKey, cdnHost } = getStorageConfig();
  const cleanPath = path.replace(/^\//, "");
  return {
    putUrl: `https://storage.bunnycdn.com/${zone}/${cleanPath}`,
    accessKey,
    publicUrl: `https://${cdnHost}/${cleanPath}`,
    storagePath: cleanPath,
    zone,
  };
}

/**
 * Server-seitiges Verschieben (Bunny hat kein Rename): GET → PUT → DELETE.
 * Streaming, damit große Sitzungsvideos nicht komplett in den RAM müssen.
 */
export async function moveBunnyStorageFile(
  fromPath: string,
  toPath: string
): Promise<string> {
  const { zone, accessKey, cdnHost } = getStorageConfig();
  const from = fromPath.replace(/^\//, "");
  const to = toPath.replace(/^\//, "");
  if (!from || !to || from === to) {
    throw new Error("Ungültige Archiv-Pfade");
  }

  const fromUrl = `https://storage.bunnycdn.com/${zone}/${from}`;
  const toUrl = `https://storage.bunnycdn.com/${zone}/${to}`;

  const src = await fetch(fromUrl, { headers: { AccessKey: accessKey } });
  if (src.status === 404) {
    return `https://${cdnHost}/${to}`;
  }
  if (!src.ok || !src.body) {
    const text = await src.text().catch(() => "");
    throw new Error(
      `Bunny-Datei konnte nicht gelesen werden (${src.status}): ${text}`
    );
  }

  const put = await fetch(toUrl, {
    method: "PUT",
    headers: {
      AccessKey: accessKey,
      "Content-Type": src.headers.get("content-type") || "application/octet-stream",
    },
    // Node fetch: streaming request body
    body: src.body,
    duplex: "half",
  } as RequestInit);

  if (!put.ok) {
    const text = await put.text().catch(() => "");
    throw new Error(
      `Archiv-Upload fehlgeschlagen (${put.status}): ${text}`
    );
  }

  const del = await fetch(fromUrl, {
    method: "DELETE",
    headers: { AccessKey: accessKey },
  });
  if (!del.ok && del.status !== 404) {
    const text = await del.text().catch(() => "");
    throw new Error(
      `Original nach Archivieren nicht löschbar (${del.status}): ${text}`
    );
  }

  return `https://${cdnHost}/${to}`;
}

