"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markLeadLost } from "@/app/setter/actions";
import { SOFT_RELEASE } from "@/lib/softRelease";

type LeadLifecycleActionsProps = {
  clientUserId: string;
};

export function LeadLifecycleActions({ clientUserId }: LeadLifecycleActionsProps) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const runLost = () => {
    setMessage(null);
    startTransition(async () => {
      const result = await markLeadLost(clientUserId);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setMessage("Lead als verloren markiert.");
      router.refresh();
    });
  };

  return (
    <section className="rounded-[20px] border border-white/12 bg-white/[0.03] p-5">
      <h2 className="mb-1 text-lg font-medium text-white">Lead-Status</h2>
      <p className="mb-4 text-sm text-white/50">
        {SOFT_RELEASE.convertLeadButton
          ? "Lead zum Klienten machen oder als verloren markieren."
          : "Therapeut zuweisen macht den Lead zum Klienten. Optional: als verloren markieren."}
      </p>
      <div className="flex flex-wrap gap-3">
        {SOFT_RELEASE.convertLeadButton ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setMessage(
                "Bitte Therapeut zuweisen — das macht den Lead automatisch zum Klienten."
              );
            }}
            className="rounded-full bg-[#63eca9] px-5 py-2 text-sm font-medium text-black disabled:opacity-50"
          >
            Zum Klienten machen
          </button>
        ) : null}
        <button
          type="button"
          disabled={pending}
          onClick={runLost}
          className="rounded-full border border-red-400/40 bg-red-400/10 px-5 py-2 text-sm text-red-100 disabled:opacity-50"
        >
          Als verloren markieren
        </button>
      </div>
      {message ? (
        <p
          className={`mt-3 text-sm ${
            message.toLowerCase().includes("fehl") ||
            message.toLowerCase().includes("nur")
              ? "text-red-300"
              : "text-[#63eca9]"
          }`}
        >
          {message}
        </p>
      ) : null}
    </section>
  );
}
