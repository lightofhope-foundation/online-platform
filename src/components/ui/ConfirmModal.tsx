"use client";

import { useEffect } from "react";

type Props = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Bestätigen",
  cancelLabel = "Abbrechen",
  danger = false,
  pending = false,
  onConfirm,
  onCancel,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, pending, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[3px]"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !pending) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal
        aria-labelledby="confirm-modal-title"
        className="w-full max-w-md rounded-2xl border border-white/15 bg-[#14161c] p-5 shadow-2xl shadow-black/50"
      >
        <h2
          id="confirm-modal-title"
          className="text-base font-semibold text-white"
        >
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-white/60">{message}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm text-white/70 hover:bg-white/[0.08] disabled:opacity-40"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className={`rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-40 ${
              danger
                ? "bg-red-500/90 text-white hover:bg-red-500"
                : "bg-[#63eca9] text-black hover:bg-[#7af0b6]"
            }`}
          >
            {pending ? "Bitte warten…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
