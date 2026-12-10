"use client";

import { useState } from "react";
import { formatGermanDateTime } from "@/lib/clientId";
import {
  sessionNoteNeedsCollapse,
  unpackSessionNote,
} from "@/lib/sessionNoteHtml";
import { PencilIcon, TrashIcon } from "@/components/icons/Icons";
import { ConfirmModal } from "@/components/ui/ConfirmModal";

type Props = {
  html: string;
  createdAt: string;
  authorLabel?: string | null;
  compact?: boolean;
  canManage?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function SessionPrivateNoteCard({
  html,
  createdAt,
  authorLabel,
  compact = false,
  canManage = false,
  onEdit,
  onDelete,
}: Props) {
  const { title, bodyHtml, hasStructuredTitle, titleStyle } =
    unpackSessionNote(html);
  const needsCollapse = sessionNoteNeedsCollapse(bodyHtml);
  const [open, setOpen] = useState(!needsCollapse);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const clamped = needsCollapse && !open;

  return (
    <article
      className={`overflow-hidden border border-white/10 ${
        compact
          ? "rounded-xl bg-black/30 px-3 py-2.5"
          : "rounded-2xl bg-white/[0.03] px-4 py-3"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-[10px] text-white/35 sm:text-xs sm:text-white/40">
          {formatGermanDateTime(createdAt)}
          {authorLabel ? ` · ${authorLabel}` : ""}
        </div>
        {canManage ? (
          <div className="flex shrink-0 items-center gap-0.5">
            {onEdit ? (
              <button
                type="button"
                onClick={onEdit}
                title="Bearbeiten"
                aria-label="Notiz bearbeiten"
                className="rounded-lg p-1.5 text-white/45 transition hover:bg-white/10 hover:text-white/85"
              >
                <PencilIcon size={14} />
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                title="Löschen"
                aria-label="Notiz löschen"
                className="rounded-lg p-1.5 text-red-400 transition hover:bg-red-500/15 hover:text-red-300"
              >
                <TrashIcon size={14} />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {hasStructuredTitle && title ? (
        <p
          className={`mt-1 ${compact ? "leading-snug" : ""}`}
          style={{
            color: titleStyle.color || "#ffffff",
            fontSize:
              titleStyle.fontSize === "sm"
                ? "0.95rem"
                : titleStyle.fontSize === "lg"
                  ? "1.3rem"
                  : "1.1rem",
            fontWeight: 700,
            textDecoration:
              titleStyle.underline === false ? "none" : "underline",
            textUnderlineOffset: "0.18em",
          }}
        >
          {title}
        </p>
      ) : null}

      <div
        className={`session-note-prose mt-1.5 text-sm text-white/85 ${
          clamped
            ? compact
              ? "session-note-preview-clamp-sm"
              : "session-note-preview-clamp"
            : ""
        }`}
        dangerouslySetInnerHTML={{ __html: bodyHtml }}
      />

      {needsCollapse ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-2 text-[11px] font-medium text-[#63eca9]/90 hover:text-[#63eca9]"
          aria-expanded={open}
        >
          {open ? "Weniger anzeigen" : "Mehr anzeigen"}
        </button>
      ) : null}

      <ConfirmModal
        open={confirmOpen}
        title="Notiz löschen?"
        message="Diese Notiz wird dauerhaft entfernt. Das kann nicht rückgängig gemacht werden."
        confirmLabel="Löschen"
        cancelLabel="Abbrechen"
        danger
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onDelete?.();
        }}
      />
    </article>
  );
}
