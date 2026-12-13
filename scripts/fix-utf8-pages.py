# -*- coding: utf-8 -*-
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

REPLACEMENTS = [
    ("Ãœ", "Ü"),
    ("Ã¼", "ü"),
    ("Ã¤", "ä"),
    ("Ã¶", "ö"),
    ("ÃŸ", "ß"),
    ("â€”", "—"),
    ("â€“", "–"),
    ("â†’", "→"),
    ("â†", "←"),
    ("Ă¤", "ä"),
    ("Ăź", "ü"),
    ("Ă", "Ü"),
    ("Ă¶", "ö"),
    ("Â", ""),
]


ADMIN = '''import type { Metadata } from "next";
import { AdminCockpit } from "@/components/admin/AdminCockpit";
import {
  buildAdminDashboardLabel,
  loadAdminCockpit,
  parseCockpitRange,
  type CockpitData,
} from "@/lib/adminCockpit";
import { opTitle } from "@/lib/opPageTitle";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";

export const metadata: Metadata = opTitle("Admin", "Überblick");

export const dynamic = "force-dynamic";

function emptyCockpit(range: ReturnType<typeof parseCockpitRange>): CockpitData {
  return {
    range,
    rangeLabel: "Letzte 30 Tage",
    adminLabel: "Admin",
    kpis: [],
    series: [],
    mix: [],
    mixTotal: 0,
    recent: [],
    topTherapists: [],
  };
}

export default async function AdminHome({
  searchParams,
}: {
  searchParams: Promise<{ zeitraum?: string }>;
}) {
  const sp = await searchParams;
  const range = parseCockpitRange(sp.zeitraum);

  try {
    const supabase = getSupabaseAdminClient();
    const authUser = await getAuthUserFromCookie();
    let adminLabel = "Admin";
    if (authUser) {
      const { data: adminProfile } = await supabase
        .from("profiles")
        .select("first_name, last_name, display_alias")
        .eq("user_id", authUser.id)
        .maybeSingle();
      adminLabel = buildAdminDashboardLabel(
        adminProfile?.first_name ?? null,
        adminProfile?.last_name ?? null,
        authUser.email,
        adminProfile?.display_alias ?? null
      );
    }
    const data = await loadAdminCockpit(supabase, range, adminLabel);
    return <AdminCockpit data={data} />;
  } catch (error) {
    console.error("Admin-Cockpit:", error);
    return <AdminCockpit data={emptyCockpit(range)} />;
  }
}
'''

THERAPIST = '''import type { Metadata } from "next";
import Link from "next/link";
import {
  TherapistClientsTable,
  type TherapistClientRow,
} from "@/components/therapist/TherapistClientsTable";
import { checkTherapistAccess } from "@/lib/authRoles";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Therapeut", "Überblick");

export const dynamic = "force-dynamic";

function formatFullName(firstName: string | null, lastName: string | null): string {
  const first = firstName?.trim() ?? "";
  const last = lastName?.trim() ?? "";
  if (!first && !last) return "—";
  return `${first} ${last}`.trim();
}

export default async function TherapistHomePage() {
  const { user, supabase, profile } = await checkTherapistAccess();

  const { loadTherapistClientBoard } = await import("@/lib/therapistClients");
  const board = await loadTherapistClientBoard(supabase, user.id);

  // Softlaunch: nur aktive Therapie-Plätze-Klienten (inkl. on hold mit Klammern)
  const rows: TherapistClientRow[] = board.active.map((c) => ({
    user_id: c.userId,
    client_id: c.clientId,
    email: "—",
    name: c.name,
    access_level: 0,
    video_progress: 0,
    created_at: "—",
    last_login: "—",
    detail_href: c.href,
  }));

  const therapistName = formatFullName(
    profile?.first_name ?? null,
    profile?.last_name ?? null
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="typo-section font-normal">Therapeut-Bereich</h1>
          <p className="text-sm text-white/60">
            Willkommen{therapistName !== "—" ? `, ${therapistName}` : ""}. Soft-Release:
            Fokus auf deine zugewiesenen Klienten — globale Suche findet alle Akten.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <StatCard label="Meine Klient:innen (aktiv)" value={rows.length} />
        <Link
          href="/therapist/all-clients"
          className="rounded-2xl border border-white/12 bg-white/[0.03] px-5 py-4 transition hover:border-[#63eca9]/35"
        >
          <div className="text-sm text-white/55">Alle Klienten</div>
          <div className="mt-1 text-sm text-[#63eca9]">Nach Therapeut öffnen →</div>
        </Link>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="typo-clients-heading font-normal">Meine Klient:innen</h2>
          <Link href="/therapist/clients" className="text-sm text-[#63eca9] hover:underline">
            Vollständige Liste
          </Link>
        </div>
        <TherapistClientsTable rows={rows} compact />
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/12 bg-white/[0.03] px-5 py-4">
      <div className="text-sm text-white/55">{label}</div>
      <div className="mt-1 text-3xl font-semibold text-white">{value}</div>
      {hint ? <p className="mt-1 text-[11px] text-white/40">{hint}</p> : null}
    </div>
  );
}
'''

SETTER = '''import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { SetterHomeTiles } from "@/components/setter/SetterHomeTiles";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { SOFT_RELEASE } from "@/lib/softRelease";
import { userHasPortalRole } from "@/lib/userRoles";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Setter", "Überblick");

export const dynamic = "force-dynamic";

export default async function SetterHomePage() {
  // Softlaunch: Setter-Portal aus — EG landet auf /setter/eg
  if (!SOFT_RELEASE.setterPortal) {
    redirect("/setter/eg");
  }

  const { supabase, roles } = await checkSetterAccess();
  if (
    userHasPortalRole(roles, "erstgespraechler") &&
    !userHasPortalRole(roles, "setter")
  ) {
    redirect("/setter/eg");
  }

  const { count: clientCount } = await supabase
    .from("clients")
    .select("user_id", { count: "exact", head: true })
    .eq("pipeline_status", "client")
    .is("deleted_at", null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="typo-section font-normal text-white">Setter & Closer</h1>
        <p className="mt-1 text-sm text-white/60">
          Soft-Release: Fokus Klienten. Leads/Leadvault nur für Erstgesprächler.
          Mehrfachrollen: oben rechts umschalten.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/setter/clients"
          className="rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.07] to-white/[0.02] px-5 py-4 transition hover:border-[#63eca9]/35"
        >
          <div className="text-sm text-white/55">Klienten</div>
          <div className="mt-1 text-3xl font-semibold text-white">
            {clientCount ?? 0}
          </div>
        </Link>
      </div>

      <SetterHomeTiles />
    </div>
  );
}
'''

TEAMLEAD = '''import type { Metadata } from "next";
import Link from "next/link";
import { opTitle } from "@/lib/opPageTitle";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getUserPortalRoles } from "@/lib/userRoles";

export const metadata: Metadata = opTitle("Teamleitung", "Überblick");

export const dynamic = "force-dynamic";

export default async function TeamleadHomePage() {
  const user = await getAuthUserFromCookie();
  const roles = user ? await getUserPortalRoles(user.id) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="typo-section font-normal text-white">Teamleitung</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/60">
          Soft-Release: gleicher Arbeitsfluss wie Setter/EG — Klienten und Leads ohne
          Notion-Pull. Kennzahlen-Funnel folgt später.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 text-sm text-white/70">
        <div className="text-white/45">Aktive Rollen dieses Kontos</div>
        <div className="mt-1">{roles.join(", ") || "—"}</div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/teamlead/clients"
          className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm text-[#63eca9] hover:bg-white/[0.07]"
        >
          Klienten
        </Link>
        <Link
          href="/teamlead/leads"
          className="rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm text-[#63eca9] hover:bg-white/[0.07]"
        >
          Leads
        </Link>
      </div>
    </div>
  );
}
'''

EG_CLIENTS = '''import type { Metadata } from "next";
import Link from "next/link";
import { StaffPeopleGroupedList } from "@/components/staff/StaffPeopleGroupedList";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { opTitle } from "@/lib/opPageTitle";
import {
  fetchStaffPipelineRows,
  groupRowsByTherapist,
} from "@/lib/staffClientsData";

export const metadata: Metadata = opTitle("Erstgesprächler", "Klienten");

export const dynamic = "force-dynamic";

/** EG-Kontext: gleiche Klienten-Liste, ohne Setter-Rollenwechsel */
export default async function ErstgespraechlerClientsPage() {
  const { supabase } = await checkSetterAccess();
  const rows = await fetchStaffPipelineRows(supabase, {
    pipelineStatuses: ["client"],
    area: "setter",
    archiveFilter: "all",
  });
  const active = rows.filter((r) => !r.archived);
  const archived = rows.filter((r) => r.archived);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/setter/eg" className="text-sm text-[#63eca9] hover:underline">
          ← Zugewiesene Leads
        </Link>
        <h1 className="mt-2 typo-page-title font-semibold">Klienten</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/55">
          Aktiv vs. Archiv — gleiche Regel wie Therapeut / Teamlead.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-white/55">
          Aktiv ({active.length})
        </h2>
        <StaffPeopleGroupedList
          groups={groupRowsByTherapist(active)}
          emptyHint="Keine aktiven Klienten."
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-white/55">
          Archiviert ({archived.length})
        </h2>
        <StaffPeopleGroupedList
          groups={groupRowsByTherapist(archived)}
          emptyHint="Keine abgeschlossenen Klienten."
        />
      </section>
    </div>
  );
}
'''

EG_ALLE = '''import type { Metadata } from "next";
import { AllLeadsScreen } from "@/components/setter/AllLeadsScreen";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { opTitle } from "@/lib/opPageTitle";
import { userHasPortalRole } from "@/lib/userRoles";

export const metadata: Metadata = opTitle("Erstgesprächler", "Leadvault");

export const dynamic = "force-dynamic";

export default async function EgAlleLeadsPage() {
  const { roles } = await checkSetterAccess();
  const allowed =
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead");
  if (!allowed) {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-white/60">
        Dieser Bereich ist für Erstgesprächler.
      </div>
    );
  }
  return <AllLeadsScreen area="eg" backHref="/setter/eg" />;
}
'''

EG_TEAM = '''import type { Metadata } from "next";
import { StaffTeamScreen } from "@/components/staff/StaffTeamScreen";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Erstgesprächler", "Team");

export const dynamic = "force-dynamic";

export default function EgTeamPage() {
  return (
    <StaffTeamScreen
      area="setter"
      backHref="/setter/eg"
      settingsHref="/setter/settings?view=eg"
    />
  );
}
'''

DIRECT = {
    "src/app/admin/page.tsx": ADMIN,
    "src/app/therapist/page.tsx": THERAPIST,
    "src/app/setter/page.tsx": SETTER,
    "src/app/teamlead/page.tsx": TEAMLEAD,
    "src/app/setter/eg/clients/page.tsx": EG_CLIENTS,
    "src/app/setter/eg/alle-leads/page.tsx": EG_ALLE,
    "src/app/setter/eg/team/page.tsx": EG_TEAM,
}


def fix_text(text: str) -> str:
    for a, b in REPLACEMENTS:
        text = text.replace(a, b)
    text = text.replace("? Zugewiesene", "← Zugewiesene")
    text = text.replace("Archiv ? gleiche", "Archiv — gleiche")
    return text


def main() -> None:
    for rel, content in DIRECT.items():
        path = ROOT / rel
        path.write_text(content, encoding="utf-8", newline="\n")
        path.read_text(encoding="utf-8")
        print("wrote", rel)

    # eg home + meine-leads: repair in place
    for rel in [
        "src/app/setter/eg/page.tsx",
        "src/app/setter/eg/meine-leads/page.tsx",
    ]:
        path = ROOT / rel
        raw = path.read_bytes()
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            text = raw.decode("latin-1")
        text = fix_text(text)
        path.write_text(text, encoding="utf-8", newline="\n")
        path.read_text(encoding="utf-8")
        print("fixed", rel)

    # final scan
    bad = []
    for p in (ROOT / "src/app").rglob("page.tsx"):
        try:
            p.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            bad.append(str(p))
    if bad:
        print("STILL BAD:")
        for b in bad:
            print(b)
        raise SystemExit(1)
    print("all page.tsx utf-8 ok")


if __name__ == "__main__":
    main()
