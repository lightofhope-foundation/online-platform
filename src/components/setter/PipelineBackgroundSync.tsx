"use client";

import { useEffect, useRef } from "react";

const STORAGE_KEY = "loh_notion_pipeline_refresh_at";
const MIN_INTERVAL_MS = 4 * 60 * 1000; // avoid hammering if many navigations

/**
 * Fire-and-forget Notion→Mirror refresh while sales staff use the app.
 * Does not block rendering; Board always reads from Supabase mirror.
 */
export function PipelineBackgroundSync({ enabled }: { enabled: boolean }) {
  const ran = useRef(false);

  useEffect(() => {
    if (!enabled || ran.current) return;
    ran.current = true;

    try {
      const last = Number(sessionStorage.getItem(STORAGE_KEY) || "0");
      if (Date.now() - last < MIN_INTERVAL_MS) return;
    } catch {
      /* ignore */
    }

    const controller = new AbortController();
    const t = window.setTimeout(() => {
      void fetch("/api/notion/pipeline/refresh", {
        method: "POST",
        signal: controller.signal,
        cache: "no-store",
      })
        .then((res) => {
          if (res.ok) {
            try {
              sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
            } catch {
              /* ignore */
            }
          }
        })
        .catch(() => {
          /* background only */
        });
    }, 800);

    return () => {
      window.clearTimeout(t);
      controller.abort();
    };
  }, [enabled]);

  return null;
}
