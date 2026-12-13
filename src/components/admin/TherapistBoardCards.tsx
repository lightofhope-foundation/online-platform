"use client";

import { useState } from "react";
import Link from "next/link";
import type { ClientOption, TherapistWithClients } from "@/lib/adminTherapistData";

const PREVIEW = 4;

type Listed = {
  user_id: string;
  client_id: string | null;
  label: string;
  detail_href?: string | null;
};

function CollapsibleClientList({
  title,
  items,
  emptyLabel,
  hrefFor,
  defaultOpen = true,
}: {
  title: string;
  items: Listed[];
  emptyLabel: string;
  hrefFor: (c: Listed) => string | null;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? items : items.slice(0, PREVIEW);
  const extra = Math.max(0, items.length - PREVIEW);

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-left text-[11px] font-medium uppercase tracking-wide text-white/45 hover:text-white/70"
      >
        <span>
          {title}
          {items.length > 0 ? ` (${items.length})` : ""}
        </span>
        <span className="text-white/30">{open ? "▾" : "▸"}</span>
      </button>
      {open ? (
        <ul className="mt-1.5 space-y-1.5 text-sm text-white/75">
          {items.length === 0 ? (
            <li className="text-white/35">{emptyLabel}</li>
          ) : (
            visible.map((c) => {
              const href = hrefFor(c);
              return (
                <li key={c.user_id}>
                  {href ? (
                    <Link href={href} className="hover:text-[#63eca9]">
                      {c.label}
                    </Link>
                  ) : (
                    c.label
                  )}
                </li>
              );
            })
          )}
          {extra > 0 ? (
            <li>
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="text-xs text-[#63eca9]/85 hover:underline"
              >
                {showAll ? "Weniger anzeigen" : `Alle ${items.length} anzeigen`}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

export function TherapistBoardCards({
  therapists,
  unassigned,
}: {
  therapists: TherapistWithClients[];
  unassigned: ClientOption[];
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {therapists.map((t) => (
        <div
          key={t.user_id}
          className="flex flex-col rounded-[20px] border border-white/10 bg-white/[0.02] p-5"
        >
          <div className="mb-1 flex items-start justify-between gap-2">
            <div>
              <Link
                href={`/admin/therapists/${t.user_id}`}
                className="text-base font-medium text-[#63eca9] hover:underline"
              >
                {t.label}
              </Link>
              <p className="text-xs text-white/50">{t.email}</p>
            </div>
            <span className="rounded-full bg-[#63eca9]/15 px-2.5 py-0.5 text-xs text-[#63eca9]">
              {t.clients.length}
            </span>
          </div>

          <CollapsibleClientList
            title="Aktive Klienten"
            items={t.clients}
            emptyLabel="Keine aktiven Klienten"
            hrefFor={(c) => c.detail_href ?? null}
          />

          <div className="mt-3 border-t border-white/10" />

          <CollapsibleClientList
            title="Abgeschlossene Klienten"
            items={t.completed}
            emptyLabel="Keine abgeschlossenen"
            hrefFor={(c) => c.detail_href ?? null}
            defaultOpen={false}
          />
        </div>
      ))}

      <div className="flex flex-col rounded-[20px] border border-amber-500/25 bg-amber-500/5 p-5">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-base font-medium text-amber-100/90">Ohne Therapeut</h2>
          <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs text-amber-200">
            {unassigned.length}
          </span>
        </div>
        <CollapsibleClientList
          title="Aktive Klienten"
          items={unassigned}
          emptyLabel="Alle zugewiesen"
          hrefFor={(c) =>
            c.client_id ? `/admin/users/${c.client_id.toLowerCase()}` : null
          }
        />
      </div>
    </div>
  );
}
