/** Team-Fotos: festes Hochformat 3:4 (900×1200), Cover-Crop mittig. */
export const TEAM_PHOTO_ASPECT = 3 / 4;
export const TEAM_PHOTO_WIDTH = 900;
export const TEAM_PHOTO_HEIGHT = 1200;

export async function cropImageFileToPortrait(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const srcW = bitmap.width;
  const srcH = bitmap.height;
  const targetRatio = TEAM_PHOTO_ASPECT;

  let cropW = srcW;
  let cropH = srcW / targetRatio;
  if (cropH > srcH) {
    cropH = srcH;
    cropW = srcH * targetRatio;
  }
  const sx = (srcW - cropW) / 2;
  const sy = (srcH - cropH) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = TEAM_PHOTO_WIDTH;
  canvas.height = TEAM_PHOTO_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas nicht verfügbar");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    bitmap,
    sx,
    sy,
    cropW,
    cropH,
    0,
    0,
    TEAM_PHOTO_WIDTH,
    TEAM_PHOTO_HEIGHT
  );
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden"))),
      "image/jpeg",
      0.9
    );
  });

  const base = file.name.replace(/\.[^.]+$/, "") || "profil";
  return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
}