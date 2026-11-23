"use client";

import { useState, useTransition } from "react";
import { staffSetTherapyCompleted } from "@/app/actions/therapyCompleted";

type Props = {
  clientId: string;
  initialCompleted: boolean;
};

export function TherapyCompletedSwitch({
  clientId,
  initialCompleted,
}: Props) {
  const [completed, setCompleted] = useState(initialCompleted);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-white">Therapie abgeschlossen</p>
          <p className="mt-0.5 text-xs text-white/45">
            Aktiviert → erscheint unter „Archiviert“ bei Meine Klienten.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={completed}
          disabled={pending}
          onClick={() => {
            const next = !completed;
            setError(null);
            startTransition(async () => {
              const res = await staffSetTherapyCompleted(clientId, next);
              if (!res.ok) {
                setError(res.error);
                return;
              }
              setCompleted(next);
            });
          }}
          className={[
            "relative h-7 w-12 shrink-0 rounded-full transition",
            completed ? "bg-[#63eca9]" : "bg-white/20",
            pending ? "opacity-60" : "",
          ].join(" ")}
        >
          <span
            className={[
              "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition",
              completed ? "left-5" : "left-0.5",
            ].join(" ")}
          />
        </button>
      </div>
      {error ? <p className="mt-2 text-xs text-red-300">{error}</p> : null}
    </div>
  );
}
