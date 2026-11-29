"use client";

import { useEffect, useState } from "react";
import { NavPressLink } from "@/components/ui/NavPressLink";
import type { TeamTherapistSummary } from "@/lib/teamleadTherapists";

const STATUS_LABEL: Record<string, string> = {
  active: "Aktiv",
  training: "Ausbildung",
  inactive: "Inaktiv",
};

const VIEW_KEY = "loh-team-view";
type ViewMode = "cards" | "list";

type Props = {
  cards: TeamTherapistSummary[];
  emptyHint?: string;
};

function ViewSwitcher({
  view,
  onChange,
}: {
  view: ViewMode;
  onChange: (v: ViewMode) => void;
}) {
  return (
    <div
      className="flex rounded-full border border-white/15 bg-black/30 p-0.5 text-xs"
      role="group"
      aria-label="Ansicht wechseln"
    >
      <button
        type="button"
        onClick={() => onChange("cards")}
        className={`rounded-full px-3 py-1.5 font-medium transition ${
          view === "cards"
            ? "bg-[#63eca9]/25 text-[#63eca9]"
            : "text-white/55 hover:text-white/85"
        }`}
      >
        Karten
      </button>
      <button
        type="button"
        onClick={() => onChange("list")}
        className={`rounded-full px-3 py-1.5 font-medium transition ${
          view === "list"
            ? "bg-[#63eca9]/25 text-[#63eca9]"
            : "text-white/55 hover:text-white/85"
        }`}
      >
        Liste
      </button>
    </div>
  );
}

function clientCountLabel(n: number) {
  if (n === 1) return "1 Klient";
  return `${n} Klienten`;
}

export function TherapistTeamBoard({
  cards,
  emptyHint = "Keine Therapeuten zugewiesen.",
}: Props) {
  const [view, setView] = useState<ViewMode>("cards");

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(VIEW_KEY);
      if (stored === "cards" || stored === "list") setView(stored);
    } catch {
      /* ignore */
    }
  }, []);

  const changeView = (next: ViewMode) => {
    setView(next);
    try {
      sessionStorage.setItem(VIEW_KEY, next);
    } catch {
      /* ignore */
    }
  };

  if (cards.length === 0) {
    return (
      <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-sm text-white/40">
        {emptyHint}
      </p>
    );
  }

  const totalActive = cards.reduce((sum, c) => sum + c.activeClientCount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-white/40">
          {cards.length} Therapeut:innen · {totalActive} aktive Klienten
        </p>
        <ViewSwitcher view={view} onChange={changeView} />
      </div>

      {view === "cards" ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => {
            const initial = card.name.trim().slice(0, 1).toUpperCase() || "?";
            return (
              <li key={card.userId}>
                <NavPressLink
                  href={card.clientsHref}
                  className="relative flex h-full flex-col rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.07] to-white/[0.02] p-4 transition hover:border-[#63eca9]/40 hover:bg-white/[0.06]"
                  innerClassName="flex h-full w-full flex-col"
                  spinnerClassName="absolute top-3 right-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#63eca9]/20 text-base font-semibold text-[#63eca9]">
                      {initial}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-base font-semibold text-white">
                        {card.name}
                      </div>
                      <div className="mt-1 text-sm text-white/70">
                        {clientCountLabel(card.activeClientCount)}
                      </div>
                      <span className="mt-2 inline-block rounded-full border border-white/12 px-2 py-0.5 text-[10px] uppercase tracking-wide text-white/45">
                        {STATUS_LABEL[card.status] ?? card.status}
                      </span>
                    </div>
                  </div>
                  <div className="mt-auto pt-4 text-xs text-[#63eca9]/80">
                    Klienten ansehen →
                  </div>
                </NavPressLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
          {cards.map((card) => {
            const initial = card.name.trim().slice(0, 1).toUpperCase() || "?";
            return (
              <li key={card.userId}>
                <NavPressLink
                  href={card.clientsHref}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#63eca9]/08"
                  innerClassName="flex w-full items-center gap-3"
                  spinnerClassName="ml-auto"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#63eca9]/20 text-sm font-semibold text-[#63eca9]">
                    {initial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">
                      {card.name}
                    </div>
                    <div className="mt-0.5 text-xs text-white/40">
                      {STATUS_LABEL[card.status] ?? card.status}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-white/12 px-2.5 py-1 text-xs text-white/75">
                    {clientCountLabel(card.activeClientCount)}
                  </span>
                </NavPressLink>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
