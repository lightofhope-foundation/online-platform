"use client";

import { useEffect, useState } from "react";
import { AkteHistoryPanel } from "@/components/staff/AkteHistoryPanel";
import type { AkteHistoryEntry } from "@/lib/akteHistory";

/**
 * Lädt Historie nach dem ersten Paint — blockiert die SSR-Akte nicht.
 */
export function AkteHistoryLazy({
  clientUserId,
  initialEntries,
}: {
  clientUserId: string;
  /** Optional: schon serverseitig geladen */
  initialEntries?: AkteHistoryEntry[];
}) {
  const [entries, setEntries] = useState<AkteHistoryEntry[] | null>(
    initialEntries ?? null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialEntries) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/staff/akte-history?userId=${encodeURIComponent(clientUserId)}`
        );
        if (!res.ok) throw new Error("Historie konnte nicht geladen werden.");
        const data = (await res.json()) as { entries?: AkteHistoryEntry[] };
        if (!cancelled) setEntries(data.entries ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Fehler");
          setEntries([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientUserId, initialEntries]);

  if (entries === null) {
    return (
      <p className="text-sm text-white/45">Historie wird geladen…</p>
    );
  }
  if (error) {
    return <p className="text-sm text-red-300/80">{error}</p>;
  }
  return <AkteHistoryPanel entries={entries} />;
}
