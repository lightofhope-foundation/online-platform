import { randomBytes } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export function createRecordingsShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export function recordingsSharePublicPath(token: string): string {
  return `/a/${encodeURIComponent(token)}`;
}

/** Prod / Preview / Local — für „Link kopieren“. */
export function recordingsShareAbsoluteUrl(token: string): string {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "https://online-platform-olive.vercel.app";
  return `${base}${recordingsSharePublicPath(token)}`;
}

/**
 * Stellt sicher, dass ein Share-Token existiert (idempotent).
 * Gibt den Token zurück.
 */
export async function ensureRecordingsShareToken(
  supabase: SupabaseClient,
  clientUserId: string
): Promise<string> {
  const { data: existing } = await supabase
    .from("clients")
    .select("recordings_share_token")
    .eq("user_id", clientUserId)
    .maybeSingle();

  const current =
    typeof existing?.recordings_share_token === "string"
      ? existing.recordings_share_token.trim()
      : "";
  if (current) return current;

  const token = createRecordingsShareToken();
  const { error } = await supabase
    .from("clients")
    .update({
      recordings_share_token: token,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", clientUserId);
  if (error) throw new Error(error.message);
  return token;
}

export async function rotateRecordingsShareToken(
  supabase: SupabaseClient,
  clientUserId: string
): Promise<string> {
  const token = createRecordingsShareToken();
  const { error } = await supabase
    .from("clients")
    .update({
      recordings_share_token: token,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", clientUserId);
  if (error) throw new Error(error.message);
  return token;
}
