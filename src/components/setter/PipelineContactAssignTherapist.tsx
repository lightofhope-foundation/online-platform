"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { assignTherapistToPipelineContact } from "@/app/setter/pipelineActions";
import type { TherapistOption } from "@/lib/adminTherapistData";

type Props = {
  notionPageId: string;
  isClient: boolean;
  lohUserId: string | null;
  therapists: TherapistOption[];
  currentTherapistNotion: string | null;
};

export function PipelineContactAssignTherapist({
  notionPageId,
  isClient,
  lohUserId,
  therapists,
  currentTherapistNotion,
}: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (isClient && lohUserId) {
    return (
      <div className="rounded-2xl border border-[#63eca9]/25 bg-[#63eca9]/08 px-4 py-3 text-sm text-[#63eca9]">
        Bereits Klient in LOH
        {currentTherapistNotion ? ` · Notion-Therapeut: ${currentTherapistNotion}` : ""}.
        Akte:{" "}
        <a
          href={`/setter/users/${lohUserId.toLowerCase()}`}
          className="underline hover:text-white"
        >
          öffnen
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-white/12 bg-white/[0.03] p-4">
      <div>
        <h3 className="text-sm font-medium text-white">Therapeut zuweisen (nur LOH)</h3>
        <p className="mt-1 text-xs text-white/45">
          Kontakt wird automatisch zum Klienten. Notion wird vorerst nicht beschrieben.
        </p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1 space-y-1 text-sm">
          <span className="text-white/60">Therapeut</span>
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-white"
          >
            <option value="">— wählen —</option>
            {therapists.map((t) => (
              <option key={t.user_id} value={t.user_id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={pending || !selected}
          onClick={() => {
            setMessage(null);
            startTransition(async () => {
              const result = await assignTherapistToPipelineContact(
                notionPageId,
                selected
              );
              if (!result.ok) {
                setMessage(result.error);
                return;
              }
              setMessage("Klient angelegt und Therapeut zugewiesen.");
              router.refresh();
            });
          }}
          className="rounded-full bg-[#63eca9] px-5 py-2 text-sm font-medium text-black disabled:opacity-50"
        >
          {pending ? "Speichern …" : "Zuweisen → Klient"}
        </button>
      </div>
      {message ? (
        <p
          className={`text-sm ${
            /fehl|ungültig|nicht/i.test(message) ? "text-red-400" : "text-[#63eca9]"
          }`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
