"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type DarkMenuOption = {
  value: string;
  label: string;
  /** Optional swatch / leading node in trigger + list */
  leading?: ReactNode;
};

type Props = {
  value: string;
  options: DarkMenuOption[];
  onChange: (value: string) => void;
  label?: string;
  disabled?: boolean;
  className?: string;
  /** Compact trigger for toolbars */
  compact?: boolean;
  /** Only show leading swatch (no text labels) — for color pickers */
  swatchOnly?: boolean;
};

/**
 * Custom dropdown — no native &lt;select&gt; (avoids white OS menus).
 * Dark LOH styling: charcoal panel, mint focus.
 */
export function DarkMenuSelect({
  value,
  options,
  onChange,
  label,
  disabled = false,
  className = "",
  compact = false,
  swatchOnly = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label ? (
        <span className="mb-1 block text-[10px] uppercase tracking-wide text-white/40">
          {label}
        </span>
      ) : null}
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#0e1116] text-left text-white shadow-inner outline-none transition hover:border-white/25 focus:border-[#63eca9]/45 disabled:opacity-40 ${
          swatchOnly
            ? "w-auto px-2 py-1.5"
            : `w-full ${compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-sm"}`
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected?.leading}
          {!swatchOnly ? (
            <span className="truncate">{selected?.label ?? "—"}</span>
          ) : null}
        </span>
        {!swatchOnly ? (
          <span className="shrink-0 text-white/40" aria-hidden>
            {open ? "▴" : "▾"}
          </span>
        ) : (
          <span className="shrink-0 text-[10px] text-white/40" aria-hidden>
            {open ? "▴" : "▾"}
          </span>
        )}
      </button>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          className={`absolute z-50 mt-1 overflow-auto rounded-xl border border-white/15 bg-[#12151c] py-1 shadow-2xl shadow-black/50 ${
            swatchOnly
              ? "left-0 flex max-h-none w-auto flex-row flex-wrap gap-1 p-1.5"
              : "left-0 right-0 max-h-56"
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  title={opt.label}
                  aria-label={opt.label}
                  className={
                    swatchOnly
                      ? `rounded-md p-1 transition ${
                          active
                            ? "ring-2 ring-[#63eca9]"
                            : "hover:bg-white/[0.08]"
                        }`
                      : `flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition ${
                          active
                            ? "bg-[#63eca9]/15 text-[#63eca9]"
                            : "text-white/80 hover:bg-white/[0.06] hover:text-white"
                        }`
                  }
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  {opt.leading}
                  {!swatchOnly ? opt.label : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
