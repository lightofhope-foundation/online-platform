"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { NavPressLink } from "@/components/ui/NavPressLink";
import type { EgMeineLeadRow } from "@/lib/egMeineLeads";
import {
  LEAD_CHANNEL_META,
  type NotionLeadChannel,
} from "@/lib/notion/pipelineDb";

const PAGE_SIZE = 10;

type ChannelFilter = "all" | NotionLeadChannel;

function formatArrived(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  });
}

function matchesQuery(row: EgMeineLeadRow, q: string): boolean {
  if (!q) return true;
  const hay = [row.name, row.email ?? "", row.client_id, row.phone ?? "", row.setterName ?? ""]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

type Props = {
  items: EgMeineLeadRow[];
  /** From Überblick cards: ?channel=google|meta|bark */
  initialChannel?: ChannelFilter;
};

function parseChannel(raw: string | undefined): ChannelFilter {
  if (raw === "google" || raw === "meta" || raw === "bark" || raw === "all") {
    return raw;
  }
  return "all";
}

export function MeineEgLeadsList({ items, initialChannel = "all" }: Props) {
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<ChannelFilter>(() =>
    parseChannel(initialChannel)
  );
  const [page, setPage] = useState(1);
  const deferredQuery = useDeferredValue(query.trim());

  const filtered = useMemo(() => {
    return items.filter((row) => {
      if (channel !== "all" && row.channel !== channel) return false;
      return matchesQuery(row, deferredQuery);
    });
  }, [items, channel, deferredQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const counts = useMemo(() => {
    const base = { all: items.length, google: 0, meta: 0, bark: 0 };
    for (const row of items) {
      if (row.channel === "google" || row.channel === "meta" || row.channel === "bark") {
        base[row.channel] += 1;
      }
    }
    return base;
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-10 text-center text-sm text-white/45">
        Dir sind aktuell keine RP-Leads zugewiesen.
      </div>
    );
  }

  const filters: { id: ChannelFilter; label: string }[] = [
    { id: "all", label: `Alle (${counts.all})` },
    { id: "google", label: `Google (${counts.google})` },
    { id: "meta", label: `Meta (${counts.meta})` },
    { id: "bark", label: `Bark (${counts.bark})` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {filters.map((f) => {
          const active = channel === f.id;
          const meta =
            f.id === "all" ? null : LEAD_CHANNEL_META[f.id as NotionLeadChannel];
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setChannel(f.id);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1.5 text-xs transition ${
                active
                  ? "border-[#63eca9]/50 bg-[#63eca9]/15 text-[#63eca9]"
                  : "border-white/15 bg-black/25 text-white/65 hover:border-white/30"
              }`}
              style={
                active && meta
                  ? {
                      borderColor: meta.border,
                      backgroundColor: meta.bg,
                      color: meta.color,
                    }
                  : undefined
              }
            >
              {f.id !== "all" ? (
                <span
                  className="mr-1.5 inline-block h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      LEAD_CHANNEL_META[f.id as NotionLeadChannel].color,
                  }}
                  aria-hidden
                />
              ) : null}
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Suche</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Name, E-Mail, Telefon oder ID …"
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
          Keine Treffer für diesen Filter.
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          {pageItems.map((row) => {
            const ch =
              row.channel === "google" ||
              row.channel === "meta" ||
              row.channel === "bark"
                ? LEAD_CHANNEL_META[row.channel]
                : {
                    label: row.channelLabel,
                    color: "#e8c36a",
                    bg: "rgba(232,195,106,0.14)",
                    border: "rgba(232,195,106,0.45)",
                  };
            const initial = row.name.trim().slice(0, 1).toUpperCase() || "?";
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
                      <span
                        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          color: ch.color,
                          backgroundColor: ch.bg,
                          borderColor: ch.border,
                        }}
                      >
                        <span
                          className="inline-block h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: ch.color }}
                          aria-hidden
                        />
                        {ch.label}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-white/40">
                      {[
                        row.client_id,
                        row.email,
                        row.phone,
                        `Eingang ${formatArrived(row.arrivedAt)}`,
                        row.setterName ? `Setter ${row.setterName}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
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
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/70 disabled:opacity-40"
          >
            Zurück
          </button>
          <span className="text-xs text-white/45">
            Seite {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/70 disabled:opacity-40"
          >
            Weiter
          </button>
        </div>
      ) : null}
    </div>
  );
}
