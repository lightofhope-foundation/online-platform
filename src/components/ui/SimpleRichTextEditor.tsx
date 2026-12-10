"use client";

import { useEffect, useRef } from "react";

type Props = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
};

const NOTE_COLORS: { label: string; color: string; title: string }[] = [
  { label: "A", color: "#f5f5f5", title: "Weiß" },
  { label: "A", color: "#63eca9", title: "Grün" },
  { label: "A", color: "#f87171", title: "Rot" },
  { label: "A", color: "#e8a04a", title: "Orange" },
  { label: "A", color: "#5b8fd9", title: "Blau" },
];

function closestBlock(
  node: Node | null,
  root: HTMLElement
): HTMLElement | null {
  let cur: Node | null = node;
  while (cur && cur !== root) {
    if (cur instanceof HTMLElement) {
      const tag = cur.tagName;
      if (
        tag === "P" ||
        tag === "DIV" ||
        tag === "LI" ||
        tag === "H1" ||
        tag === "H2" ||
        tag === "H3" ||
        tag === "H4"
      ) {
        return cur;
      }
    }
    cur = cur.parentNode;
  }
  return root;
}

/** „- “ / „1. “ am Zeilenanfang → Liste */
function tryAutoListOnSpace(root: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel?.rangeCount || !sel.isCollapsed) return false;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer)) return false;

  const block = closestBlock(range.startContainer, root);
  if (!block || block.closest("li")) return false;

  const pre = document.createRange();
  try {
    pre.setStart(block, 0);
    pre.setEnd(range.startContainer, range.startOffset);
  } catch {
    return false;
  }
  const prefix = pre.toString().replace(/\u00a0/g, " ").trimEnd();

  const bullet = prefix === "-" || prefix === "*" || prefix === "–";
  const numbered = /^1\.$/.test(prefix);
  if (!bullet && !numbered) return false;

  sel.removeAllRanges();
  sel.addRange(pre);
  document.execCommand("delete");
  document.execCommand(
    bullet ? "insertUnorderedList" : "insertOrderedList"
  );
  return true;
}

export function SimpleRichTextEditor({
  value,
  onChange,
  placeholder = "Notiz schreiben …",
  minHeight = 120,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value || "";
    }
  }, [value]);

  const emit = () => {
    if (ref.current) onChange(ref.current.innerHTML);
  };

  const run = (cmd: string, arg?: string) => {
    document.execCommand(cmd, false, arg);
    emit();
  };

  return (
    <div className="overflow-hidden rounded-xl border border-white/15 bg-black/35">
      <div className="flex flex-wrap items-center gap-1 border-b border-white/10 px-2 py-1.5">
        <ToolbarBtn
          label="B"
          title="Fett"
          onClick={() => run("bold")}
          className="font-bold"
        />
        <ToolbarBtn
          label="U"
          title="Unterstreichen"
          onClick={() => run("underline")}
          className="underline"
        />
        <ToolbarBtn
          label="•"
          title="Stichpunkte"
          onClick={() => run("insertUnorderedList")}
        />
        <ToolbarBtn
          label="1."
          title="Nummerierung"
          onClick={() => run("insertOrderedList")}
        />
        <ToolbarBtn
          label="Link"
          title="Link einfügen"
          onClick={() => {
            const url = window.prompt("URL (https://…)");
            if (url?.trim()) run("createLink", url.trim());
          }}
        />
        <span className="mx-1 h-4 w-px bg-white/15" aria-hidden />
        {NOTE_COLORS.map((c) => (
          <button
            key={c.color}
            type="button"
            title={c.title}
            aria-label={`Textfarbe ${c.title}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run("foreColor", c.color)}
            className="rounded-md px-1.5 py-1 text-xs font-semibold hover:bg-white/10"
            style={{ color: c.color }}
          >
            {c.label}
          </button>
        ))}
        <ToolbarBtn
          label="✕"
          title="Formatierung entfernen"
          onClick={() => run("removeFormat")}
        />
      </div>
      <div
        ref={ref}
        contentEditable
        role="textbox"
        aria-multiline
        data-placeholder={placeholder}
        className="session-note-prose max-w-none px-3 py-2 text-sm text-white outline-none empty:before:pointer-events-none empty:before:text-white/30 empty:before:content-[attr(data-placeholder)]"
        style={{ minHeight }}
        onInput={emit}
        onKeyDown={(e) => {
          if (e.key !== " " || !ref.current) return;
          if (tryAutoListOnSpace(ref.current)) {
            e.preventDefault();
            emit();
          }
        }}
      />
    </div>
  );
}

function ToolbarBtn({
  label,
  title,
  onClick,
  className = "",
}: {
  label: string;
  title: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded-md px-2 py-1 text-xs text-white/70 hover:bg-white/10 hover:text-white ${className}`}
    >
      {label}
    </button>
  );
}
