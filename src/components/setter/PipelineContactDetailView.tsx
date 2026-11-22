import Link from "next/link";
import type { PipelineBoardLeadDetail } from "@/lib/notion/pipelineDb";
import { PipelineContactAssignTherapist } from "@/components/setter/PipelineContactAssignTherapist";
import type { TherapistOption } from "@/lib/adminTherapistData";

/** Bark/Zapier often appends the same "Additional details" block twice. */
function dedupeInfotext(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  let text = raw.trim();
  const markers = [
    /\nAdditional details\s*\n/i,
    /\nAdditional Details:\s*\n/i,
  ];
  for (const re of markers) {
    const parts = text.split(re);
    if (parts.length >= 3) {
      // keep questionnaire + first details block only
      text = [parts[0], parts[1]].join("\nAdditional details\n").trim();
      break;
    }
    if (parts.length === 2) {
      const [head, detail] = parts;
      const d = detail.trim();
      // identical half duplicated without second marker
      if (head.includes(d.slice(0, Math.min(80, d.length)))) {
        text = head.trim();
      }
    }
  }
  // Exact double paste of whole string
  const half = Math.floor(text.length / 2);
  if (text.length > 200) {
    const a = text.slice(0, half).trim();
    const b = text.slice(half).trim();
    if (a === b) text = a;
  }
  return text;
}

function fmtWhen(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("de-DE", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Europe/Berlin",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

type Props = {
  lead: PipelineBoardLeadDetail;
  fetchedAt: string;
  therapists: TherapistOption[];
  mode?: "page" | "panel";
  backHref?: string;
  backLabel?: string;
  titleAs?: "h1" | "h2";
};

export function PipelineContactDetailView({
  lead,
  fetchedAt,
  therapists,
  mode = "page",
  backHref = "/setter/leadboard",
  backLabel = "Pipeline",
  titleAs = mode === "panel" ? "h2" : "h1",
}: Props) {
  const TitleTag = titleAs;
  const highlightKeys = new Set([
    "Status",
    "Status SET",
    "Status EG",
    "Setter",
    "EG",
    "Therapeut",
    "Terminiert",
    "RP",
    "RP.",
    "Email",
    "Telefon",
    "Therapieart",
    "Credits",
  ]);
  // Infotext / Side Note: own sections only — never again in Kernfelder
  const skipInLists = new Set([
    "Infotext",
    "Side Note",
    "Side Notes",
    "Sidenote",
    "Sidenotes",
  ]);
  const primary = lead.fields.filter(
    (f) => highlightKeys.has(f.key) && !skipInLists.has(f.key)
  );
  const rest = lead.fields.filter(
    (f) => !highlightKeys.has(f.key) && !skipInLists.has(f.key)
  );
  const sideNoteField = lead.fields.find((f) =>
    /side\s*notes?/i.test(f.key)
  );
  const infotextOnce = dedupeInfotext(lead.infotext);

  return (
    <div className="space-y-6">
      {mode === "page" ? (
        <nav className="flex flex-wrap items-center gap-1.5 text-sm text-white/55">
          <Link href={backHref} className="text-[#63eca9] hover:underline">
            {backLabel}
          </Link>
          <span className="text-white/30">/</span>
          <span className="truncate text-white/80">{lead.name}</span>
        </nav>
      ) : null}

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-amber-200/70">
            {lead.isClient
              ? "LOH-Klient (aus Notion-Kontakt)"
              : "Kontakt / Lead — noch kein Klient"}
          </p>
          <TitleTag
            className={
              mode === "panel"
                ? "mt-1 text-xl font-semibold text-white sm:text-2xl"
                : "mt-1 typo-page-title font-semibold text-white"
            }
          >
            {lead.name}
          </TitleTag>
          <p className="mt-2 text-sm text-white/50">
            Gespiegelt aus Notion-Pipeline · Stand {fmtWhen(fetchedAt)}
            {lead.clientProvisionError
              ? ` · Provision: ${lead.clientProvisionError}`
              : ""}
          </p>
        </div>
        {mode === "page" ? (
          <Link
            href={backHref}
            className="shrink-0 self-start rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm text-white/75 transition hover:border-[#63eca9]/35 hover:text-[#63eca9]"
          >
            ← Zurück
          </Link>
        ) : null}
      </header>

      <PipelineContactAssignTherapist
        notionPageId={lead.id}
        isClient={lead.isClient}
        lohUserId={lead.lohUserId}
        therapists={therapists}
        currentTherapistNotion={lead.therapist}
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: "Status", value: lead.status },
          { label: "Status SET", value: lead.statusSet },
          { label: "Status EG", value: lead.statusEg },
          { label: "Setter", value: lead.setter },
          { label: "EG", value: lead.eg },
          { label: "Therapeut (Notion)", value: lead.therapist },
          { label: "Email", value: lead.email },
          { label: "Telefon", value: lead.phone },
          { label: "Therapieart", value: lead.therapieart },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.07] to-white/[0.02] px-4 py-3"
          >
            <div className="text-[11px] uppercase tracking-wide text-white/45">
              {item.label}
            </div>
            <div className="mt-1 text-sm font-medium text-white">
              {item.value?.trim() || "—"}
            </div>
          </div>
        ))}
      </section>

      {infotextOnce ? (
        <section className="rounded-[20px] border border-white/12 bg-white/[0.03] p-5">
          <h2 className="text-lg font-medium text-white">Infotext</h2>
          <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-white/70">
            {infotextOnce}
          </pre>
        </section>
      ) : null}

      {sideNoteField?.value?.trim() ? (
        <section className="rounded-[20px] border border-white/12 bg-white/[0.03] p-5">
          <h2 className="text-lg font-medium text-white">Side Note</h2>
          <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-white/70">
            {sideNoteField.value}
          </pre>
        </section>
      ) : null}

      <section className="rounded-[20px] border border-white/12 bg-white/[0.03] p-5">
        <h2 className="text-lg font-medium text-white">Kernfelder</h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {primary.map((f) => (
            <div key={f.key} className="rounded-xl border border-white/10 bg-black/25 px-3 py-2">
              <dt className="text-[11px] uppercase tracking-wide text-white/40">
                {f.key}
              </dt>
              <dd className="mt-1 text-sm text-white/85 whitespace-pre-wrap">{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {rest.length > 0 ? (
        <section className="rounded-[20px] border border-white/12 bg-white/[0.03] p-5">
          <h2 className="text-lg font-medium text-white">Weitere Eigenschaften</h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            {rest.map((f) => (
              <div key={f.key} className="rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                <dt className="text-[11px] uppercase tracking-wide text-white/40">
                  {f.key}
                </dt>
                <dd className="mt-1 text-sm text-white/85 whitespace-pre-wrap">{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
