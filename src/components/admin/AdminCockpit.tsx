"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  COCKPIT_RANGES,
  type CockpitData,
  type CockpitKpi,
  type CockpitPoint,
  type CockpitSlice,
} from "@/lib/adminCockpit";

const STORAGE_KEY = "loh-admin-cockpit-widgets-v1";

const PANELS = [
  { id: "trend", label: "Entwicklung" },
  { id: "mix", label: "Verteilung neue Akten" },
  { id: "recent", label: "Neueste Akten" },
  { id: "top", label: "Therapeuten nach Klienten" },
] as const;

const QUICK_LINKS = [
  { href: "/admin/leads", title: "Leads einsehen", tone: "teal" },
  { href: "/admin/clients", title: "Klienten", tone: "blue" },
  { href: "/admin/therapists/overview", title: "Therapeuten", tone: "violet" },
  { href: "/admin/users", title: "Nutzerverwaltung", tone: "rose" },
] as const;

const TONE: Record<(typeof QUICK_LINKS)[number]["tone"], string> = {
  teal: "border-[#63eca9]/35 bg-[#63eca9]/10 hover:bg-[#63eca9]/16",
  blue: "border-[#7aa2ff]/35 bg-[#7aa2ff]/10 hover:bg-[#7aa2ff]/16",
  violet: "border-[#c084fc]/35 bg-[#c084fc]/10 hover:bg-[#c084fc]/16",
  rose: "border-[#f0abfc]/35 bg-[#f0abfc]/10 hover:bg-[#f0abfc]/16",
};

function deltaLabel(kpi: CockpitKpi): string | null {
  if (kpi.delta == null) return null;
  const diff = kpi.value - kpi.delta;
  const sign = diff > 0 ? "+" : "";
  return `${sign}${diff} zum Zeitraum davor`;
}

export function AdminCockpit({ data }: { data: CockpitData }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [hidden, setHidden] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { hidden?: unknown };
        if (Array.isArray(parsed.hidden)) {
          setHidden(parsed.hidden.filter((id) => typeof id === "string"));
        }
      }
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  const hide = (id: string) => hidden.includes(id);
  const visibleKpis = data.kpis.filter((kpi) => !hide(kpi.id));

  const toggle = (id: string) => {
    setHidden((current) => {
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ hidden: next }));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const showAll = () => {
    setHidden([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="typo-greeting font-normal text-[#63eca9]">
            Willkommen zurück, {data.adminLabel}
          </h1>
          <p className="max-w-3xl text-sm text-white/60">
            Überblick über Leads, Klienten, Therapeuten und Sitzungen. Welche
            Kennzahlen hier stehen, stellst du selbst ein. Der Zeitraum zählt das
            Anlegedatum in der Plattform.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-full border border-white/15 bg-black/35 px-3 py-1.5 text-sm text-white/80">
            <span className="text-white/45">Zeitraum</span>
            <select
              value={data.range}
              aria-label="Zeitraum"
              className="bg-transparent text-white outline-none"
              onChange={(event) => {
                const next = event.target.value;
                startTransition(() => {
                  router.push(next === "30" ? "/admin" : `/admin?zeitraum=${next}`);
                });
              }}
            >
              {COCKPIT_RANGES.map((item) => (
                <option key={item.id} value={item.id} className="bg-[#12141c]">
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-full border border-white/15 bg-black/35 px-3 py-1.5 text-sm text-white/80 hover:border-[#63eca9]/40">
              Kennzahlen wählen
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-72 rounded-2xl border border-white/12 bg-[#12141c] p-3 shadow-xl">
              <p className="px-1 text-[11px] uppercase tracking-wide text-white/40">
                Kennzahlen
              </p>
              <ul className="mt-1 space-y-1">
                {data.kpis.map((kpi) => (
                  <li key={kpi.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-sm text-white/85 hover:bg-white/[0.04]">
                      <input
                        type="checkbox"
                        checked={ready ? !hide(kpi.id) : true}
                        onChange={() => toggle(kpi.id)}
                      />
                      {kpi.label}
                    </label>
                  </li>
                ))}
              </ul>
              <p className="mt-3 px-1 text-[11px] uppercase tracking-wide text-white/40">
                Bereiche
              </p>
              <ul className="mt-1 space-y-1">
                {PANELS.map((panel) => (
                  <li key={panel.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-sm text-white/85 hover:bg-white/[0.04]">
                      <input
                        type="checkbox"
                        checked={ready ? !hide(panel.id) : true}
                        onChange={() => toggle(panel.id)}
                      />
                      {panel.label}
                    </label>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={showAll}
                className="mt-3 text-xs text-[#63eca9] hover:underline"
              >
                Alle einblenden
              </button>
            </div>
          </details>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {visibleKpis.map((kpi) => {
          const delta = deltaLabel(kpi);
          const up = kpi.delta != null ? kpi.value - kpi.delta >= 0 : null;
          return (
            <article
              key={kpi.id}
              className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3"
            >
              <div className="text-xs text-white/50">{kpi.label}</div>
              <div className="mt-1 text-3xl font-semibold text-white">{kpi.value}</div>
              <div className="mt-1 text-[11px] text-white/40">{kpi.hint}</div>
              {delta ? (
                <div
                  className={`mt-2 text-xs ${up ? "text-[#63eca9]" : "text-[#fda4af]"}`}
                >
                  {delta}
                </div>
              ) : null}
            </article>
          );
        })}
      </section>

      {!hide("trend") || !hide("mix") ? (
        <section className="grid gap-3 lg:grid-cols-5">
          {!hide("trend") ? (
            <article className="rounded-2xl border border-white/10 bg-black/40 p-4 lg:col-span-3">
              <h2 className="text-sm font-medium text-white">Entwicklung</h2>
              <p className="mt-1 text-xs text-white/45">
                Neu angelegte Akten im Zeitraum, nach heutigem Status.
              </p>
              <div className="mt-3 flex gap-4 text-xs text-white/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#63eca9]" /> Leads
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#7aa2ff]" /> Klienten
                </span>
              </div>
              <TrendChart points={data.series} />
            </article>
          ) : null}
          {!hide("mix") ? (
            <article className="rounded-2xl border border-white/10 bg-black/40 p-4 lg:col-span-2">
              <h2 className="text-sm font-medium text-white">Verteilung</h2>
              <p className="mt-1 text-xs text-white/45">
                Neue Akten in „{data.rangeLabel}“.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-5">
                <Donut slices={data.mix} total={data.mixTotal} />
                <ul className="min-w-[140px] flex-1 space-y-2">
                  {data.mix.map((slice) => (
                    <li key={slice.label} className="text-sm text-white/80">
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: slice.color }}
                          />
                          {slice.label}
                        </span>
                        <span className="text-white/50">
                          {data.mixTotal === 0
                            ? "0 %"
                            : `${Math.round((slice.value / data.mixTotal) * 100)} %`}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width:
                              data.mixTotal === 0
                                ? "0%"
                                : `${(slice.value / data.mixTotal) * 100}%`,
                            background: slice.color,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ) : null}
        </section>
      ) : null}

      {!hide("recent") || !hide("top") ? (
        <section className="grid gap-3 lg:grid-cols-2">
          {!hide("recent") ? (
            <article className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <h2 className="text-sm font-medium text-white">Neueste Akten</h2>
              <ul className="mt-3 divide-y divide-white/10">
                {data.recent.length === 0 ? (
                  <li className="py-4 text-sm text-white/45">
                    In diesem Zeitraum keine neuen Akten.
                  </li>
                ) : (
                  data.recent.map((item) => (
                    <li key={`${item.href}-${item.at}-${item.name}`}>
                      <Link
                        href={item.href}
                        className="flex items-center justify-between gap-3 py-3 hover:text-[#63eca9]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-white">
                            {item.name}
                          </span>
                          <span className="text-xs text-white/40">{item.at}</span>
                        </span>
                        <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/70">
                          {item.kind}
                        </span>
                      </Link>
                    </li>
                  ))
                )}
              </ul>
              <Link
                href="/admin/alle-leads"
                className="mt-2 inline-block text-sm text-[#63eca9] hover:underline"
              >
                Leadvault öffnen
              </Link>
            </article>
          ) : null}
          {!hide("top") ? (
            <article className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <h2 className="text-sm font-medium text-white">Therapeuten</h2>
              <p className="mt-1 text-xs text-white/45">
                Nach aktiven Klienten, aktueller Stand.
              </p>
              <ol className="mt-3 space-y-2">
                {data.topTherapists.length === 0 ? (
                  <li className="py-4 text-sm text-white/45">
                    Noch keine Klienten zugewiesen.
                  </li>
                ) : (
                  data.topTherapists.map((person, index) => (
                    <li key={person.href}>
                      <Link
                        href={person.href}
                        className="flex items-center gap-3 rounded-xl border border-white/8 px-3 py-2 hover:border-[#63eca9]/40"
                      >
                        <span className="w-5 text-sm text-white/35">{index + 1}</span>
                        <span className="min-w-0 flex-1 truncate text-sm text-white">
                          {person.name}
                        </span>
                        <span className="text-sm text-[#63eca9]">
                          {person.clients}{" "}
                          {person.clients === 1 ? "Klient" : "Klienten"}
                        </span>
                      </Link>
                    </li>
                  ))
                )}
              </ol>
              <Link
                href="/admin/therapists/overview"
                className="mt-3 inline-block text-sm text-[#63eca9] hover:underline"
              >
                Alle Therapeuten ansehen
              </Link>
            </article>
          ) : null}
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {QUICK_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-2xl border px-4 py-4 text-sm font-medium text-white transition ${TONE[link.tone]}`}
          >
            {link.title}
          </Link>
        ))}
      </section>
    </div>
  );
}

function Donut({ slices, total }: { slices: CockpitSlice[]; total: number }) {
  let acc = 0;
  const stops =
    total === 0
      ? ["rgba(255,255,255,0.08) 0% 100%"]
      : slices.map((slice) => {
          const start = (acc / total) * 100;
          acc += slice.value;
          const end = (acc / total) * 100;
          return `${slice.color} ${start}% ${end}%`;
        });

  return (
    <div
      className="relative h-36 w-36 shrink-0 rounded-full"
      style={{ background: `conic-gradient(${stops.join(",")})` }}
      aria-hidden
    >
      <div className="absolute inset-[18px] flex flex-col items-center justify-center rounded-full bg-[#0b0d14] text-center">
        <div className="text-xl font-semibold text-white">{total}</div>
        <div className="text-[10px] text-white/45">neu</div>
      </div>
    </div>
  );
}

function TrendChart({ points }: { points: CockpitPoint[] }) {
  if (points.length === 0) {
    return (
      <p className="py-10 text-sm text-white/45">Im Zeitraum keine neuen Akten.</p>
    );
  }

  const w = 640;
  const h = 210;
  const pad = { l: 32, r: 8, t: 16, b: 28 };
  const max = Math.max(1, ...points.flatMap((point) => [point.leads, point.clients]));
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;
  const x = (index: number) =>
    pad.l + (points.length <= 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
  const y = (value: number) => pad.t + innerH - (value / max) * innerH;
  const line = (key: "leads" | "clients") =>
    points
      .map(
        (point, index) =>
          `${index === 0 ? "M" : "L"} ${x(index).toFixed(1)} ${y(point[key]).toFixed(1)}`
      )
      .join(" ");

  const labelEvery = points.length > 16 ? Math.ceil(points.length / 6) : points.length > 8 ? 2 : 1;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-auto w-full" role="img">
      <title>Neue Leads und Klienten im Zeitraum</title>
      {[0, 0.5, 1].map((step) => {
        const yy = y(max * step);
        return (
          <g key={step}>
            <line
              x1={pad.l}
              x2={w - pad.r}
              y1={yy}
              y2={yy}
              stroke="rgba(255,255,255,0.08)"
            />
            <text x={0} y={yy + 4} fill="rgba(255,255,255,0.35)" fontSize="11">
              {Math.round(max * step)}
            </text>
          </g>
        );
      })}
      <path d={line("leads")} fill="none" stroke="#63eca9" strokeWidth="2.5" />
      <path d={line("clients")} fill="none" stroke="#7aa2ff" strokeWidth="2.5" />
      {points.map((point, index) =>
        index % labelEvery === 0 || index === points.length - 1 ? (
          <text
            key={point.label + index}
            x={x(index)}
            y={h - 6}
            textAnchor="middle"
            fill="rgba(255,255,255,0.4)"
            fontSize="11"
          >
            {point.label}
          </text>
        ) : null
      )}
    </svg>
  );
}
