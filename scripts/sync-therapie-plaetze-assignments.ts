/**
 * Softlaunch: Therapie-Plätze MD/allowlist → therapist assignments + on_hold.
 * Only plaetze clients stay "active"; un-archives plaetze rows wrongly archived.
 *
 *   npx tsx scripts/sync-therapie-plaetze-assignments.ts
 *   npx tsx scripts/sync-therapie-plaetze-assignments.ts --apply
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { resolve } from "path";
import allowlist from "../src/data/therapiePlaetzeAllowlist.json";
import meta from "../src/data/therapiePlaetzeMeta.json";

config({ path: resolve(process.cwd(), ".env.local") });

const APPLY = process.argv.includes("--apply");

function normalizePersonKey(first: string, last: string): string {
  return `${first} ${last}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/-/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function nameKeyFromFull(full: string): string {
  const clean = full.replace(/^\(|\)$/g, "").trim();
  const parts = clean.split(/\s+/);
  return normalizePersonKey(parts[0] ?? "", parts.slice(1).join(" "));
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing env");
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const { data: therapists } = await sb
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias, role")
    .eq("role", "therapist");

  const therapistByKey = new Map<string, string>();
  for (const t of therapists ?? []) {
    const keys = [
      (t.display_alias ?? "").split(/\s+/)[0],
      t.first_name,
    ]
      .filter(Boolean)
      .map((s) =>
        String(s)
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/ö/g, "oe")
          .replace(/ü/g, "ue")
          .replace(/ä/g, "ae")
          .replace(/[^a-z]/g, "")
      );
    for (const k of keys) {
      if (k) therapistByKey.set(k, t.user_id);
    }
  }
  // aliases
  if (therapistByKey.has("omer") && !therapistByKey.has("oemer")) {
    therapistByKey.set("oemer", therapistByKey.get("omer")!);
  }

  const { data: profiles } = await sb
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias, client_id, role")
    .eq("role", "client");

  const byName = new Map<string, { user_id: string; client_id: string | null; label: string }[]>();
  for (const p of profiles ?? []) {
    const label =
      (p.display_alias ?? "").trim() ||
      `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim();
    const keys = new Set<string>();
    keys.add(normalizePersonKey(p.first_name ?? "", p.last_name ?? ""));
    if (p.display_alias) keys.add(nameKeyFromFull(p.display_alias));
    keys.add(nameKeyFromFull(label));
    for (const k of keys) {
      if (!k) continue;
      const list = byName.get(k) ?? [];
      list.push({
        user_id: p.user_id,
        client_id: p.client_id,
        label,
      });
      byName.set(k, list);
    }
  }

  const onHoldSet = new Set(
    (meta.onHold as string[]).map((n) => nameKeyFromFull(n))
  );

  let assigned = 0;
  let onHoldSetCount = 0;
  let unarchived = 0;
  let missing: string[] = [];
  const plaetzeUserIds = new Set<string>();

  for (const [tKey, names] of Object.entries(allowlist as Record<string, string[]>)) {
    const therapistId = therapistByKey.get(tKey);
    if (!therapistId) {
      console.warn("No therapist profile for", tKey);
      continue;
    }
    for (const name of names) {
      const key = nameKeyFromFull(name);
      const matches = byName.get(key) ?? [];
      if (matches.length === 0) {
        missing.push(`${tKey}: ${name}`);
        continue;
      }
      // Prefer non-deleted, richer client
      const { data: clients } = await sb
        .from("clients")
        .select("user_id, intake_data, archived_at, deleted_at, therapist_user_id, pipeline_status")
        .in(
          "user_id",
          matches.map((m) => m.user_id)
        );
      const alive = (clients ?? []).filter((c) => !c.deleted_at);
      const pick =
        alive.find((c) => c.therapist_user_id === therapistId) ||
        alive.sort(
          (a, b) =>
            JSON.stringify(b.intake_data ?? {}).length -
            JSON.stringify(a.intake_data ?? {}).length
        )[0];
      if (!pick) {
        missing.push(`${tKey}: ${name} (no client row)`);
        continue;
      }
      plaetzeUserIds.add(pick.user_id);
      const intake =
        pick.intake_data &&
        typeof pick.intake_data === "object" &&
        !Array.isArray(pick.intake_data)
          ? { ...(pick.intake_data as object) }
          : {};
      const hold = onHoldSet.has(key);
      const nextIntake = {
        ...intake,
        on_hold: hold,
        therapist_name:
          (intake as { therapist_name?: string }).therapist_name ||
          tKey.charAt(0).toUpperCase() + tKey.slice(1),
        plaetze_source: meta.source,
      };

      const needsUpdate =
        pick.therapist_user_id !== therapistId ||
        pick.pipeline_status !== "client" ||
        Boolean(pick.archived_at) ||
        Boolean((intake as { on_hold?: boolean }).on_hold) !== hold;

      if (needsUpdate) {
        assigned++;
        if (pick.archived_at) unarchived++;
        if (hold) onHoldSetCount++;
        console.log(
          `${APPLY ? "APPLY" : "DRY"} ${name} → ${tKey}${hold ? " [on hold]" : ""}${pick.archived_at ? " (unarchive)" : ""}`
        );
        if (APPLY) {
          await sb
            .from("clients")
            .update({
              therapist_user_id: therapistId,
              pipeline_status: "client",
              archived_at: null,
              access_revoked: false,
              intake_data: nextIntake,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", pick.user_id);
        }
      } else if (APPLY && (intake as { on_hold?: boolean }).on_hold !== hold) {
        await sb
          .from("clients")
          .update({
            intake_data: nextIntake,
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", pick.user_id);
        onHoldSetCount++;
      }
    }
  }

  console.log({
    mode: APPLY ? "APPLY" : "DRY-RUN",
    assigned,
    unarchived,
    onHoldSetCount,
    plaetzeClients: plaetzeUserIds.size,
    missing: missing.length,
  });
  if (missing.length) {
    console.log("MISSING:");
    for (const m of missing) console.log(" -", m);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
