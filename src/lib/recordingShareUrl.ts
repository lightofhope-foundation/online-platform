import { extractBunnyVideoId, getBunnyEmbedUrl } from "@/lib/bunnyCDN";
import {
  isStorageRecordingRef,
  resolveRecordingPublicUrl,
} from "@/lib/sessionRecordingStorage";

/** Teilbarer Link für Sitzungsaufnahme (Storage-CDN oder Stream-Embed). */
export function getRecordingShareUrl(
  ref: string | null | undefined,
  bunnyLibraryId?: string | null
): string | null {
  const raw = ref?.trim();
  if (!raw) return null;

  if (isStorageRecordingRef(raw)) {
    return resolveRecordingPublicUrl(raw);
  }

  const guid = extractBunnyVideoId(raw) ?? raw;
  if (bunnyLibraryId?.trim()) {
    return getBunnyEmbedUrl(bunnyLibraryId.trim(), guid);
  }
  return guid;
}