"use client";

import type { CSSProperties } from "react";
import { SimpleRichTextEditor } from "@/components/ui/SimpleRichTextEditor";
import { DarkMenuSelect } from "@/components/ui/DarkMenuSelect";
import {
  packSessionNote,
  stripSessionNoteHtml,
  type SessionNoteTitleStyle,
} from "@/lib/sessionNoteHtml";

const TITLE_COLORS = [
  { label: "Weiß", color: "#ffffff" },
  { label: "Grün", color: "#63eca9" },
  { label: "Rot", color: "#f87171" },
  { label: "Orange", color: "#e8a04a" },
  { label: "Blau", color: "#5b8fd9" },
];

const SIZE_STEPS = ["sm", "md", "lg"] as const;

type Props = {
  title: string;
  bodyHtml: string;
  titleStyle: SessionNoteTitleStyle;
  onTitleChange: (title: string) => void;
  onBodyChange: (html: string) => void;
  onTitleStyleChange: (style: SessionNoteTitleStyle) => void;
  onSave: () => void;
  onCancel?: () => void;
  pending?: boolean;
  compact?: boolean;
  hint?: string;
  saveLabel?: string;
};

export function SessionNoteComposer({
  title,
  bodyHtml,
  titleStyle,
  onTitleChange,
  onBodyChange,
  onTitleStyleChange,
  onSave,
  onCancel,
  pending = false,
  compact = false,
  hint = "Private Therapeuten-Notiz (Klient sieht das nicht).",
  saveLabel = "Notiz speichern",
}: Props) {
  const canSave =
    Boolean(title.trim()) || Boolean(stripSessionNoteHtml(bodyHtml));

  const previewStyle: CSSProperties = {
    color: titleStyle.color || "#ffffff",
    fontSize:
      titleStyle.fontSize === "sm"
        ? "0.95rem"
        : titleStyle.fontSize === "lg"
          ? "1.3rem"
          : "1.1rem",
    fontWeight: 700,
    textDecoration: titleStyle.underline === false ? "none" : "underline",
    textUnderlineOffset: "0.18em",
  };

  const colorValue = titleStyle.color || "#ffffff";
  const sizeValue = titleStyle.fontSize ?? "md";
  const sizeIndex = Math.max(0, SIZE_STEPS.indexOf(sizeValue as typeof SIZE_STEPS[number]));

  const stepSize = (dir: -1 | 1) => {
    const next = SIZE_STEPS[Math.min(SIZE_STEPS.length - 1, Math.max(0, sizeIndex + dir))];
    onTitleStyleChange({ ...titleStyle, fontSize: next });
  };

  return (
    <div
      className={`space-y-3 rounded-2xl border border-white/12 bg-white/[0.03] ${
        compact ? "rounded-xl p-2" : "p-4"
      }`}
    >
      {!compact ? <p className="text-sm text-white/60">{hint}</p> : null}
      <label className="block space-y-1.5">
        <span className="text-[11px] uppercase tracking-wide text-white/40">
          Überschrift (optional)
        </span>
        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder="z. B. Hausaufgabe, Stärken …"
          className="w-full rounded-xl border border-white/15 bg-[#0e1116] px-3 py-2 text-sm text-white placeholder:text-white/30 outline-none focus:border-[#63eca9]/40"
          style={title.trim() ? previewStyle : undefined}
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <DarkMenuSelect
          compact
          swatchOnly
          value={colorValue}
          options={TITLE_COLORS.map((c) => ({
            value: c.color,
            label: c.label,
            leading: (
              <span
                className="inline-block h-4 w-6 shrink-0 rounded-sm border border-white/25"
                style={{ backgroundColor: c.color }}
                aria-hidden
              />
            ),
          }))}
          onChange={(color) =>
            onTitleStyleChange({ ...titleStyle, color })
          }
        />

        <div className="inline-flex items-center gap-0.5 rounded-xl border border-white/15 bg-[#0e1116] p-0.5">
          <button
            type="button"
            title="Schriftgröße verkleinern"
            aria-label="Schriftgröße verkleinern"
            disabled={sizeIndex <= 0}
            onClick={() => stepSize(-1)}
            className="relative rounded-lg px-2.5 py-1.5 text-white/75 transition hover:bg-white/10 disabled:opacity-30"
          >
            <span className="text-[11px] font-semibold leading-none">A</span>
            <span
              className="absolute right-1 top-1 text-[7px] leading-none text-[#63eca9]"
              aria-hidden
            >
              ▾
            </span>
          </button>
          <button
            type="button"
            title="Schriftgröße vergrößern"
            aria-label="Schriftgröße vergrößern"
            disabled={sizeIndex >= SIZE_STEPS.length - 1}
            onClick={() => stepSize(1)}
            className="relative rounded-lg px-2.5 py-1.5 text-white/75 transition hover:bg-white/10 disabled:opacity-30"
          >
            <span className="text-[15px] font-semibold leading-none">A</span>
            <span
              className="absolute right-1 top-0.5 text-[7px] leading-none text-[#63eca9]"
              aria-hidden
            >
              ▴
            </span>
          </button>
        </div>

        <button
          type="button"
          title="Unterstreichen"
          onClick={() =>
            onTitleStyleChange({
              ...titleStyle,
              underline: titleStyle.underline === false,
            })
          }
          className={`rounded-xl border px-3 py-1.5 text-xs underline ${
            titleStyle.underline !== false
              ? "border-[#63eca9]/40 bg-[#63eca9]/15 text-[#63eca9]"
              : "border-white/15 bg-[#0e1116] text-white/55 hover:text-white/80"
          }`}
        >
          U
        </button>
      </div>

      <SimpleRichTextEditor
        value={bodyHtml}
        onChange={onBodyChange}
        placeholder="Inhalt: Stichpunkte mit „-“ oder „1.“, Farben, Links …"
        minHeight={compact ? 100 : 120}
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending || !canSave}
          onClick={onSave}
          className="rounded-full bg-[#63eca9] px-5 py-2 text-sm font-medium text-black disabled:opacity-40"
        >
          {pending ? "Speichert…" : saveLabel}
        </button>
        {onCancel ? (
          <button
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="rounded-full border border-white/15 px-4 py-2 text-sm text-white/60 hover:bg-white/5"
          >
            Abbrechen
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function composeSessionNoteHtml(
  title: string,
  bodyHtml: string,
  titleStyle?: SessionNoteTitleStyle
) {
  return packSessionNote(title, bodyHtml, titleStyle);
}
