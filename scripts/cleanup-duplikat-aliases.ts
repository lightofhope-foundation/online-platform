/**
 * Soft-delete DUPLIKAT → … leftovers from repair-milanote-data.ts.
 * Keep the richest twin; soft-delete the rest (deleted_at).
 *
 *   npx tsx scripts/cleanup-duplikat-aliases.ts
 *   npx tsx scripts/cleanup-duplikat-aliases.ts --apply
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { resolve } from "path";

config({ path: resolve(process.cwd(), ".env.local") });

const APPLY = process.argv.includes("--apply");

function normalizeName(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/^duplikat\s*→\s*/i, "")
    .replace(/[^a-z0-9äöüß]+/gi, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function extractEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const e = m?.[0]?.toLowerCase() ?? null;
  if (!e) return null;
  if (e.endsWith("@client.lightofhope.local")) return null;
  if (e.endsWith("@contacts.loh.internal")) return null;
  return e;
}

function score(row: {
  isDup: boolean;
  intakeLen: number;
  hasTherapist: boolean;
  realEmail: string | null;
  authLocal: boolean;
}): number {
  let s = row.intakeLen;
  if (row.realEmail) s += 5000;
  if (row.hasTherapist) s += 500;
  if (!row.authLocal) s += 200;
  if (!row.isDup) s += 50;
  return s;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase env");
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const { data: profiles, error } = await sb
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias, client_id")
    .eq("role", "client");
  if (error) throw error;

  const { data: clients } = await sb
    .from("clients")
    .select("user_id, intake_data, therapist_user_id, deleted_at, pipeline_status")
    .is("deleted_at", null);
  const clientBy = new Map((clients ?? []).map((c) => [c.user_id, c]));

  const authEmails = new Map<string, string>();
  for (let page = 1; page <= 30; page++) {
    const { data } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    for (const u of data?.users ?? []) {
      if (u.email) authEmails.set(u.id, u.email.toLowerCase());
    }
    if (!data?.users?.length || data.users.length < 200) break;
  }

  type Row = {
    user_id: string;
    client_id: string | null;
    label: string;
    isDup: boolean;
    key: string;
    intake: Record<string, unknown>;
    intakeLen: number;
    hasTherapist: boolean;
    realEmail: string | null;
    authLocal: boolean;
  };

  const rows: Row[] = [];
  for (const p of profiles ?? []) {
    const c = clientBy.get(p.user_id);
    if (!c) continue;
    const alias = (p.display_alias ?? "").trim();
    const label =
      alias ||
      `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() ||
      p.client_id ||
      p.user_id;
    const isDup = /^duplikat\s*→/i.test(alias);
    const key = normalizeName(
      isDup ? alias.replace(/^duplikat\s*→\s*/i, "") : label
    );
    if (!key) continue;
    const intake =
      c.intake_data && typeof c.intake_data === "object" && !Array.isArray(c.intake_data)
        ? (c.intake_data as Record<string, unknown>)
        : {};
    const auth = authEmails.get(p.user_id) ?? "";
    rows.push({
      user_id: p.user_id,
      client_id: p.client_id,
      label,
      isDup,
      key,
      intake,
      intakeLen: JSON.stringify(intake).length,
      hasTherapist: Boolean(c.therapist_user_id),
      realEmail: extractEmail(intake.email) ?? (auth.includes("@client.lightofhope.local") ? null : auth || null),
      authLocal: auth.endsWith("@client.lightofhope.local") || auth.endsWith("@contacts.loh.internal"),
    });
  }

  const byKey = new Map<string, Row[]>();
  for (const r of rows) {
    const list = byKey.get(r.key) ?? [];
    list.push(r);
    byKey.set(r.key, list);
  }

  let softDeleted = 0;
  let promoted = 0;
  let clearedAlias = 0;
  const report: string[] = [];

  for (const [key, group] of byKey) {
    const hasDup = group.some((g) => g.isDup);
    if (!hasDup) continue;
    if (group.length === 1) {
      // lone DUPLIKAT — just clear alias
      const only = group[0]!;
      const clean = only.label.replace(/^DUPLIKAT\s*→\s*/i, "").trim();
      report.push(`CLEAR-ALIAS ${only.client_id} ${clean}`);
      if (APPLY) {
        await sb
          .from("profiles")
          .update({ display_alias: clean })
          .eq("user_id", only.user_id);
      }
      clearedAlias++;
      continue;
    }

    group.sort((a, b) => score(b) - score(a));
    const keeper = group[0]!;
    const losers = group.slice(1);

    // Merge richer fields into keeper
    const merged = { ...keeper.intake };
    for (const loser of losers) {
      for (const [k, v] of Object.entries(loser.intake)) {
        const cur = merged[k];
        const curEmpty =
          cur == null ||
          cur === "" ||
          (typeof cur === "string" && cur.trim().length < 8);
        if (curEmpty && v != null && v !== "") merged[k] = v;
      }
    }
    if (keeper.realEmail) merged.email = keeper.realEmail;
    else {
      const fromLoser = losers.map((l) => l.realEmail).find(Boolean);
      if (fromLoser) merged.email = fromLoser;
    }

    const cleanName = keeper.label.replace(/^DUPLIKAT\s*→\s*/i, "").trim();
    report.push(
      `KEEP ${keeper.client_id} (${cleanName}, score=${score(keeper)}) ← drop ${losers
        .map((l) => l.client_id)
        .join(", ")}`
    );

    if (APPLY) {
      await sb
        .from("clients")
        .update({
          intake_data: merged,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", keeper.user_id);
      await sb
        .from("profiles")
        .update({ display_alias: cleanName || null })
        .eq("user_id", keeper.user_id);

      if (keeper.authLocal && typeof merged.email === "string") {
        try {
          await sb.auth.admin.updateUserById(keeper.user_id, {
            email: String(merged.email).toLowerCase(),
            email_confirm: true,
          });
        } catch {
          /* email may already exist on another user */
        }
      }

      for (const loser of losers) {
        await sb
          .from("clients")
          .update({
            deleted_at: new Date().toISOString(),
            access_revoked: true,
            therapist_user_id: null,
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", loser.user_id);
        softDeleted++;
      }
      promoted++;
    } else {
      softDeleted += losers.length;
      promoted++;
    }
  }

  console.log(APPLY ? "APPLY mode" : "DRY-RUN (pass --apply)");
  console.log({ promoted, softDeleted, clearedAlias, sample: report.slice(0, 15) });
  console.log(`… ${report.length} groups`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
