import Link from "next/link";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { fetchMeineEgLeads } from "@/lib/egMeineLeads";
import { LEAD_CHANNEL_META } from "@/lib/notion/pipelineDb";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Erstgespr�chler", "�berblick");


export const dynamic = "force-dynamic";

/**
 * EG Überblick — Karten öffnen Meine Leads mit Kanal-Filter.
 * Kein schwerer Sync (Regel 9).
 */
export default async function ErstgespraechlerHomePage() {
  const { user } = await checkSetterAccess();
  const supabase = getSupabaseAdminClient();
  const items = await fetchMeineEgLeads(supabase, user.id);

  const counts = { google: 0, meta: 0, bark: 0 };
  for (const row of items) {
    if (row.channel === "google" || row.channel === "meta" || row.channel === "bark") {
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
      href: "/setter/eg/meine-leads",
      label: "Meine RP-Leads",
      value: items.length,
    },
    ...(["google", "meta", "bark"] as const).map((ch) => {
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
    <div className="space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-[#63eca9]/80">
          Ansicht Erstgesprächler
        </p>
        <h1 className="typo-section mt-1 font-normal text-white">Überblick</h1>
        <p className="mt-1 max-w-3xl text-sm text-white/60">
          Karte antippen → gefilterte Liste. Zuweisung unter der Lead-Akte: alle
          Erstgesprächler wählbar.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.href + card.label}
            href={card.href}
            className="group rounded-2xl border border-white/12 bg-white/[0.03] p-4 transition hover:border-[#63eca9]/40 hover:bg-[#63eca9]/08 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#63eca9]/45"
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
              className="text-[11px] uppercase tracking-wide text-white/40 group-hover:text-white/70"
              style={card.color ? { color: card.color } : undefined}
            >
              {card.label}
            </p>
            <p
              className="mt-1 text-2xl font-semibold text-white"
              style={card.color ? { color: card.color } : undefined}
            >
              {card.value}
            </p>
            <p className="mt-2 text-[11px] text-white/35 group-hover:text-[#63eca9]/80">
              Liste öffnen →
            </p>
          </Link>
        ))}
      </div>

      <p className="text-xs text-white/35">
        Klienten:{" "}
        <Link href="/setter/eg/clients" className="text-[#63eca9] hover:underline">
          öffnen
        </Link>
      </p>
    </div>
  );
}
