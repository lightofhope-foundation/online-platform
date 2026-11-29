"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import type { CustomIntakeCard, LeadIntakeView } from "@/lib/leadVault";
import { PencilIcon } from "@/components/icons/Icons";
import { DarkSelect } from "@/components/ui/DarkSelect";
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

function CardShell({
  title,
  subtitle,
  accent,
  headerRight,
  children,
}: {
  title: string;
  subtitle?: string;
  accent: string;
  headerRight?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-white/12 bg-white/[0.04] shadow-sm">
      <div className={`h-1.5 w-full ${accent}`} />
      <div className="flex items-start justify-between gap-2 border-b border-white/8 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-white/45">{subtitle}</p>
          ) : null}
        </div>
        {headerRight ? <div className="shrink-0">{headerRight}</div> : null}
      </div>
      <div className="space-y-2 px-4 py-3 text-sm text-white/80">{children}</div>
    </section>
  );
}

function BulletList({ text }: { text?: string }) {
  if (!text?.trim()) {
    return <p className="text-white/35 italic">Noch leer …</p>;
  }
  const lines = text
    .split(/\n|•/)
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    <ul className="list-disc space-y-1 pl-4">
      {lines.map((line, i) => (
        <li key={`${i}:${line.slice(0, 48)}`}>{line}</li>
      ))}
    </ul>
  );
}

function fieldClass() {
  return "w-full rounded-lg border border-white/15 bg-black/35 px-3 py-2 text-sm text-white placeholder:text-white/30";
}

type Props = {
  name: string;
  clientId: string | null;
  accessRevoked: boolean;
  intake: LeadIntakeView;
  eyebrow?: string;
  statusHint?: string | null;
  /** lead | client | lost — badge above the name */
  pipelineStatus?: "lead" | "client" | "lost" | null;
  showTitle?: boolean;
  /** Therapist (and Setter) can edit intake cards */
  editable?: boolean;
  /** Who persists the intake */
  saveVia?: "therapist" | "setter" | "admin";
  /** Dropdown choices for Setter / Closer·EG / Therapeut */
  staffOptions?: IntakeStaffNameOptions;
};

function nameOptions(names: string[], current?: string | null) {
  const set = new Set(names.filter(Boolean));
  if (current?.trim()) set.add(current.trim());
  return [...set]
    .sort((a, b) => a.localeCompare(b, "de"))
    .map((n) => ({ value: n, label: n }));
}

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
  const [pending, startTransition] = useTransition();
  const [addFieldOpen, setAddFieldOpen] = useState<0 | 1 | 2 | null>(null);
  const [newFieldTitle, setNewFieldTitle] = useState("");
  const [newFieldAccent, setNewFieldAccent] = useState(ACCENT_CHOICES[0].className);
  const [staffOptions, setStaffOptions] = useState<
    IntakeStaffNameOptions | undefined
  >(staffOptionsProp);

  // Dropdown-Namen lazy nachladen — hält SSR-Kritikalpfad schlank (Search→Akte)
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

  const persist = (next: LeadIntakeView, closeEdit = true) => {
    if (!clientId || !editable) return;
    startTransition(async () => {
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
      } else {
        setMessage(result.error);
      }
    });
  };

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

  const openAddField = (column: 0 | 1 | 2) => {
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
    const next: LeadIntakeView = {
      ...data,
      custom_cards: [...(data.custom_cards ?? []), card],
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
    if (!window.confirm("Feld entfernen?")) return;
    const next: LeadIntakeView = {
      ...data,
      custom_cards: (data.custom_cards ?? []).filter((c) => c.id !== id),
    };
    setDraft(next);
    persist(next);
  };

  const customInColumn = (col: 0 | 1 | 2) =>
    (data.custom_cards ?? []).filter((c) => c.column === col);

  const renderCustomCards = (col: 0 | 1 | 2) =>
    customInColumn(col).map((card) => {
      const key: CardKey = `custom:${card.id}`;
      const draftCard = (draft.custom_cards ?? []).find((c) => c.id === card.id);
      return (
        <CardShell
          key={card.id}
          title={card.title}
          accent={card.accent || "bg-white/30"}
          headerRight={
            editable ? (
              <div className="flex items-center gap-1">
                {editBtn(key)}
                <button
                  type="button"
                  onClick={() => removeCustomCard(card.id)}
                  className="rounded-lg px-1.5 py-1 text-[10px] text-white/35 hover:text-red-300"
                  title="Entfernen"
                >
                  ✕
                </button>
              </div>
            ) : null
          }
        >
          {editing === key ? (
            <div className="space-y-2">
              <input
                className={fieldClass()}
                value={draftCard?.title ?? card.title}
                onChange={(e) => updateCustomCard(card.id, { title: e.target.value })}
                placeholder="Titel"
              />
              <textarea
                className={fieldClass()}
                rows={4}
                value={draftCard?.body ?? ""}
                onChange={(e) => updateCustomCard(card.id, { body: e.target.value })}
                placeholder="Inhalt …"
              />
            </div>
          ) : (
            <BulletList text={card.body} />
          )}
        </CardShell>
      );
    });

  const ColumnPlus = ({ column }: { column: 0 | 1 | 2 }) =>
    editable ? (
      <button
        type="button"
        onClick={() => openAddField(column)}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 py-2 text-xs text-white/45 transition hover:border-[#63eca9]/40 hover:text-[#63eca9]"
        title="Feld hinzufügen"
      >
        <PlusIcon size={14} />
        Feld hinzufügen
      </button>
    ) : null;

  const editBtn = (key: CardKey) => {
    if (!editable) return null;
    if (editing === key) {
      return (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={cancelEdit}
            disabled={pending}
            className="rounded-lg px-2 py-1 text-xs text-white/45 hover:bg-white/5 hover:text-white/80"
          >
            Abbrechen
          </button>
          <button
            type="button"
            onClick={save}
            disabled={pending}
            title="Speichern"
            aria-label="Speichern"
            className="rounded-lg border border-[#63eca9]/35 bg-[#63eca9]/15 p-1.5 text-[#63eca9] hover:bg-[#63eca9]/25 disabled:opacity-50"
          >
            <FloppyIcon size={15} />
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

  const setterOpts = nameOptions(staffOptions?.setters ?? [], draft.setter_name);
  const closerOpts = nameOptions(staffOptions?.closers ?? [], draft.closer_name);
  const therapistOpts = nameOptions(
    staffOptions?.therapists ?? [],
    draft.therapist_name
  );

  const statusBadge =
    pipelineStatus === "client"
      ? { label: "Klient", className: "border-[#63eca9]/40 bg-[#63eca9]/15 text-[#63eca9]" }
      : pipelineStatus === "lost"
        ? { label: "Verloren", className: "border-red-400/35 bg-red-400/10 text-red-200" }
        : pipelineStatus === "lead"
          ? { label: "Lead", className: "border-sky-400/35 bg-sky-400/10 text-sky-200" }
          : null;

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
                disabled={!newFieldTitle.trim() || pending}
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
            <p className="text-xs uppercase tracking-[0.18em] text-white/45">{eyebrow}</p>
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
          {message ? (
            <p className="mt-2 text-xs text-[#63eca9]/90">{message}</p>
          ) : null}
        </div>
      ) : null}

      {/* ~30% Daten · 35% Probleme · 35% Ziele — gleiche Lesespalten mittig/rechts */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,30fr)_minmax(0,35fr)_minmax(0,35fr)]">
        <div className="min-w-0 space-y-4">
          <ColumnPlus column={0} />
          <CardShell
            title="Daten"
            subtitle="Setter · Erstkontakt"
            accent="bg-[#5cb87a]"
            headerRight={editBtn("daten")}
          >
            {editing === "daten" ? (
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
            )}
          </CardShell>

          <CardShell
            title="Therapeut"
            subtitle="Unterlagen / Notiz"
            accent="bg-[#5b8fd9]"
            headerRight={editBtn("therapeut")}
          >
            {editing === "therapeut" ? (
              <textarea
                className={fieldClass()}
                rows={4}
                placeholder="Notizen zu Unterlagen, Aufnahmen …"
                value={draft.free_notes ?? ""}
                onChange={(e) => setDraft({ ...draft, free_notes: e.target.value })}
              />
            ) : data.free_notes?.trim() ? (
              <BulletList text={data.free_notes} />
            ) : (
              <p className="text-white/35 italic">Noch leer …</p>
            )}
          </CardShell>
          {renderCustomCards(0)}
        </div>

        <div className="min-w-0 space-y-4">
          <ColumnPlus column={1} />
          <CardShell
            title="Probleme"
            subtitle="Seit wann akut"
            accent="bg-[#4aabb8]"
            headerRight={editBtn("probleme")}
          >
            {editing === "probleme" ? (
              <textarea
                className={fieldClass()}
                rows={6}
                placeholder="Probleme …"
                value={draft.problems ?? ""}
                onChange={(e) => setDraft({ ...draft, problems: e.target.value })}
              />
            ) : (
              <BulletList
                text={
                  data.problems?.trim()
                    ? data.problems
                    : undefined
                }
              />
            )}
          </CardShell>
          {!data.problems?.trim() && data.notion_infotext?.trim() ? (
            <CardShell title="Infotext" subtitle="Bark / Notion (einmalig)" accent="bg-[#4aabb8]/60">
              <BulletList text={data.notion_infotext} />
            </CardShell>
          ) : null}
          <CardShell
            title="Side Note"
            accent="bg-white/25"
            headerRight={editBtn("side_note")}
          >
            {editing === "side_note" ? (
              <textarea
                className={fieldClass()}
                rows={5}
                placeholder="Side notes …"
                value={draft.side_note ?? ""}
                onChange={(e) => setDraft({ ...draft, side_note: e.target.value })}
              />
            ) : (
              <BulletList text={data.side_note} />
            )}
          </CardShell>
          {renderCustomCards(1)}
        </div>

        <div className="min-w-0 space-y-4">
          <ColumnPlus column={2} />
          <CardShell
            title="Lösungen / Ziele"
            subtitle="Therapeut · Erstgespräch"
            accent="bg-[#e8a04a]"
            headerRight={editBtn("goals")}
          >
            {editing === "goals" ? (
              <textarea
                className={fieldClass()}
                rows={4}
                placeholder="Ziele …"
                value={draft.goals ?? ""}
                onChange={(e) => setDraft({ ...draft, goals: e.target.value })}
              />
            ) : (
              <BulletList text={data.goals} />
            )}
          </CardShell>
          <CardShell
            title="Erwartungen an die Therapie & Therapeuten"
            accent="bg-[#e8a04a]"
            headerRight={editBtn("expectations")}
          >
            {editing === "expectations" ? (
              <textarea
                className={fieldClass()}
                rows={4}
                placeholder="Erwartungen …"
                value={draft.expectations ?? ""}
                onChange={(e) => setDraft({ ...draft, expectations: e.target.value })}
              />
            ) : (
              <BulletList text={data.expectations} />
            )}
          </CardShell>
          <CardShell
            title="Value Set"
            accent="bg-[#e8a04a]"
            headerRight={editBtn("value_set")}
          >
            {editing === "value_set" ? (
              <div className="space-y-2">
                <textarea
                  className={fieldClass()}
                  rows={3}
                  placeholder="Value Set (Freitext)"
                  value={draft.value_set ?? ""}
                  onChange={(e) => setDraft({ ...draft, value_set: e.target.value })}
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
              <BulletList text={data.value_set} />
            )}
          </CardShell>
          <CardShell
            title="Konsequenzen"
            accent="bg-[#e8a04a]"
            headerRight={editBtn("consequences")}
          >
            {editing === "consequences" ? (
              <textarea
                className={fieldClass()}
                rows={4}
                placeholder="Konsequenzen …"
                value={draft.consequences ?? ""}
                onChange={(e) => setDraft({ ...draft, consequences: e.target.value })}
              />
            ) : (
              <BulletList text={data.consequences} />
            )}
          </CardShell>
          {renderCustomCards(2)}
        </div>
      </div>
    </div>
  );
}
