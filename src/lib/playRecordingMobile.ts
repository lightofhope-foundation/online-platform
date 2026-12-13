import { extractBunnyVideoId, getBunnyEmbedUrl } from "@/lib/bunnyCDN";
import {
  isStorageRecordingRef,
  resolveRecordingPublicUrl,
} from "@/lib/sessionRecordingStorage";

/** Touch / schmale Viewports — Modal macht dort keinen Sinn. */
export function prefersMobileVideoPlayback(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia(
      "(max-width: 768px), (hover: none) and (pointer: coarse)"
    ).matches;
  } catch {
    return window.innerWidth < 768;
  }
}

type WebkitVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitSupportsFullscreen?: boolean;
};

/**
 * Handy: Storage-MP4 → HTML5 play + natives Vollbild (iOS/Android).
 * Stream-Embed → Embed-URL im gleichen Tab (kein Modal).
 * Muss aus einem User-Gesture (Tap) aufgerufen werden.
 */
export async function playRecordingMobile(
  bunnyVideoId: string,
  bunnyLibraryId?: string | null
): Promise<boolean> {
  const raw = bunnyVideoId.trim();
  if (!raw) return false;

  if (isStorageRecordingRef(raw)) {
    const url = resolveRecordingPublicUrl(raw);
    if (!url) return false;

    const wrap = document.createElement("div");
    wrap.setAttribute("data-loh-mobile-player", "1");
    wrap.style.cssText =
      "position:fixed;inset:0;z-index:400;background:#000;display:flex;align-items:center;justify-content:center";

    const video = document.createElement("video") as WebkitVideo;
    video.src = url;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = false;
    video.setAttribute("playsinline", "false");
    video.setAttribute("webkit-playsinline", "false");
    video.preload = "auto";
    video.style.cssText = "width:100%;height:100%;max-height:100%;object-fit:contain;background:#000";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "Schließen";
    closeBtn.setAttribute("aria-label", "Schließen");
    closeBtn.style.cssText =
      "position:absolute;top:max(12px,env(safe-area-inset-top));right:12px;z-index:2;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.55);color:#fff;border-radius:10px;padding:8px 12px;font-size:13px";

    const cleanup = () => {
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
        wrap.remove();
      } catch {
        /* ignore */
      }
    };

    closeBtn.onclick = cleanup;
    video.addEventListener("ended", cleanup, { once: true });
    video.addEventListener("webkitendfullscreen", cleanup as EventListener, {
      once: true,
    });
    document.addEventListener(
      "fullscreenchange",
      () => {
        if (!document.fullscreenElement && !document.querySelector("[data-loh-mobile-player] video")) {
          cleanup();
        }
      },
      { once: true }
    );

    wrap.appendChild(video);
    wrap.appendChild(closeBtn);
    document.body.appendChild(wrap);

    try {
      await video.play();
      // iOS Safari: natives Video-Vollbild
      if (typeof video.webkitEnterFullscreen === "function") {
        try {
          video.webkitEnterFullscreen();
        } catch {
          /* already full-bleed layer */
        }
      } else if (typeof video.requestFullscreen === "function") {
        try {
          await video.requestFullscreen();
        } catch {
          /* full-bleed layer bleibt */
        }
      }
      return true;
    } catch {
      cleanup();
      window.location.href = url;
      return true;
    }
  }

  const guid = extractBunnyVideoId(raw) ?? raw;
  if (bunnyLibraryId?.trim()) {
    window.location.href = getBunnyEmbedUrl(bunnyLibraryId.trim(), guid, {
      autoplay: true,
    });
    return true;
  }

  return false;
}
