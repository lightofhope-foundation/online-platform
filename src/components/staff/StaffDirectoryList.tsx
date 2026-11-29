"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { NavPressLink } from "@/components/ui/NavPressLink";
import type { StaffPersonRow } from "@/lib/staffClientsData";
import { PIPELINE_STATUS_LABEL } from "@/lib/pipelineStatus";

const PAGE_SIZE = 10;

export type StaffDirectoryItem = Pick<
  StaffPersonRow,
  | "user_id"
  | "client_id"
  | "name"
  | "email"
  | "therapist_label"
  | "pipeline_status"
  | "detail_href"
>;

type StaffDirectoryListProps = {
  items: StaffDirectoryItem[];
  emptyHint: string;
  searchPlaceholder?: string;
  /** Therapeuten-Label als Meta zeigen (flach, nicht gruppiert) */
  showTherapist?: boolean;
  showPipelineStatus?: boolean;
  /** z. B. aus ?therapeut=… (Mein-Team-Klick) */
  initialQuery?: string;
};

function matchesQuery(item: StaffDirectoryItem, q: string): boolean {
  if (!q) return true;
  const hay = [
    item.name,
    item.email ?? "",
    item.client_id ?? "",
    item.therapist_label ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

export function StaffDirectoryList({
  items,
  emptyHint,
  searchPlaceholder = "Name, E-Mail oder ID suchen …",
  showTherapist = false,
  showPipelineStatus = false,
  initialQuery = "",
}: StaffDirectoryListProps) {
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(1);
  const deferredQuery = useDeferredValue(query.trim());

  const filtered = useMemo(() => {
    return items.filter((item) => matchesQuery(item, deferredQuery));
  }, [items, deferredQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const onQueryChange = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-10 text-center text-sm text-white/45">
        {emptyHint}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Suche</span>
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-full border border-white/15 bg-black/35 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#63eca9]/50"
            autoComplete="off"
          />
        </label>
        <p className="shrink-0 text-xs text-white/40">
          {filtered.length} Treffer
          {filtered.length !== items.length ? ` · von ${items.length}` : ""}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-center text-sm text-white/45">
          Keine Treffer für „{query.trim()}“.
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          {pageItems.map((row) => {
            const initial = row.name.trim().slice(0, 1).toUpperCase() || "?";
            const metaParts = [
              row.client_id,
              row.email,
              showTherapist && row.therapist_label !== "—"
                ? row.therapist_label
                : null,
            ].filter(Boolean);
            return (
              <li key={row.user_id}>
                <NavPressLink
                  href={row.detail_href}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#63eca9]/08"
                  innerClassName="flex w-full items-center gap-3"
                  spinnerClassName="ml-auto"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#63eca9]/20 text-sm font-semibold text-[#63eca9]">
                    {initial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-white">
                        {row.name}
                      </span>
                      {showPipelineStatus ? (
                        <span className="rounded-full border border-white/12 px-2 py-0.5 text-[10px] text-white/50">
                          {PIPELINE_STATUS_LABEL[row.pipeline_status]}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-white/40">
                      {metaParts.join(" · ")}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-[#63eca9]/80">Akte →</span>
                </NavPressLink>
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-white/40">
            Seite {safePage} / {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(Math.max(1, safePage - 1))}
              className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80 transition enabled:hover:border-[#63eca9]/40 disabled:opacity-35"
            >
              ← Zurück
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80 transition enabled:hover:border-[#63eca9]/40 disabled:opacity-35"
            >
              Weiter →
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
