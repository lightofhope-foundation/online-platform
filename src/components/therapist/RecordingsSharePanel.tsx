"use client";

import { useState, useTransition } from "react";
import { CopyIcon } from "@/components/icons/Icons";
import {
  getOrCreateRecordingsShareLink,
  regenerateRecordingsShareLink,
} from "@/app/therapist/clients/[slug]/sitzungsaufnahmen/actions";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

type Props = {
  clientId: string;
  initialUrl: string | null;
};

export function RecordingsSharePanel({ clientId, initialUrl }: Props) {
  const [url, setUrl] = useState(initialUrl);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [pending, startTransition] = useTransition();

  const ensureAndCopy = () => {
    startTransition(async () => {
      setMessage(null);
      // Immer Server-URL (Prod) — Token bleibt gleich, auch lokal nicht umschreiben
      const res = await getOrCreateRecordingsShareLink(clientId);
      if (!res.ok) {
        setMessage(res.error);
        return;
      }
      setUrl(res.url);
      try {
        await navigator.clipboard.writeText(res.url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        window.prompt("Link kopieren:", res.url);
      }
    });
  };

  const rotate = () => {
    startTransition(async () => {
      setConfirmRotate(false);
      setMessage(null);
      const res = await regenerateRecordingsShareLink(clientId);
      if (!res.ok) {
        setMessage(res.error);
        return;
      }
      setUrl(res.url);
      setMessage("Neuer Link erzeugt. Der alte Gesamtlink ist ungültig.");
      try {
        await navigator.clipboard.writeText(res.url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        /* ignore */
      }
    });
  };

  return (
    <section className="rounded-2xl border border-[#63eca9]/25 bg-[#63eca9]/[0.06] px-5 py-4">
      <h2 className="text-base font-semibold text-white">
        Gesamtlink für den Klienten
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-white/55">
        Diesen einen Link einmal schicken — er bleibt gültig von der ersten bis
        zur letzten Aufnahme. Neue Videos erscheinen automatisch (wenn
        freigegeben). Nur „Neuen Link erzeugen“ macht den alten ungültig.
      </p>

      {url ? (
        <p className="mt-3 break-all rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs text-white/70">
          {url}
        </p>
      ) : (
        <p className="mt-3 text-sm text-white/40">
          Noch kein Link — mit „Link kopieren“ erzeugen.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={ensureAndCopy}
          className="inline-flex items-center gap-2 rounded-xl border border-[#63eca9]/40 bg-[#63eca9]/15 px-4 py-2 text-sm text-[#63eca9] hover:bg-[#63eca9]/25 disabled:opacity-50"
        >
          <CopyIcon size={16} />
          {copied ? "Kopiert" : "Link kopieren"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirmRotate(true)}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white/70 hover:bg-white/5 disabled:opacity-50"
        >
          Neuen Link erzeugen
        </button>
      </div>

      {message ? (
        <p className="mt-2 text-xs text-white/50">{message}</p>
      ) : null}

      <ConfirmModal
        open={confirmRotate}
        title="Neuen Gesamtlink erzeugen?"
        message="Der bisherige Link funktioniert danach nicht mehr."
        confirmLabel="Neuen Link erzeugen"
        onConfirm={rotate}
        onCancel={() => setConfirmRotate(false)}
      />
    </section>
  );
}
