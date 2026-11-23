"use client";

import { useState, useTransition } from "react";
import { staffSetClientOnHold } from "@/app/actions/clientOnHold";

type Props = {
  clientId: string;
  initialOnHold: boolean;
};

export function ClientOnHoldSwitch({ clientId, initialOnHold }: Props) {
  const [onHold, setOnHold] = useState(initialOnHold);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-white">On hold</p>
          <p className="mt-0.5 text-xs text-white/45">
            Pause (Krankheit, Schwangerschaft, …) — erscheint in Listen als
            (Name).
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={onHold}
          disabled={pending}
          onClick={() => {
            const next = !onHold;
            setError(null);
            startTransition(async () => {
              const res = await staffSetClientOnHold(clientId, next);
              if (!res.ok) {
                setError(res.error);
                return;
              }
              setOnHold(next);
            });
          }}
          className={[
            "relative h-7 w-12 shrink-0 rounded-full transition",
            onHold ? "bg-[#9aa4b2]" : "bg-white/20",
            pending ? "opacity-60" : "",
          ].join(" ")}
        >
          <span
            className={[
              "absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition",
              onHold ? "left-5" : "left-0.5",
            ].join(" ")}
          />
        </button>
      </div>
      {error ? <p className="mt-2 text-xs text-red-300">{error}</p> : null}
    </div>
  );
}
