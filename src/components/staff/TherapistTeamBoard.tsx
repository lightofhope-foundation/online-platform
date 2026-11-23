import Link from "next/link";
import type { TeamTherapistCard } from "@/lib/teamleadTherapists";

const STATUS_LABEL: Record<string, string> = {
  active: "Aktiv",
  training: "Ausbildung",
  inactive: "Inaktiv",
};

type Props = {
  cards: TeamTherapistCard[];
  emptyHint?: string;
};

export function TherapistTeamBoard({
  cards,
  emptyHint = "Keine Therapeuten zugewiesen.",
}: Props) {
  if (cards.length === 0) {
    return (
      <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-8 text-sm text-white/40">
        {emptyHint}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {cards.map((card) => {
        const active = card.clients.filter((c) => !c.archived);
        const archived = card.clients.filter((c) => c.archived);
        return (
          <section
            key={card.userId}
            className="rounded-2xl border border-white/12 bg-white/[0.03] p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-white">{card.name}</h2>
              <span className="text-xs uppercase tracking-wide text-white/45">
                {STATUS_LABEL[card.status] ?? card.status} · {active.length} aktiv
                {archived.length ? ` · ${archived.length} archiviert` : ""}
              </span>
            </div>

            {active.length === 0 && archived.length === 0 ? (
              <p className="mt-3 text-sm text-white/40">Keine Klienten zugewiesen.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {active.length > 0 ? (
                  <div>
                    <p className="mb-2 text-[11px] uppercase tracking-wide text-white/40">
                      Aktiv
                    </p>
                    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {active.map((c) => (
                        <li key={c.userId}>
                          <Link
                            href={c.href}
                            className="block rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm text-white/85 transition hover:border-[#63eca9]/40 hover:text-[#63eca9]"
                          >
                            {c.name}
                            <span className="mt-0.5 block text-[11px] text-white/35">
                              {c.clientId}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {archived.length > 0 ? (
                  <div>
                    <p className="mb-2 text-[11px] uppercase tracking-wide text-white/40">
                      Archiviert
                    </p>
                    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {archived.map((c) => (
                        <li key={c.userId}>
                          <Link
                            href={c.href}
                            className="block rounded-xl border border-white/8 bg-black/15 px-3 py-2 text-sm text-white/55 transition hover:border-white/20 hover:text-white/80"
                          >
                            {c.name}
                            <span className="mt-0.5 block text-[11px] text-white/30">
                              {c.clientId}
                              {!c.onPlaetze
                                ? " · früher"
                                : " · abgeschlossen"}
                              {c.otherTherapists && c.otherTherapists.length > 0
                                ? ` · auch: ${c.otherTherapists.join(", ")}`
                                : ""}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
