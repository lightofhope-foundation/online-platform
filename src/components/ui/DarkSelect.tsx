"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type DarkSelectOption = {
  value: string;
  label: string;
};

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: DarkSelectOption[];
  placeholder?: string;
  className?: string;
  /** Empty row at top (value "") */
  emptyLabel?: string;
  disabled?: boolean;
  "aria-label"?: string;
};

type MenuPos = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
};

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={`shrink-0 text-white/45 transition ${open ? "rotate-180" : ""}`}
    >
      <path
        d="M6 9l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function computePos(trigger: HTMLElement): MenuPos {
  const rect = trigger.getBoundingClientRect();
  const gap = 4;
  const preferred = 224; // ~max-h-56
  const spaceBelow = window.innerHeight - rect.bottom - gap - 8;
  const spaceAbove = rect.top - gap - 8;
  const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(
    120,
    Math.min(preferred, openUp ? spaceAbove : spaceBelow)
  );
  return {
    top: openUp ? rect.top - gap : rect.bottom + gap,
    left: rect.left,
    width: rect.width,
    maxHeight,
    openUp,
  };
}

/**
 * Custom select with dark panel — avoids native OS white dropdown popups.
 * Menu portals to document.body so parent overflow:hidden cannot clip it.
 */
export function DarkSelect({
  value,
  onChange,
  options,
  placeholder = "— wählen —",
  className = "",
  emptyLabel,
  disabled = false,
  "aria-label": ariaLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selected =
    options.find((o) => o.value === value) ??
    (value.trim() ? { value, label: value } : null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPos(null);
      return;
    }
    const update = () => {
      if (triggerRef.current) setPos(computePos(triggerRef.current));
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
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

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  const menu =
    open && mounted && pos
      ? createPortal(
          <ul
            ref={menuRef}
            id={listId}
            role="listbox"
            className="loh-scroll fixed z-[200] overflow-auto rounded-lg border border-white/15 bg-[#14161c] py-1 shadow-xl shadow-black/50"
            style={{
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              ...(pos.openUp
                ? { bottom: window.innerHeight - pos.top, top: "auto" }
                : { top: pos.top }),
            }}
          >
            {emptyLabel !== undefined ? (
              <li role="option" aria-selected={value === ""}>
                <button
                  type="button"
                  className={`block w-full px-3 py-2 text-left text-sm transition hover:bg-white/[0.08] ${
                    value === "" ? "text-[#63eca9]" : "text-white/55"
                  }`}
                  onClick={() => pick("")}
                >
                  {emptyLabel === "—" || emptyLabel.startsWith("—")
                    ? "—"
                    : emptyLabel}
                </button>
              </li>
            ) : null}
            {options.map((o) => {
              const active = o.value === value;
              return (
                <li key={o.value} role="option" aria-selected={active}>
                  <button
                    type="button"
                    className={`block w-full px-3 py-2 text-left text-sm transition hover:bg-white/[0.08] ${
                      active ? "bg-white/[0.06] text-[#63eca9]" : "text-white/85"
                    }`}
                    onClick={() => pick(o.value)}
                  >
                    {o.label}
                  </button>
                </li>
              );
            })}
            {options.length === 0 ? (
              <li className="px-3 py-2 text-sm text-white/40">Keine Einträge</li>
            ) : null}
          </ul>,
          document.body
        )
      : null;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/15 bg-black/35 px-3 py-2 text-left text-sm text-white outline-none transition hover:border-white/25 focus:border-[#63eca9]/45 disabled:opacity-50"
      >
        <span className={selected ? "truncate text-white" : "truncate text-white/45"}>
          {selected?.label ??
            (emptyLabel !== undefined && !value ? "—" : placeholder)}
        </span>
        <Chevron open={open} />
      </button>
      {menu}
    </div>
  );
}
