import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { resolvePersonLabel } from "@/lib/formatDisplayName";

type AdminClient = SupabaseClient<Database>;

export const COCKPIT_RANGES = [
  { id: "7", label: "Letzte 7 Tage" },
  { id: "30", label: "Letzte 30 Tage" },
  { id: "90", label: "Letzte 90 Tage" },
  { id: "all", label: "Gesamt" },
] as const;

export type CockpitRange = (typeof COCKPIT_RANGES)[number]["id"];

export type CockpitKpi = {
  id: string;
  label: string;
  value: number;
  hint: string;
  /** Vergleich zum gleich langen Zeitraum davor. Null beim Gesamtzeitraum. */
  delta: number | null;
};

export type CockpitPoint = {
  label: string;
  leads: number;
  clients: number;
};

export type CockpitSlice = {
  label: string;
  value: number;
  color: string;
};

export type CockpitRecent = {
  name: string;
  kind: string;
  at: string;
  href: string;
};

export type CockpitTherapist = {
  name: string;
  clients: number;
  href: string;
};

export type CockpitData = {
  range: CockpitRange;
  rangeLabel: string;
  adminLabel: string;
  kpis: CockpitKpi[];
  series: CockpitPoint[];
  mix: CockpitSlice[];
  mixTotal: number;
  recent: CockpitRecent[];
  topTherapists: CockpitTherapist[];
};

const TZ = "Europe/Berlin";

export function parseCockpitRange(raw: string | undefined): CockpitRange {
  if (raw === "7" || raw === "30" || raw === "90" || raw === "all") return raw;
  return "30";
}

export function buildAdminDashboardLabel(
  firstName: string | null,
  lastName: string | null,
  email: string | null | undefined,
  displayAlias?: string | null
) {
  const label = resolvePersonLabel(
    firstName,
    lastName,
    email ?? null,
    displayAlias ?? null
  );
  if (label !== "—") return label.split(" ")[0] ?? label;
  return email?.split("@")[0] ?? "Admin";
}

function rangeStart(range: CockpitRange, now: Date): Date | null {
  if (range === "all") return null;
  const days = Number(range);
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

function berlinDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function weekStart(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dow = utc.getUTCDay();
  const diff = dow === 0 ? 6 : dow - 1;
  utc.setUTCDate(utc.getUTCDate() - diff);
  return utc.toISOString().slice(0, 10);
}

function formatDayLabel(day: string): string {
  const [y, m, d] = day.split("-");
  return `${d}.${m}.`;
}

function formatMonthLabel(day: string): string {
  const [y, m] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("de-DE", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

async function exactCount(
  query: PromiseLike<{ count: number | null; error: { message: string } | null }>
): Promise<number> {
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

async function fetchCreatedRows(
  supabase: AdminClient,
  sinceIso: string | null
): Promise<
  { created_at: string; pipeline_status: string | null; archived_at: string | null }[]
> {
  const pageSize = 1000;
  const rows: {
    created_at: string;
    pipeline_status: string | null;
    archived_at: string | null;
  }[] = [];

  for (let page = 0; page < 4; page++) {
    let q = supabase
      .from("clients")
      .select("created_at, pipeline_status, archived_at")
      .is("deleted_at", null)
      .order("created_at", { ascending: true })
      .range(page * pageSize, page * pageSize + pageSize - 1);
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

function bucketOf(day: string, range: CockpitRange): { key: string; label: string } {
  if (range === "90") {
    const key = weekStart(day);
    return { key, label: formatDayLabel(key) };
  }
  if (range === "all") {
    const key = day.slice(0, 7);
    return { key, label: formatMonthLabel(`${key}-01`) };
  }
  return { key: day, label: formatDayLabel(day) };
}

function buildSeries(
  rows: { created_at: string; pipeline_status: string | null; archived_at: string | null }[],
  range: CockpitRange,
  since: Date | null,
  now: Date
): CockpitPoint[] {
  const map = new Map<string, CockpitPoint>();

  const ensure = (key: string, label: string) => {
    const existing = map.get(key);
    if (existing) return existing;
    const point = { label, leads: 0, clients: 0 };
    map.set(key, point);
    return point;
  };

  if (since && (range === "7" || range === "30")) {
    const startDay = berlinDay(since.toISOString());
    const endDay = berlinDay(now.toISOString());
    for (let day = startDay; day <= endDay; day = addDays(day, 1)) {
      ensure(day, formatDayLabel(day));
    }
  }

  for (const row of rows) {
    const day = berlinDay(row.created_at);
    const bucket = bucketOf(day, range);
    const point = ensure(bucket.key, bucket.label);
    if (row.archived_at) continue;
    if (row.pipeline_status === "client") point.clients += 1;
    else point.leads += 1;
  }

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, point]) => point);
}

function buildMix(
  rows: { pipeline_status: string | null; archived_at: string | null }[]
): { slices: CockpitSlice[]; total: number } {
  let leads = 0;
  let clients = 0;
  let archived = 0;
  for (const row of rows) {
    if (row.archived_at) archived += 1;
    else if (row.pipeline_status === "client") clients += 1;
    else leads += 1;
  }
  return {
    total: leads + clients + archived,
    slices: [
      { label: "Leads", value: leads, color: "#63eca9" },
      { label: "Klienten", value: clients, color: "#7aa2ff" },
      { label: "Archiviert", value: archived, color: "#c084fc" },
    ],
  };
}

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

export async function loadAdminCockpit(
  supabase: AdminClient,
  range: CockpitRange,
  adminLabel: string
): Promise<CockpitData> {
  const now = new Date();
  const since = rangeStart(range, now);
  const prevSince = since
    ? new Date(since.getTime() - (now.getTime() - since.getTime()))
    : null;
  const sinceIso = since?.toISOString() ?? null;
  const prevSinceIso = prevSince?.toISOString() ?? null;
  const rangeLabel =
    COCKPIT_RANGES.find((item) => item.id === range)?.label ?? "Letzte 30 Tage";
  const periodHint =
    range === "all" ? "angelegt in der Plattform" : `angelegt · ${rangeLabel}`;

  const openLeadsQ = () =>
    supabase
      .from("clients")
      .select("user_id", { count: "exact", head: true })
      .is("deleted_at", null)
      .is("archived_at", null)
      .eq("pipeline_status", "lead");

  const activeClientsQ = () =>
    supabase
      .from("clients")
      .select("user_id", { count: "exact", head: true })
      .is("deleted_at", null)
      .is("archived_at", null)
      .eq("pipeline_status", "client");

  const createdLeads = (fromIso: string | null, untilIso: string | null) => {
    let q = supabase
      .from("clients")
      .select("user_id", { count: "exact", head: true })
      .is("deleted_at", null)
      .is("archived_at", null)
      .eq("pipeline_status", "lead");
    if (fromIso) q = q.gte("created_at", fromIso);
    if (untilIso) q = q.lt("created_at", untilIso);
    return q;
  };

  const createdClients = (fromIso: string | null, untilIso: string | null) => {
    let q = supabase
      .from("clients")
      .select("user_id", { count: "exact", head: true })
      .is("deleted_at", null)
      .is("archived_at", null)
      .eq("pipeline_status", "client");
    if (fromIso) q = q.gte("created_at", fromIso);
    if (untilIso) q = q.lt("created_at", untilIso);
    return q;
  };

  const sessions = (fromIso: string | null, untilIso: string | null) => {
    let q = supabase
      .from("therapy_sessions")
      .select("id", { count: "exact", head: true });
    if (fromIso) q = q.gte("created_at", fromIso);
    if (untilIso) q = q.lt("created_at", untilIso);
    return q;
  };

  const [
    openLeads,
    activeClients,
    archived,
    newLeads,
    prevLeads,
    newClients,
    prevClients,
    newSessions,
    prevSessions,
    userCount,
    courseCount,
    primaryTherapists,
    extraTherapists,
    createdRows,
    recentRows,
    assignmentRows,
  ] = await Promise.all([
    exactCount(openLeadsQ()),
    exactCount(activeClientsQ()),
    exactCount(
      supabase
        .from("clients")
        .select("user_id", { count: "exact", head: true })
        .is("deleted_at", null)
        .not("archived_at", "is", null)
    ),
    exactCount(createdLeads(sinceIso, null)),
    prevSinceIso
      ? exactCount(createdLeads(prevSinceIso, sinceIso))
      : Promise.resolve(null),
    exactCount(createdClients(sinceIso, null)),
    prevSinceIso
      ? exactCount(createdClients(prevSinceIso, sinceIso))
      : Promise.resolve(null),
    exactCount(sessions(sinceIso, null)),
    prevSinceIso
      ? exactCount(sessions(prevSinceIso, sinceIso))
      : Promise.resolve(null),
    exactCount(
      supabase.from("profiles").select("user_id", { count: "exact", head: true })
    ),
    exactCount(
      supabase
        .from("courses")
        .select("id", { count: "exact", head: true })
        .is("deleted_at", null)
    ),
    supabase.from("profiles").select("user_id").eq("role", "therapist"),
    supabase.from("profile_extra_roles").select("user_id").eq("role", "therapist"),
    fetchCreatedRows(supabase, sinceIso),
    supabase
      .from("clients")
      .select("user_id, pipeline_status, created_at, archived_at")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(6)
      .gte("created_at", sinceIso ?? "1970-01-01T00:00:00.000Z"),
    supabase
      .from("clients")
      .select("therapist_user_id")
      .is("deleted_at", null)
      .is("archived_at", null)
      .eq("pipeline_status", "client")
      .not("therapist_user_id", "is", null)
      .limit(2000),
  ]);

  if (primaryTherapists.error) throw new Error(primaryTherapists.error.message);
  if (extraTherapists.error) throw new Error(extraTherapists.error.message);
  if (recentRows.error) throw new Error(recentRows.error.message);
  if (assignmentRows.error) throw new Error(assignmentRows.error.message);

  const therapistIds = new Set<string>();
  for (const row of primaryTherapists.data ?? []) therapistIds.add(row.user_id);
  for (const row of extraTherapists.data ?? []) therapistIds.add(row.user_id);

  const recentIds = (recentRows.data ?? []).map((row) => row.user_id);
  const counts = new Map<string, number>();
  for (const row of assignmentRows.data ?? []) {
    const id = row.therapist_user_id;
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const topIds = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([id]) => id);

  const profileIds = [...new Set([...recentIds, ...topIds])];
  const { data: people, error: peopleError } =
    profileIds.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("profiles")
          .select("user_id, first_name, last_name, display_alias, client_id")
          .in("user_id", profileIds);
  if (peopleError) throw new Error(peopleError.message);

  const byId = new Map((people ?? []).map((person) => [person.user_id, person]));

  const recent: CockpitRecent[] = (recentRows.data ?? []).map((row) => {
    const person = byId.get(row.user_id);
    const name = person
      ? resolvePersonLabel(
          person.first_name,
          person.last_name,
          null,
          person.display_alias
        )
      : "Ohne Namen";
    const slug = person?.client_id?.trim().toLowerCase();
    const kind = row.archived_at
      ? "Archiviert"
      : row.pipeline_status === "client"
        ? "Klient"
        : "Lead";
    return {
      name,
      kind,
      at: formatWhen(row.created_at),
      href: slug ? `/admin/users/${slug}/info` : "/admin/leads",
    };
  });

  const topTherapists: CockpitTherapist[] = topIds.map((id) => {
    const person = byId.get(id);
    const name = person
      ? resolvePersonLabel(
          person.first_name,
          person.last_name,
          null,
          person.display_alias
        )
      : "Therapeut";
    return {
      name,
      clients: counts.get(id) ?? 0,
      href: `/admin/clients?therapeut=${encodeURIComponent(name)}`,
    };
  });

  const mix = buildMix(createdRows);
  const stockHint = "aktueller Stand";

  const kpis: CockpitKpi[] = [
    {
      id: "therapists",
      label: "Therapeuten",
      value: therapistIds.size,
      hint: stockHint,
      delta: null,
    },
    {
      id: "activeClients",
      label: "Aktive Klienten",
      value: activeClients,
      hint: stockHint,
      delta: null,
    },
    {
      id: "openLeads",
      label: "Offene Leads",
      value: openLeads,
      hint: stockHint,
      delta: null,
    },
    {
      id: "archived",
      label: "Archiviert",
      value: archived,
      hint: stockHint,
      delta: null,
    },
    {
      id: "newLeads",
      label: "Neue Leads",
      value: newLeads,
      hint: periodHint,
      delta: prevLeads,
    },
    {
      id: "newClients",
      label: "Neue Klienten",
      value: newClients,
      hint: periodHint,
      delta: prevClients,
    },
    {
      id: "sessions",
      label: "Sitzungen",
      value: newSessions,
      hint: periodHint,
      delta: prevSessions,
    },
    {
      id: "users",
      label: "Nutzer",
      value: userCount,
      hint: stockHint,
      delta: null,
    },
    {
      id: "courses",
      label: "Kurse",
      value: courseCount,
      hint: stockHint,
      delta: null,
    },
  ];

  return {
    range,
    rangeLabel,
    adminLabel,
    kpis,
    series: buildSeries(createdRows, range, since, now),
    mix: mix.slices,
    mixTotal: mix.total,
    recent,
    topTherapists,
  };
}
