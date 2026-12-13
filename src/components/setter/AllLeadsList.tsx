"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { NavPressLink } from "@/components/ui/NavPressLink";
import type { AllLeadRow } from "@/lib/allLeads";
import { LEAD_CHANNEL_META } from "@/lib/notion/pipelineDb";

const PAGE_SIZE = 15;

type SortKey = "newest" | "oldest" | "name";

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

function channelStyle(channel: string, label: string) {
  if (channel === "google" || channel === "meta" || channel === "bark") {
    return LEAD_CHANNEL_META[channel];
  }
  return {
    label,
    color: "#e8c36a",
    bg: "rgba(232,195,106,0.14)",
    border: "rgba(232,195,106,0.45)",
  };
}

function matchesQuery(row: AllLeadRow, q: string): boolean {
  if (!q) return true;
  const hay = [
    row.name,
    row.email ?? "",
    row.phone ?? "",
    row.address ?? "",
    row.client_id,
    row.setterName ?? "",
    row.egLabel ?? "",
    row.therapistLabel ?? "",
    row.channelLabel,
    row.channel,
  ]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => hay.includes(token));
}

export function AllLeadsList({ items }: { items: AllLeadRow[] }) {
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState("all");
  const [eg, setEg] = useState("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [page, setPage] = useState(1);
  const deferredQuery = useDeferredValue(query.trim());

  const channelOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of items) map.set(row.channel, row.channelLabel);
    const preferred = ["google", "meta", "bark"];
    const rest = [...map.keys()]
      .filter((id) => !preferred.includes(id))
      .sort((a, b) => (map.get(a) ?? a).localeCompare(map.get(b) ?? b, "de"));
    return [...preferred.filter((id) => map.has(id)), ...rest].map((id) => ({
      id,
      label: map.get(id) ?? id,
      count: items.filter((row) => row.channel === id).length,
    }));
  }, [items]);

  const egOptions = useMemo(() => {
    const map = new Map<string, string>();
    let unassigned = 0;
    for (const row of items) {
      if (!row.egUserId) {
        unassigned += 1;
        continue;
      }
      map.set(row.egUserId, row.egLabel ?? row.egUserId.slice(0, 8));
    }
    return {
      unassigned,
      people: [...map.entries()]
        .map(([id, label]) => ({
          id,
          label,
          count: items.filter((row) => row.egUserId === id).length,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, "de")),
    };
  }, [items]);

  const filtered = useMemo(() => {
    const rows = items.filter((row) => {
      if (channel !== "all" && row.channel !== channel) return false;
      if (eg === "none" && row.egUserId) return false;
      if (eg !== "all" && eg !== "none" && row.egUserId !== eg) return false;
      return matchesQuery(row, deferredQuery);
    });
    rows.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name, "de");
      const ta = a.arrivedAt ? new Date(a.arrivedAt).getTime() : 0;
      const tb = b.arrivedAt ? new Date(b.arrivedAt).getTime() : 0;
      return sort === "oldest" ? ta - tb : tb - ta;
    });
    return rows;
  }, [items, channel, eg, deferredQuery, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-10 text-center text-sm text-white/45">
        Keine offenen Leads.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <FilterChip
          active={channel === "all"}
          label={`Alle Kanäle (${items.length})`}
          onClick={() => {
            setChannel("all");
            setPage(1);
          }}
        />
        {channelOptions.map((ch) => {
          const meta = channelStyle(ch.id, ch.label);
          const active = channel === ch.id;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setChannel(ch.id);
                setPage(1);
              }}
              className={`rounded-full border px-3 py-1.5 text-xs transition ${
                active
                  ? ""
                  : "border-white/15 bg-black/25 text-white/65 hover:border-white/30"
              }`}
              style={
                active
                  ? {
                      borderColor: meta.border,
                      backgroundColor: meta.bg,
                      color: meta.color,
                    }
                  : undefined
              }
            >
              <span
                className={`mr-1.5 inline-block h-2 w-2 rounded-full ${active ? "" : "bg-white/40"}`}
                style={active ? { backgroundColor: meta.color } : undefined}
                aria-hidden
              />
              {ch.label} ({ch.count})
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Suche</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Name, E-Mail, Telefon, Adresse, ID, Setter, Erstgesprächler …"
            className="w-full rounded-full border border-white/15 bg-black/35 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#63eca9]/50"
            autoComplete="off"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-white/55">
          Erstgesprächler
          <select
            value={eg}
            onChange={(e) => {
              setEg(e.target.value);
              setPage(1);
            }}
            className="rounded-full border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          >
            <option value="all">Alle</option>
            <option value="none">Nicht zugewiesen ({egOptions.unassigned})</option>
            {egOptions.people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.label} ({person.count})
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-white/55">
          Sortierung
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="rounded-full border border-white/15 bg-black/40 px-3 py-2 text-sm text-white"
          >
            <option value="newest">Eingang neueste</option>
            <option value="oldest">Eingang älteste</option>
            <option value="name">Name A–Z</option>
          </select>
        </label>
      </div>

      <p className="text-xs text-white/40">
        {filtered.length} Treffer
        {filtered.length !== items.length ? ` · von ${items.length}` : ""}
      </p>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-center text-sm text-white/45">
          Keine Treffer für diesen Filter.
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          {pageItems.map((row) => {
            const ch = channelStyle(row.channel, row.channelLabel);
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
                        {ch.label}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-white/40">
                      {[
                        row.client_id,
                        row.email,
                        row.phone,
                        row.egLabel ? `EG ${row.egLabel}` : "EG offen",
                        row.setterName ? `Setter ${row.setterName}` : null,
                        `Eingang ${formatArrived(row.arrivedAt)}`,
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

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs transition ${
        active
          ? "border-[#63eca9]/50 bg-[#63eca9]/15 text-[#63eca9]"
          : "border-white/15 bg-black/25 text-white/65 hover:border-white/30"
      }`}
    >
      {label}
    </button>
  );
}
