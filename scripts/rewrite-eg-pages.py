# -*- coding: utf-8 -*-
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

(ROOT / "src/app/setter/eg/page.tsx").write_text(
    """import type { Metadata } from \"next\";
import Link from \"next/link\";
import { checkSetterAccess } from \"@/lib/checkSetterAccess\";
import { fetchMeineEgLeads } from \"@/lib/egMeineLeads\";
import { LEAD_CHANNEL_META } from \"@/lib/notion/pipelineDb\";
import { opTitle } from \"@/lib/opPageTitle\";
import { getSupabaseAdminClient } from \"@/lib/supabaseAdmin\";

export const metadata: Metadata = opTitle(\"Erstgespraechler\", \"Ueberblick\");

export const dynamic = \"force-dynamic\";

/** EG overview — channel cards open Meine Leads. No heavy sync (Regel 9). */
export default async function ErstgespraechlerHomePage() {
  const { user } = await checkSetterAccess();
  const supabase = getSupabaseAdminClient();
  const items = await fetchMeineEgLeads(supabase, user.id);

  const counts = { google: 0, meta: 0, bark: 0 };
  for (const row of items) {
    if (row.channel === \"google\" || row.channel === \"meta\" || row.channel === \"bark\") {
      counts[row.channel] += 1;
    }
  }

  const cards: {
    href: string;
    label: string;
    value: number;
    color?: string;
    bg?: string;
    border?: string;
  }[] = [
    {
      href: \"/setter/eg/meine-leads\",
      label: \"Meine RP-Leads\",
      value: items.length,
    },
    ...([\"google\", \"meta\", \"bark\"] as const).map((ch) => {
      const meta = LEAD_CHANNEL_META[ch];
      return {
        href: `/setter/eg/meine-leads?channel=${ch}`,
        label: meta.label,
        value: counts[ch],
        color: meta.color,
        bg: meta.bg,
        border: meta.border,
      };
    }),
  ];

  return (
    <div className=\"space-y-6\">
      <div>
        <p className=\"text-xs uppercase tracking-[0.18em] text-[#63eca9]/80\">
          Ansicht Erstgespraechler
        </p>
        <h1 className=\"typo-section mt-1 font-normal text-white\">Ueberblick</h1>
        <p className=\"mt-1 max-w-3xl text-sm text-white/60\">
          Karte antippen → gefilterte Liste. Zuweisung unter der Lead-Akte: alle
          Erstgespraechler waehlbar.
        </p>
      </div>

      <div className=\"grid gap-3 sm:grid-cols-4\">
        {cards.map((card) => (
          <Link
            key={card.href + card.label}
            href={card.href}
            className=\"group rounded-2xl border border-white/12 bg-white/[0.03] p-4 transition hover:border-[#63eca9]/40 hover:bg-[#63eca9]/08 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#63eca9]/45\"
            style={
              card.border
                ? {
                    borderColor: card.border,
                    backgroundColor: card.bg,
                  }
                : undefined
            }
          >
            <p
              className=\"text-[11px] uppercase tracking-wide text-white/40 group-hover:text-white/70\"
              style={card.color ? { color: card.color } : undefined}
            >
              {card.label}
            </p>
            <p
              className=\"mt-1 text-2xl font-semibold text-white\"
              style={card.color ? { color: card.color } : undefined}
            >
              {card.value}
            </p>
            <p className=\"mt-2 text-[11px] text-white/35 group-hover:text-[#63eca9]/80\">
              Liste oeffnen →
            </p>
          </Link>
        ))}
      </div>

      <p className=\"text-xs text-white/35\">
        Klienten:{\" \"}
        <Link href=\"/setter/eg/clients\" className=\"text-[#63eca9] hover:underline\">
          oeffnen
        </Link>
      </p>
    </div>
  );
}
""",
    encoding="utf-8",
    newline="\n",
)

(ROOT / "src/app/setter/eg/meine-leads/page.tsx").write_text(
    """import type { Metadata } from \"next\";
import { Suspense } from \"react\";
import Link from \"next/link\";
import { MeineEgLeadsList } from \"@/components/setter/MeineEgLeadsList\";
import { NewLeadLauncher } from \"@/components/setter/NewLeadLauncher\";
import { checkSetterAccess } from \"@/lib/checkSetterAccess\";
import { fetchMeineEgLeads } from \"@/lib/egMeineLeads\";
import { opTitle } from \"@/lib/opPageTitle\";
import { getSupabaseAdminClient } from \"@/lib/supabaseAdmin\";
import { userHasPortalRole } from \"@/lib/userRoles\";

export const metadata: Metadata = opTitle(\"Erstgespraechler\", \"Meine Leads\");

export const dynamic = \"force-dynamic\";

/** EG RP leads with channel filter. No Notion full sync — Supabase only (Regel 9). */
export default async function MeineEgLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string }>;
}) {
  const { user, roles } = await checkSetterAccess();
  const allowed =
    userHasPortalRole(roles, \"erstgespraechler\") ||
    userHasPortalRole(roles, \"admin\") ||
    userHasPortalRole(roles, \"teamlead\");

  if (!allowed) {
    return (
      <div className=\"rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-sm text-white/60\">
        Dieser Bereich ist fuer Erstgespraechler.
      </div>
    );
  }

  const params = await searchParams;
  const channelRaw = params.channel?.trim().toLowerCase();
  const initialChannel =
    channelRaw === \"google\" ||
    channelRaw === \"meta\" ||
    channelRaw === \"bark\" ||
    channelRaw === \"all\"
      ? channelRaw
      : \"all\";

  const supabase = getSupabaseAdminClient();
  const items = await fetchMeineEgLeads(supabase, user.id);

  return (
    <div className=\"space-y-6\">
      <div className=\"flex flex-wrap items-start justify-between gap-3\">
        <div>
          <Link
            href=\"/setter/eg\"
            className=\"text-sm text-[#63eca9] hover:underline\"
          >
            ← Ueberblick
          </Link>
          <p className=\"mt-3 text-xs uppercase tracking-[0.18em] text-[#63eca9]/80\">
            Erstgespraechler
          </p>
          <h1 className=\"typo-section mt-1 font-normal text-white\">Meine Leads</h1>
          <Suspense fallback={<div className=\"mt-3 h-12\" />}>
            <NewLeadLauncher area=\"eg\" defaultEgUserId={user.id} lockEg />
          </Suspense>
          <p className=\"mt-3 max-w-3xl text-sm text-white/60\">
            Zugewiesene Leads: Notion RP bezahlt oder manuell angelegt. Filter:
            Google (gruen), Meta (blau), Bark (weiss).
          </p>
        </div>
      </div>

      <MeineEgLeadsList
        key={initialChannel}
        items={items}
        initialChannel={initialChannel}
      />
    </div>
  );
}
""",
    encoding="utf-8",
    newline="\n",
)

print("rewrote eg pages")
