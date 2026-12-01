"use client";

import { useMemo, useState } from "react";
import type { AkteHistoryEntry } from "@/lib/akteHistory";
import {
  humanizeAkteDiffValue,
  labelAkteField,
} from "@/lib/akteHistory";

function fmt(iso: string) {
  try {
    return new Intl.DateTimeFormat("de-DE", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Berlin",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function previewLine(entry: AkteHistoryEntry): string | null {
  if (entry.detail) return entry.detail;
  if (!entry.diffs?.length) return null;
  const labels = entry.diffs.slice(0, 3).map((d) => labelAkteField(d.field));
  const more =
    entry.diffs.length > 3 ? ` +${entry.diffs.length - 3} weitere` : "";
  return entry.diffs.length === 1
    ? `1 Feld: ${labels[0]}`
    : `${entry.diffs.length} Felder: ${labels.join(", ")}${more}`;
}

function DiffBlock({
  field,
  from,
  to,
}: {
  field: string;
  from: string;
  to: string;
}) {
  const fromH = humanizeAkteDiffValue(from, 400);
  const toH = humanizeAkteDiffValue(to, 400);
  return (
    <li className="rounded-lg border border-white/10 bg-black/25 px-3 py-2.5">
      <p className="text-xs font-medium text-white/85">
        {labelAkteField(field)}
      </p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-white/35">
            Vorher
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-white/45 line-through decoration-white/25">
            {fromH}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wide text-[#63eca9]/70">
            Nachher
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-[#63eca9]/95">
            {toH}
          </p>
        </div>
      </div>
    </li>
  );
}

function HistoryEntryCard({ entry }: { entry: AkteHistoryEntry }) {
  const [open, setOpen] = useState(false);
  const hasDiffs = Boolean(entry.diffs && entry.diffs.length > 0);
  const preview = useMemo(() => previewLine(entry), [entry]);
  const chipLabels = (entry.diffs ?? []).slice(0, 4).map((d) =>
    labelAkteField(d.field)
  );

  return (
    <li className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-white">{entry.label}</p>
        <time className="text-xs text-white/40" dateTime={entry.at}>
          {fmt(entry.at)}
        </time>
      </div>

      <p className="mt-1 text-xs text-white/50">
        <span className="text-white/70">{entry.actorLabel ?? "System"}</span>
        {preview ? (
          <>
            <span className="text-white/25"> · </span>
            <span>{preview}</span>
          </>
        ) : null}
      </p>

      {hasDiffs ? (
        <>
          {!open && chipLabels.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {chipLabels.map((label) => (
                <span
                  key={label}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-white/55"
                >
                  {label}
                </span>
              ))}
              {(entry.diffs?.length ?? 0) > chipLabels.length ? (
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-white/40">
                  +{(entry.diffs?.length ?? 0) - chipLabels.length}
                </span>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/65 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white/90"
            aria-expanded={open}
          >
            <span aria-hidden className="text-white/40">
              {open ? "▾" : "▸"}
            </span>
            {open
              ? "Details ausblenden"
              : `Details anzeigen (${entry.diffs!.length})`}
          </button>

          {open ? (
            <ul className="mt-3 space-y-2 border-t border-white/8 pt-3">
              {entry.diffs!.map((d) => (
                <DiffBlock
                  key={d.field}
                  field={d.field}
                  from={d.from}
                  to={d.to}
                />
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </li>
  );
}

export function AkteHistoryPanel({ entries }: { entries: AkteHistoryEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-sm text-white/40">
        Noch keine Historie-Einträge.
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {entries.map((e) => (
        <HistoryEntryCard key={e.id} entry={e} />
      ))}
    </ol>
  );
}
