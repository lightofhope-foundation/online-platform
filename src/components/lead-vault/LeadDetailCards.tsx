"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type {
  AkteFileAttachment,
  CustomIntakeCard,
  LeadIntakeView,
} from "@/lib/leadVault";
import { normalizeAkteCardLayout } from "@/lib/leadVault";
import { PencilIcon } from "@/components/icons/Icons";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { DarkSelect } from "@/components/ui/DarkSelect";
import { AkteRichNote } from "@/components/lead-vault/AkteRichNote";
import { therapistSaveClientIntake } from "@/app/therapist/clients/[slug]/actions";
import { setterSaveClientIntake } from "@/app/setter/actions";
import { adminSaveClientIntake } from "@/app/admin/users/[slug]/info/actions";
import type { ClientIntakeData } from "@/app/setter/actions";
import type { IntakeStaffNameOptions } from "@/lib/intakeStaffOptions";

const ACCENT_CHOICES: { id: string; label: string; className: string }[] = [
  { id: "green", label: "Grün", className: "bg-[#5cb87a]" },
  { id: "blue", label: "Blau", className: "bg-[#5b8fd9]" },
  { id: "teal", label: "Türkis", className: "bg-[#4aabb8]" },
  { id: "orange", label: "Orange", className: "bg-[#e8a04a]" },
  { id: "yellow", label: "Gelb", className: "bg-[#d4b84a]" },
  { id: "brown", label: "Braun", className: "bg-[#a67c52]" },
  { id: "white", label: "Hell", className: "bg-white/40" },
];

type CardKey =
  | "daten"
  | "therapeut"
  | "probleme"
  | "side_note"
  | "goals"
  | "expectations"
  | "value_set"
  | "consequences"
  | `custom:${string}`;

type ColumnIndex = 0 | 1 | 2;
type Layout = [string[], string[], string[]];

function FieldRow({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  const v = value?.trim();
  return (
    <div className="grid grid-cols-[6.25rem_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[7rem_minmax(0,1fr)]">
      <span className="shrink-0 text-white/45">{label}</span>
      <span
        className={`min-w-0 break-words [overflow-wrap:anywhere] ${
          v ? "text-white/85" : "text-white/35"
        }`}
      >
        {v || "—"}
      </span>
    </div>
  );
}

function PlusIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FloppyIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M2.5 1.5h9.2L14 4.8V13.5a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M5 1.5v4h6v-4" stroke="currentColor" strokeWidth="1.2" />
      <path d="M4.5 10.5h7V14.5h-7z" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function SaveSpinner({ size = 15 }: { size?: number }) {
  return (
    <span
      className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent"
      style={{ width: size, height: size }}
      aria-hidden
    />
  );
}

function GrabIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <circle cx="5" cy="4" r="1.2" />
      <circle cx="11" cy="4" r="1.2" />
      <circle cx="5" cy="8" r="1.2" />
      <circle cx="11" cy="8" r="1.2" />
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="11" cy="12" r="1.2" />
    </svg>
  );
}

function CardShell({
  title,
  subtitle,
  accent,
  headerRight,
  dragHandle,
  children,
  style,
  setNodeRef,
  isDragging,
  defaultCollapsed = false,
  collapsible = false,
}: {
  title: string;
  subtitle?: string;
  accent: string;
  headerRight?: ReactNode;
  dragHandle?: ReactNode;
  children: ReactNode;
  style?: React.CSSProperties;
  setNodeRef?: (node: HTMLElement | null) => void;
  isDragging?: boolean;
  defaultCollapsed?: boolean;
  collapsible?: boolean;
}) {
  const [open, setOpen] = useState(!defaultCollapsed);
  const showBody = !collapsible || open;

  return (
    <section
      ref={setNodeRef}
      style={style}
      className={`overflow-hidden rounded-xl border border-white/12 bg-white/[0.04] shadow-sm ${
        isDragging ? "opacity-40 ring-1 ring-[#63eca9]/40" : ""
      }`}
    >
      <div className={`h-1.5 w-full ${accent}`} />
      <div className="flex items-start justify-between gap-2 border-b border-white/8 px-4 py-3">
        <div className="flex min-w-0 items-start gap-2">
          {dragHandle}
          {collapsible ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="min-w-0 text-left"
              aria-expanded={open}
            >
              <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                <span
                  className={`inline-block text-white/50 transition ${
                    open ? "rotate-90" : ""
                  }`}
                  aria-hidden
                >
                  ▸
                </span>
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-0.5 text-xs text-white/45">{subtitle}</p>
              ) : null}
            </button>
          ) : (
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">{title}</h2>
              {subtitle ? (
                <p className="mt-0.5 text-xs text-white/45">{subtitle}</p>
              ) : null}
            </div>
          )}
        </div>
        {headerRight ? <div className="shrink-0">{headerRight}</div> : null}
      </div>
      {showBody ? (
        <div className="space-y-2 px-4 py-3 text-sm text-white/80">{children}</div>
      ) : null}
    </section>
  );
}

function fieldClass() {
  return "w-full rounded-lg border border-white/15 bg-black/35 px-3 py-2 text-sm text-white placeholder:text-white/30";
}

function nameOptions(names: string[], current?: string | null) {
  const set = new Set(names.filter(Boolean));
  if (current?.trim()) set.add(current.trim());
  return [...set]
    .sort((a, b) => a.localeCompare(b, "de"))
    .map((n) => ({ value: n, label: n }));
}

function findColumn(layout: Layout, id: string): ColumnIndex | null {
  for (let i = 0; i < 3; i++) {
    if (layout[i as ColumnIndex].includes(id)) return i as ColumnIndex;
  }
  return null;
}

function SortableAkteCard({
  id,
  canDrag,
  children,
}: {
  id: string;
  canDrag: boolean;
  children: (opts: {
    setNodeRef: (node: HTMLElement | null) => void;
    style: React.CSSProperties;
    isDragging: boolean;
    dragHandle: ReactNode;
  }) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !canDrag });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const dragHandle = canDrag ? (
    <button
      type="button"
      className="mt-0.5 cursor-grab touch-none rounded-md p-1 text-white/35 hover:bg-white/10 hover:text-white/70 active:cursor-grabbing"
      title="Ziehen"
      aria-label="Karte verschieben"
      {...attributes}
      {...listeners}
    >
      <GrabIcon />
    </button>
  ) : null;

  return <>{children({ setNodeRef, style, isDragging, dragHandle })}</>;
}

function ColumnDroppable({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`min-w-0 space-y-4 rounded-2xl p-1 transition ${
        isOver ? "bg-[#63eca9]/08 ring-1 ring-[#63eca9]/25" : ""
      }`}
    >
      {children}
    </div>
  );
}

type Props = {
  name: string;
  clientId: string | null;
  accessRevoked: boolean;
  intake: LeadIntakeView;
  eyebrow?: string;
  statusHint?: string | null;
  pipelineStatus?: "lead" | "client" | "lost" | null;
  showTitle?: boolean;
  editable?: boolean;
  saveVia?: "therapist" | "setter" | "admin";
  staffOptions?: IntakeStaffNameOptions;
};

export function LeadDetailCards({
  name,
  clientId,
  accessRevoked,
  intake: initial,
  eyebrow = "Lead",
  statusHint,
  pipelineStatus = null,
  showTitle = true,
  editable = false,
  saveVia = "therapist",
  staffOptions: staffOptionsProp,
}: Props) {
  const [data, setData] = useState<LeadIntakeView>(initial);
  const [editing, setEditing] = useState<CardKey | null>(null);
  const [draft, setDraft] = useState<LeadIntakeView>(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [addFieldOpen, setAddFieldOpen] = useState<ColumnIndex | null>(null);
  const [newFieldTitle, setNewFieldTitle] = useState("");
  const [newFieldAccent, setNewFieldAccent] = useState(ACCENT_CHOICES[0].className);
  const [staffOptions, setStaffOptions] = useState<
    IntakeStaffNameOptions | undefined
  >(staffOptionsProp);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [removeCardId, setRemoveCardId] = useState<string | null>(null);

  const layout = useMemo(
    () => normalizeAkteCardLayout(data.card_layout, data.custom_cards),
    [data.card_layout, data.custom_cards]
  );

  useEffect(() => {
    if (staffOptionsProp) {
      setStaffOptions(staffOptionsProp);
      return;
    }
    if (!editable) return;
    let cancelled = false;
    void fetch("/api/staff/intake-options")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: IntakeStaffNameOptions | null) => {
        if (!cancelled && json) setStaffOptions(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [editable, staffOptionsProp]);

  const persist = useCallback(
    async (next: LeadIntakeView, closeEdit = true) => {
      if (!clientId || !editable) return;
      setSaving(true);
      setMessage("Speichert …");
      try {
        const payload = next as ClientIntakeData;
        const result =
          saveVia === "setter"
            ? await setterSaveClientIntake(clientId, payload)
            : saveVia === "admin"
              ? await adminSaveClientIntake(clientId, next)
              : await therapistSaveClientIntake(clientId, next);
        if (result.ok) {
          setData(next);
          if (closeEdit) setEditing(null);
          setMessage("Gespeichert.");
          window.setTimeout(() => {
            setMessage((m) => (m === "Gespeichert." ? null : m));
          }, 2500);
        } else {
          setMessage(result.error);
        }
      } catch (e) {
        setMessage(e instanceof Error ? e.message : "Speichern fehlgeschlagen");
      } finally {
        setSaving(false);
      }
    },
    [clientId, editable, saveVia]
  );

  const persistLayout = useCallback(
    (nextLayout: Layout, customs?: CustomIntakeCard[]) => {
      const custom_cards = (customs ?? data.custom_cards ?? []).map((c) => {
        const id = `custom:${c.id}`;
        let column: ColumnIndex = c.column;
        for (let col = 0; col < 3; col++) {
          if (nextLayout[col as ColumnIndex].includes(id)) {
            column = col as ColumnIndex;
            break;
          }
        }
        return { ...c, column };
      });
      const next: LeadIntakeView = {
        ...data,
        card_layout: nextLayout,
        custom_cards,
      };
      setData(next);
      setDraft(next);
      persist(next, false);
    },
    [data, persist]
  );

  const startEdit = (key: CardKey) => {
    setDraft(data);
    setEditing(key);
    setMessage(null);
  };

  const cancelEdit = () => {
    setEditing(null);
    setDraft(data);
  };

  const save = () => {
    persist(draft);
  };

  const openAddField = (column: ColumnIndex) => {
    if (!editable) return;
    setNewFieldTitle("");
    setNewFieldAccent(ACCENT_CHOICES[0].className);
    setAddFieldOpen(column);
  };

  const confirmAddField = () => {
    if (addFieldOpen === null || !newFieldTitle.trim()) return;
    const card: CustomIntakeCard = {
      id: `c_${Date.now().toString(36)}`,
      column: addFieldOpen,
      title: newFieldTitle.trim(),
      body: "",
      accent: newFieldAccent,
    };
    const nextLayout: Layout = [
      [...layout[0]],
      [...layout[1]],
      [...layout[2]],
    ];
    nextLayout[addFieldOpen].push(`custom:${card.id}`);
    const next: LeadIntakeView = {
      ...data,
      custom_cards: [...(data.custom_cards ?? []), card],
      card_layout: nextLayout,
    };
    setAddFieldOpen(null);
    setDraft(next);
    persist(next, false);
    setEditing(`custom:${card.id}`);
  };

  const updateCustomCard = (id: string, patch: Partial<CustomIntakeCard>) => {
    const cards = (draft.custom_cards ?? []).map((c) =>
      c.id === id ? { ...c, ...patch } : c
    );
    setDraft({ ...draft, custom_cards: cards });
  };

  const removeCustomCard = (id: string) => {
    const nextLayout: Layout = [
      layout[0].filter((x) => x !== `custom:${id}`),
      layout[1].filter((x) => x !== `custom:${id}`),
      layout[2].filter((x) => x !== `custom:${id}`),
    ];
    const next: LeadIntakeView = {
      ...data,
      custom_cards: (data.custom_cards ?? []).filter((c) => c.id !== id),
      card_layout: nextLayout,
    };
    setDraft(next);
    persist(next);
  };

  const editBtn = (key: CardKey) => {
    if (!editable) return null;
    if (editing === key) {
      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cancelEdit}
            disabled={saving}
            className="rounded-lg px-2 py-1 text-xs text-white/45 hover:bg-white/5 hover:text-white/80 disabled:opacity-50"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            title={saving ? "Speichert …" : "Speichern"}
            aria-label={saving ? "Speichert …" : "Speichern"}
            aria-busy={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#63eca9]/35 bg-[#63eca9]/15 px-2 py-1.5 text-xs font-medium text-[#63eca9] hover:bg-[#63eca9]/25 disabled:opacity-70"
          >
            {saving ? (
              <>
                <SaveSpinner size={14} />
                Speichert…
              </>
            ) : (
              <FloppyIcon size={15} />
            )}
          </button>
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => startEdit(key)}
        title="Bearbeiten"
        aria-label={`${key} bearbeiten`}
        className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/45 hover:border-white/20 hover:text-white/85"
      >
        <PencilIcon size={14} />
      </button>
    );
  };

  const filesKeyForField = (field: string) => field;

  const patchNoteField = (field: keyof LeadIntakeView, html: string) => {
    setDraft((prev) => ({ ...prev, [field]: html }));
  };

  const patchNoteFiles = (fieldKey: string, files: AkteFileAttachment[]) => {
    setDraft((prev) => ({
      ...prev,
      akte_files: { ...(prev.akte_files ?? {}), [fieldKey]: files },
    }));
  };

  const persistNoteBundle = (
    field: keyof LeadIntakeView,
    html: string,
    files?: AkteFileAttachment[],
    fieldKey?: string
  ) => {
    const key = fieldKey ?? String(field);
    const next: LeadIntakeView = {
      ...data,
      [field]: html,
      akte_files: {
        ...(data.akte_files ?? {}),
        ...(files ? { [key]: files } : {}),
      },
    };
    setData(next);
    setDraft(next);
    return persist(next, false);
  };

  const renderCardBody = (cardId: string) => {
    if (cardId === "daten") {
      return editing === "daten" ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <DarkSelect
            aria-label="Setter"
            placeholder="Setter"
            emptyLabel="—"
            value={draft.setter_name ?? ""}
            options={setterOpts}
            onChange={(v) => setDraft({ ...draft, setter_name: v || undefined })}
          />
          <DarkSelect
            aria-label="EG"
            placeholder="EG"
            emptyLabel="—"
            value={draft.closer_name ?? ""}
            options={closerOpts}
            onChange={(v) => setDraft({ ...draft, closer_name: v || undefined })}
          />
          <input
            className={fieldClass()}
            placeholder="E-Mail"
            value={draft.email ?? ""}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
          />
          <input
            className={fieldClass()}
            placeholder="Telefon"
            value={draft.phone ?? ""}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          />
          <input
            className={`${fieldClass()} sm:col-span-2`}
            placeholder="Adresse"
            value={draft.address ?? ""}
            onChange={(e) => setDraft({ ...draft, address: e.target.value })}
          />
          <DarkSelect
            aria-label="Therapeut"
            placeholder="Therapeut"
            emptyLabel="—"
            value={draft.therapist_name ?? ""}
            options={therapistOpts}
            onChange={(v) =>
              setDraft({ ...draft, therapist_name: v || undefined })
            }
          />
          <input
            className={fieldClass()}
            placeholder="€ / Sitzung"
            value={draft.price_per_session ?? ""}
            onChange={(e) =>
              setDraft({ ...draft, price_per_session: e.target.value })
            }
          />
          <input
            className={`${fieldClass()} sm:col-span-2`}
            placeholder="Start"
            value={draft.session_start ?? ""}
            onChange={(e) => setDraft({ ...draft, session_start: e.target.value })}
          />
          <label className="flex items-center gap-2 text-xs text-white/60 sm:col-span-2">
            <input
              type="checkbox"
              checked={!!draft.agreement_signed}
              onChange={(e) =>
                setDraft({ ...draft, agreement_signed: e.target.checked })
              }
            />
            Vereinbarung unterschrieben?
          </label>
          <label className="flex items-center gap-2 text-xs text-white/60 sm:col-span-2">
            <input
              type="checkbox"
              checked={!!draft.platform_added}
              onChange={(e) =>
                setDraft({ ...draft, platform_added: e.target.checked })
              }
            />
            Onlineplattform hinzugefügt
          </label>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <FieldRow label="Setter" value={data.setter_name} />
            <FieldRow label="EG" value={data.closer_name} />
            <FieldRow label="E-Mail" value={data.email} />
            <FieldRow label="Telefon" value={data.phone} />
            <FieldRow label="Adresse" value={data.address} />
            <FieldRow label="Therapeut" value={data.therapist_name} />
            <FieldRow label="€/Sitzung" value={data.price_per_session} />
            <FieldRow label="Start" value={data.session_start} />
          </div>
          <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-xs text-white/60">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!data.agreement_signed} readOnly />
              Vereinbarung unterschrieben?
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!data.platform_added} readOnly />
              Onlineplattform hinzugefügt
            </label>
          </div>
        </>
      );
    }

    if (cardId === "value_set") {
      const fileKey = filesKeyForField("value_set");
      return editing === "value_set" ? (
        <div className="space-y-2">
          <AkteRichNote
            value={draft.value_set}
            editing
            editable={editable}
            clientId={clientId}
            clientName={name}
            placeholder="Value Set …"
            attachments={draft.akte_files?.[fileKey] ?? []}
            onChange={(html) => patchNoteField("value_set", html)}
            onAttachmentsChange={(files) => patchNoteFiles(fileKey, files)}
          />
          <input
            className={fieldClass()}
            placeholder="Tags, kommagetrennt (z. B. Trennung, Angst)"
            value={(draft.value_tags ?? []).join(", ")}
            onChange={(e) =>
              setDraft({
                ...draft,
                value_tags: e.target.value
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
              })
            }
          />
        </div>
      ) : data.value_tags?.length ? (
        <ul className="list-disc space-y-1 pl-4">
          {data.value_tags.map((t, i) => (
            <li key={`${i}:${t}`}>{t}</li>
          ))}
        </ul>
      ) : (
        <AkteRichNote
          value={data.value_set}
          editing={false}
          editable={editable}
          clientId={clientId}
          clientName={name}
          attachments={data.akte_files?.[fileKey] ?? []}
          saving={saving}
          onChange={(html) => patchNoteField("value_set", html)}
          onAttachmentsChange={(files) => patchNoteFiles(fileKey, files)}
          onPersist={({ html, files }) =>
            persistNoteBundle("value_set", html, files, fileKey)
          }
        />
      );
    }

    if (cardId === "notion_infotext") {
      return (
        <AkteRichNote
          value={data.notion_infotext}
          editing={false}
          editable={false}
          clientId={clientId}
          clientName={name}
          onChange={() => {}}
        />
      );
    }

    if (cardId.startsWith("custom:")) {
      const cid = cardId.slice("custom:".length);
      const card = (data.custom_cards ?? []).find((c) => c.id === cid);
      const draftCard = (draft.custom_cards ?? []).find((c) => c.id === cid);
      if (!card) return null;
      const key: CardKey = `custom:${cid}`;
      const fileKey = filesKeyForField(`custom:${cid}`);
      return editing === key ? (
        <div className="space-y-2">
          <input
            className={fieldClass()}
            value={draftCard?.title ?? card.title}
            onChange={(e) => updateCustomCard(cid, { title: e.target.value })}
            placeholder="Titel"
          />
          <AkteRichNote
            value={draftCard?.body ?? ""}
            editing
            editable={editable}
            clientId={clientId}
            clientName={name}
            attachments={draft.akte_files?.[fileKey] ?? []}
            onChange={(html) => updateCustomCard(cid, { body: html })}
            onAttachmentsChange={(files) => patchNoteFiles(fileKey, files)}
          />
        </div>
      ) : (
        <AkteRichNote
          value={card.body}
          editing={false}
          editable={editable}
          clientId={clientId}
          clientName={name}
          attachments={data.akte_files?.[fileKey] ?? []}
          saving={saving}
          onChange={(html) => {
            const cards = (data.custom_cards ?? []).map((c) =>
              c.id === cid ? { ...c, body: html } : c
            );
            const next = { ...data, custom_cards: cards };
            setData(next);
            setDraft(next);
          }}
          onAttachmentsChange={(files) => patchNoteFiles(fileKey, files)}
          onPersist={({ html, files }) => {
            const cards = (data.custom_cards ?? []).map((c) =>
              c.id === cid ? { ...c, body: html } : c
            );
            const next: LeadIntakeView = {
              ...data,
              custom_cards: cards,
              akte_files: {
                ...(data.akte_files ?? {}),
                [fileKey]: files,
              },
            };
            setData(next);
            setDraft(next);
            return persist(next, false);
          }}
        />
      );
    }

    const noteMap: Record<
      string,
      { field: keyof LeadIntakeView; key: CardKey; placeholder: string }
    > = {
      therapeut: {
        field: "free_notes",
        key: "therapeut",
        placeholder: "Notizen zu Unterlagen, Aufnahmen …",
      },
      probleme: { field: "problems", key: "probleme", placeholder: "Probleme …" },
      side_note: {
        field: "side_note",
        key: "side_note",
        placeholder: "Side notes …",
      },
      goals: { field: "goals", key: "goals", placeholder: "Ziele …" },
      expectations: {
        field: "expectations",
        key: "expectations",
        placeholder: "Erwartungen …",
      },
      consequences: {
        field: "consequences",
        key: "consequences",
        placeholder: "Konsequenzen …",
      },
    };
    const meta = noteMap[cardId];
    if (!meta) return null;
    const isEdit = editing === meta.key;
    const fileKey = filesKeyForField(String(meta.field));
    const source = isEdit ? draft : data;
    return (
      <AkteRichNote
        value={(source[meta.field] as string | undefined) ?? undefined}
        editing={isEdit}
        editable={editable}
        clientId={clientId}
        clientName={name}
        placeholder={meta.placeholder}
        attachments={source.akte_files?.[fileKey] ?? []}
        saving={saving}
        onChange={(html) => patchNoteField(meta.field, html)}
        onAttachmentsChange={(files) => patchNoteFiles(fileKey, files)}
        onPersist={({ html, files }) =>
          persistNoteBundle(meta.field, html, files, fileKey)
        }
      />
    );
  };

  const cardMeta = (cardId: string): {
    title: string;
    subtitle?: string;
    accent: string;
    editKey?: CardKey;
    removeCustomId?: string;
    collapsible?: boolean;
    defaultCollapsed?: boolean;
  } | null => {
    if (cardId === "daten")
      return {
        title: "Daten",
        subtitle: "Setter · Erstkontakt",
        accent: "bg-[#5cb87a]",
        editKey: "daten",
      };
    if (cardId === "therapeut")
      return {
        title: "Therapeut",
        subtitle: "Unterlagen / Notiz",
        accent: "bg-[#5b8fd9]",
        editKey: "therapeut",
      };
    if (cardId === "probleme")
      return {
        title: "Probleme",
        subtitle: "Seit wann akut",
        accent: "bg-[#4aabb8]",
        editKey: "probleme",
      };
    if (cardId === "side_note")
      return { title: "Side Note", accent: "bg-white/25", editKey: "side_note" };
    if (cardId === "goals")
      return {
        title: "Lösungen / Ziele",
        subtitle: "Therapeut · Erstgespräch",
        accent: "bg-[#e8a04a]",
        editKey: "goals",
      };
    if (cardId === "expectations")
      return {
        title: "Erwartungen an die Therapie & Therapeuten",
        accent: "bg-[#e8a04a]",
        editKey: "expectations",
      };
    if (cardId === "value_set")
      return { title: "Value Set", accent: "bg-[#e8a04a]", editKey: "value_set" };
    if (cardId === "consequences")
      return {
        title: "Konsequenzen",
        accent: "bg-[#e8a04a]",
        editKey: "consequences",
      };
    if (cardId === "notion_infotext")
      return {
        title: "BARK Infotext",
        subtitle: "Fragebogen · nur bei Bedarf aufklappen",
        accent: "bg-[#4aabb8]/60",
        collapsible: true,
        defaultCollapsed: true,
      };
    if (cardId.startsWith("custom:")) {
      const cid = cardId.slice("custom:".length);
      const card = (data.custom_cards ?? []).find((c) => c.id === cid);
      if (!card) return null;
      return {
        title: card.title,
        accent: card.accent || "bg-white/30",
        editKey: `custom:${cid}`,
        removeCustomId: cid,
      };
    }
    return null;
  };

  const visibleIds = (ids: string[]) =>
    ids.filter((id) => {
      if (id === "notion_infotext") {
        // Bark/Notion-Fragebogen separat — nicht nur wenn Probleme leer
        return Boolean(data.notion_infotext?.trim());
      }
      if (id.startsWith("custom:")) {
        const cid = id.slice("custom:".length);
        return (data.custom_cards ?? []).some((c) => c.id === cid);
      }
      return Boolean(cardMeta(id));
    });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const onDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const onDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over || !editable) return;
    const activeCardId = String(active.id);
    const overId = String(over.id);

    const fromCol = findColumn(layout, activeCardId);
    let toCol = findColumn(layout, overId);
    if (overId.startsWith("column-")) {
      toCol = Number(overId.replace("column-", "")) as ColumnIndex;
    }
    if (fromCol === null || toCol === null || fromCol === toCol) return;

    const next: Layout = [[...layout[0]], [...layout[1]], [...layout[2]]];
    next[fromCol] = next[fromCol].filter((x) => x !== activeCardId);
    const overIndex = next[toCol].indexOf(overId);
    if (overIndex >= 0) next[toCol].splice(overIndex, 0, activeCardId);
    else next[toCol].push(activeCardId);
    setData((prev) => ({ ...prev, card_layout: next }));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (!over || !editable) return;

    const activeCardId = String(active.id);
    const overId = String(over.id);
    const fromCol = findColumn(layout, activeCardId);
    let toCol = findColumn(layout, overId);
    if (overId.startsWith("column-")) {
      toCol = Number(overId.replace("column-", "")) as ColumnIndex;
    }
    if (fromCol === null || toCol === null) return;

    const next: Layout = [[...layout[0]], [...layout[1]], [...layout[2]]];
    if (fromCol === toCol) {
      const oldIndex = next[fromCol].indexOf(activeCardId);
      const newIndex =
        overId.startsWith("column-")
          ? next[toCol].length - 1
          : next[toCol].indexOf(overId);
      if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) {
        persistLayout(next);
        return;
      }
      next[fromCol] = arrayMove(next[fromCol], oldIndex, newIndex);
    } else {
      next[fromCol] = next[fromCol].filter((x) => x !== activeCardId);
      const newIndex = overId.startsWith("column-")
        ? next[toCol].length
        : Math.max(0, next[toCol].indexOf(overId));
      next[toCol] = [...next[toCol]];
      if (!next[toCol].includes(activeCardId)) {
        next[toCol].splice(newIndex, 0, activeCardId);
      }
    }
    persistLayout(next);
  };

  const setterOpts = nameOptions(staffOptions?.setters ?? [], draft.setter_name);
  const closerOpts = nameOptions(staffOptions?.closers ?? [], draft.closer_name);
  const therapistOpts = nameOptions(
    staffOptions?.therapists ?? [],
    draft.therapist_name
  );

  const statusBadge =
    pipelineStatus === "client"
      ? {
          label: "Klient",
          className: "border-[#63eca9]/40 bg-[#63eca9]/15 text-[#63eca9]",
        }
      : pipelineStatus === "lost"
        ? {
            label: "Verloren",
            className: "border-red-400/35 bg-red-400/10 text-red-200",
          }
        : pipelineStatus === "lead"
          ? {
              label: "Lead",
              className: "border-sky-400/35 bg-sky-400/10 text-sky-200",
            }
          : null;

  const activeMeta = activeId ? cardMeta(activeId) : null;

  const renderColumn = (col: ColumnIndex) => {
    const ids = visibleIds(layout[col]);
    return (
      <ColumnDroppable id={`column-${col}`}>
        {editable ? (
          <button
            type="button"
            onClick={() => openAddField(col)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 py-2 text-xs text-white/45 transition hover:border-[#63eca9]/40 hover:text-[#63eca9]"
            title="Feld hinzufügen"
          >
            <PlusIcon size={14} />
            Feld hinzufügen
          </button>
        ) : null}
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {ids.map((id) => {
            const meta = cardMeta(id);
            if (!meta) return null;
            return (
              <SortableAkteCard key={id} id={id} canDrag={editable && !editing}>
                {({ setNodeRef, style, isDragging, dragHandle }) => (
                  <CardShell
                    title={meta.title}
                    subtitle={meta.subtitle}
                    accent={meta.accent}
                    setNodeRef={setNodeRef}
                    style={style}
                    isDragging={isDragging}
                    dragHandle={dragHandle}
                    collapsible={Boolean(meta.collapsible)}
                    defaultCollapsed={Boolean(meta.defaultCollapsed)}
                    headerRight={
                      editable ? (
                        <div className="flex items-center gap-1">
                          {meta.editKey ? editBtn(meta.editKey) : null}
                          {meta.removeCustomId ? (
                            <button
                              type="button"
                              onClick={() =>
                                setRemoveCardId(meta.removeCustomId!)
                              }
                              className="rounded-lg px-1.5 py-1 text-[10px] text-white/35 hover:text-red-300"
                              title="Entfernen"
                            >
                              ✕
                            </button>
                          ) : null}
                        </div>
                      ) : null
                    }
                  >
                    {renderCardBody(id)}
                  </CardShell>
                )}
              </SortableAkteCard>
            );
          })}
        </SortableContext>
      </ColumnDroppable>
    );
  };

  return (
    <div className="space-y-4">
      {addFieldOpen !== null ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal
            aria-labelledby="add-field-title"
            className="w-full max-w-md rounded-2xl border border-white/15 bg-[#14161c] p-5 shadow-2xl"
          >
            <h2 id="add-field-title" className="text-lg font-semibold text-white">
              Feld hinzufügen
            </h2>
            <p className="mt-1 text-sm text-white/50">
              Titel und Farbe für die neue Karte in der Akte.
            </p>
            <label className="mt-4 block text-xs text-white/45">
              Titel
              <input
                className={`${fieldClass()} mt-1`}
                value={newFieldTitle}
                onChange={(e) => setNewFieldTitle(e.target.value)}
                placeholder="z. B. Vergangenheit"
                autoFocus
              />
            </label>
            <p className="mt-4 text-xs text-white/45">Farbe</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ACCENT_CHOICES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  onClick={() => setNewFieldAccent(c.className)}
                  className={`h-8 w-8 rounded-full border-2 ${c.className} ${
                    newFieldAccent === c.className
                      ? "border-white"
                      : "border-transparent opacity-70"
                  }`}
                />
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddFieldOpen(null)}
                className="rounded-full border border-white/15 px-4 py-2 text-sm text-white/70"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={!newFieldTitle.trim() || saving}
                onClick={confirmAddField}
                className="rounded-full bg-[#63eca9] px-4 py-2 text-sm font-medium text-black disabled:opacity-50"
              >
                Hinzufügen
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showTitle ? (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs uppercase tracking-[0.18em] text-white/45">
              {eyebrow}
            </p>
            {statusBadge ? (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
            ) : null}
          </div>
          <h1 className="mt-1 typo-person-name text-white">{name}</h1>
          <p className="mt-1 text-sm text-white/45">
            {clientId ? `ID ${clientId}` : "ohne Client-ID"}
            {accessRevoked ? " · kein Plattform-Zugang" : ""}
            {statusHint ? ` · ${statusHint}` : ""}
          </p>
          {editable ? (
            <p className="mt-1 text-xs text-white/35">
              Karten am ⋮⋮-Griff ziehen, um Spalten zu wechseln.
            </p>
          ) : null}
          {message ? (
            <p
              className={`mt-2 inline-flex items-center gap-1.5 text-xs ${
                message.startsWith("Speichert")
                  ? "text-white/70"
                  : message === "Gespeichert."
                    ? "text-[#63eca9]/90"
                    : "text-red-300/90"
              }`}
              role="status"
              aria-live="polite"
            >
              {saving ? <SaveSpinner size={12} /> : null}
              {message}
            </p>
          ) : null}
        </div>
      ) : null}

      <DndContext
        id={`akte-cards-${clientId ?? "new"}`}
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,30fr)_minmax(0,35fr)_minmax(0,35fr)]">
          {renderColumn(0)}
          {renderColumn(1)}
          {renderColumn(2)}
        </div>
        <DragOverlay>
          {activeMeta ? (
            <div className="rounded-xl border border-[#63eca9]/40 bg-[#14161c] px-4 py-3 text-sm font-medium text-white shadow-2xl">
              {activeMeta.title}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {saving || message ? (
        <div
          className="pointer-events-none fixed bottom-5 left-1/2 z-[80] -translate-x-1/2"
          role="status"
          aria-live="polite"
        >
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm shadow-2xl backdrop-blur-md ${
              saving
                ? "border-white/15 bg-[#12151c]/95 text-white/85"
                : message === "Gespeichert."
                  ? "border-[#63eca9]/35 bg-[#0f1a14]/95 text-[#63eca9]"
                  : "border-red-400/35 bg-[#1a1010]/95 text-red-200"
            }`}
          >
            {saving ? <SaveSpinner size={14} /> : null}
            {message ?? "Speichert …"}
          </div>
        </div>
      ) : null}

      <ConfirmModal
        open={Boolean(removeCardId)}
        title="Feld entfernen?"
        message="Dieses Feld wird aus der Akte entfernt."
        confirmLabel="Entfernen"
        cancelLabel="Abbrechen"
        danger
        onCancel={() => setRemoveCardId(null)}
        onConfirm={() => {
          if (!removeCardId) return;
          removeCustomCard(removeCardId);
          setRemoveCardId(null);
        }}
      />
    </div>
  );
}
