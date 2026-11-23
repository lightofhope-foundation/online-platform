import type { AkteHistoryEntry } from "@/lib/akteHistory";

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
        <li
          key={e.id}
          className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-white">{e.label}</p>
            <time className="text-xs text-white/40">{fmt(e.at)}</time>
          </div>
          <p className="mt-1 text-xs text-white/50">
            {e.actorLabel ?? "System"}
            {e.detail ? ` · ${e.detail}` : ""}
          </p>
          {e.diffs && e.diffs.length > 0 ? (
            <ul className="mt-2 space-y-1 border-t border-white/8 pt-2">
              {e.diffs.map((d) => (
                <li key={d.field} className="text-xs text-white/55">
                  <span className="text-white/75">{d.field}</span>
                  {": "}
                  <span className="text-white/35 line-through">{d.from}</span>
                  {" → "}
                  <span className="text-[#63eca9]/90">{d.to}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
