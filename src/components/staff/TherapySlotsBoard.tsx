"use client";

import Link from "next/link";
import type { TherapySlotColumn } from "@/lib/therapySlots";

type Props = {
  columns: TherapySlotColumn[];
};

function SlotCount({
  assigned,
  capacity,
}: {
  assigned: number;
  capacity: number | null;
}) {
  if (capacity == null) {
    return (
      <p className="text-sm font-semibold text-white/90">
        {assigned}{" "}
        <span className="text-[11px] font-normal text-white/45">zugewiesen</span>
      </p>
    );
  }

  const full = assigned >= capacity;
  const over = assigned > capacity;
  const cls = full ? "text-red-400" : "text-white";

  return (
    <p className={`text-sm font-semibold ${cls}`}>
      {assigned}/{capacity}
      {full ? (
        <span className="ml-1 text-[11px] font-medium">
          ({over ? "überbelegt" : "voll"})
        </span>
      ) : null}
    </p>
  );
}

export function TherapySlotsBoard({ columns }: Props) {
  if (columns.length === 0) {
    return (
      <p className="text-sm text-white/50">
        Noch keine Therapeuten mit Plätzen. Kapazität in den Einstellungen setzen.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {columns.map((col) => {
        const assigned = col.clients.length;
        const full = col.capacity != null && assigned >= col.capacity;
        return (
          <article
            key={col.therapistUserId}
            className={`flex max-h-[420px] flex-col rounded-xl border bg-white/[0.03] p-2.5 ${
              full ? "border-red-400/35" : "border-white/12"
            }`}
          >
            <header className="mb-2 shrink-0 border-b border-white/10 pb-2">
              <h3 className="text-sm font-semibold leading-tight text-white">
                {col.therapistName}
              </h3>
              <SlotCount assigned={assigned} capacity={col.capacity} />
              {col.notes?.trim() ? (
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[11px] text-white/50">
                  {col.notes.trim()}
                </p>
              ) : null}
            </header>
            {col.clients.length === 0 ? (
              <p className="text-[11px] text-white/40">Noch keine Klienten zugewiesen.</p>
            ) : (
              <ol className="min-h-0 flex-1 space-y-0.5 overflow-y-auto text-[11px] text-white/80">
                {col.clients.map((c, i) => (
                  <li key={c.userId} className="flex gap-1.5">
                    <span className="w-4 shrink-0 text-white/30">{i + 1}.</span>
                    <Link
                      href={c.href}
                      className="truncate text-[#63eca9] hover:underline"
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </article>
        );
      })}
    </div>
  );
}