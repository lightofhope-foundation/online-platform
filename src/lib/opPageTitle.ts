import type { Metadata } from "next";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import {
  clientIdLookupVariants,
  isValidClientIdFormat,
  normalizeClientIdForUrl,
} from "@/lib/clientId";
import { resolvePersonLabel } from "@/lib/formatDisplayName";
import {
  normalizePipelineStatus,
  PIPELINE_STATUS_LABEL,
} from "@/lib/pipelineStatus";

/**
 * Browser-Tab: Root-Template ist `(OP) %s`.
 * Aufruf: `opTitle("Therapeut", "Meine Klienten")` → Tab "(OP) Therapeut: Meine Klienten"
 */
export function opTitle(role: string, topic: string): Metadata {
  const r = role.trim();
  const t = topic.trim();
  return { title: t ? `${r}: ${t}` : r };
}

/** Für generateMetadata bei Akte / Lead — Status + Name (+ optional Unterseite). */
export async function opTitleForClientSlug(
  slug: string,
  suffix?: string
): Promise<Metadata> {
  const clientId = normalizeClientIdForUrl(slug);
  if (!isValidClientIdFormat(clientId)) {
    return opTitle("Akte", "Unbekannt");
  }

  const supabase = getSupabaseAdminClient();
  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias")
    .in("client_id", clientIdLookupVariants(clientId))
    .limit(1);
  const profile = profiles?.[0];
  if (!profile) return opTitle("Akte", clientId);

  const { data: client } = await supabase
    .from("clients")
    .select("pipeline_status")
    .eq("user_id", profile.user_id)
    .maybeSingle();

  const status = normalizePipelineStatus(client?.pipeline_status);
  const kind = PIPELINE_STATUS_LABEL[status]; // Lead | Klient | Verloren
  const name = resolvePersonLabel(
    profile.first_name,
    profile.last_name,
    null,
    profile.display_alias
  );
  const topic = suffix?.trim()
    ? `${name || clientId} · ${suffix.trim()}`
    : name || clientId;

  return opTitle(kind, topic);
}
