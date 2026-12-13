import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";

export type LeadChannelOption = { slug: string; label: string };

const FALLBACK: LeadChannelOption[] = [
  { slug: "bark", label: "Bark" },
  { slug: "google", label: "Google Ads" },
  { slug: "meta", label: "Meta" },
];

/** „Empfehlung“ → empfehlung, Umlaute aufgelöst. */
export function slugifyLeadChannel(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export async function fetchLeadChannels(): Promise<LeadChannelOption[]> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from("lead_channels")
    .select("slug, label, sort_order")
    .order("sort_order", { ascending: true })
    .order("label", { ascending: true });

  if (error || !data?.length) return FALLBACK;
  return data.map((row) => ({ slug: row.slug, label: row.label }));
}

export async function fetchLeadChannelLabelMap(): Promise<Map<string, string>> {
  const options = await fetchLeadChannels();
  return new Map(options.map((o) => [o.slug, o.label]));
}
