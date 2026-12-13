"use server";

import { revalidatePath } from "next/cache";
import { checkTherapistAccess } from "@/lib/authRoles";
import {
  assertTherapistOwnsClient,
  resolveClientProfileByClientId,
} from "@/lib/clientVideoUnlock";
import {
  isValidClientIdFormat,
  normalizeClientIdForUrl,
} from "@/lib/clientId";
import {
  ensureRecordingsShareToken,
  recordingsShareAbsoluteUrl,
  rotateRecordingsShareToken,
} from "@/lib/recordingsShare";
async function resolveOwnedClient(clientIdRaw: string) {
  const clientId = normalizeClientIdForUrl(clientIdRaw);
  if (!isValidClientIdFormat(clientId)) {
    return { ok: false as const, error: "Ungültige Klienten-ID." };
  }
  const { user, supabase, roles } = await checkTherapistAccess();
  const resolved = await resolveClientProfileByClientId(supabase, clientId);
  await assertTherapistOwnsClient(supabase, user.id, resolved.userId, roles);
  return { ok: true as const, supabase, resolved, roles, user };
}

export async function getOrCreateRecordingsShareLink(
  clientId: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    const ctx = await resolveOwnedClient(clientId);
    if (!ctx.ok) return ctx;
    const token = await ensureRecordingsShareToken(
      ctx.supabase,
      ctx.resolved.userId
    );
    return { ok: true, url: recordingsShareAbsoluteUrl(token) };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Link fehlgeschlagen",
    };
  }
}

export async function regenerateRecordingsShareLink(
  clientId: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  try {
    const ctx = await resolveOwnedClient(clientId);
    if (!ctx.ok) return ctx;
    const token = await rotateRecordingsShareToken(
      ctx.supabase,
      ctx.resolved.userId
    );
    revalidatePath(
      `/therapist/clients/${ctx.resolved.clientId.toLowerCase()}/sitzungsaufnahmen`
    );
    return { ok: true, url: recordingsShareAbsoluteUrl(token) };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Link fehlgeschlagen",
    };
  }
}
