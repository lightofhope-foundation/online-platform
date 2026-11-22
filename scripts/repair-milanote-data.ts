/**
 * Repair pass after Nov sync issues:
 * 1) Re-import ALL lead-vault MDs (incl. September - 26) → intake merge
 * 2) Deduplicate same-name client profiles (keep richest intake)
 * 3) Clear therapist assignments not on Therapie-Plätze 22.11.
 * 4) Fix abbreviated display_alias ("Lilli R.") → full name
 *
 * Usage: npx tsx scripts/repair-milanote-data.ts
 */
import { createClient } from "@supabase/supabase-js";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import {
  normalizePersonKey,
  parseLeadVaultMonthMarkdown,
} from "../src/lib/parseLeadVaultMd";
import allowlistJson from "../src/data/therapiePlaetzeAllowlist.json";

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(resolve(process.cwd(), ".env.local"));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function richness(intake: Record<string, unknown>): number {
  return [
    "problems",
    "goals",
    "expectations",
    "side_note",
    "phone",
    "email",
    "address",
    "value_set",
    "consequences",
  ]
    .map((k) => String(intake[k] ?? "").trim().length)
    .reduce((a, b) => a + b, 0);
}

function collectAllMarkdowns(): string[] {
  const root = resolve(process.cwd(), "../loh-team/lead-vault");
  const out: string[] = [];
  function walk(dir: string) {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) {
        walk(p);
        continue;
      }
      if (!name.endsWith(".md")) continue;
      if (/Mathias Arnold/i.test(name)) continue;
      out.push(p);
    }
  }
  walk(root);
  return out.sort();
}

function therapistKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ö/g, "oe")
    .split(/\s+/)[0]
    .trim();
}

function nameKeyFromFull(full: string): string {
  const parts = full.trim().split(/\s+/);
  return normalizePersonKey(parts[0] ?? "", parts.slice(1).join(" "));
}

async function main() {
  const files = collectAllMarkdowns();
  console.log("Lead-vault files:", files.length);

  // Build people map (richest wins, later months overwrite equal)
  const people = new Map<
    string,
    {
      firstName: string;
      lastName: string;
      name: string;
      intake: Record<string, unknown>;
      rich: number;
      from: string;
    }
  >();
  const byEmail = new Map<string, string>(); // email → person key

  for (const mdPath of files) {
    const parsed = parseLeadVaultMonthMarkdown(readFileSync(mdPath, "utf8"));
    for (const person of parsed) {
      if (/^muster$/i.test(person.name) || /november\s*-/i.test(person.name))
        continue;
      const key = normalizePersonKey(person.firstName, person.lastName);
      if (!key) continue;
      const rich = richness(person.intake as Record<string, unknown>);
      const prev = people.get(key);
      if (!prev || rich >= prev.rich) {
        people.set(key, {
          firstName: person.firstName,
          lastName: person.lastName,
          name: person.name,
          intake: person.intake as Record<string, unknown>,
          rich,
          from: mdPath,
        });
      }
      const email = String(person.intake.email ?? "")
        .trim()
        .toLowerCase();
      if (email) byEmail.set(email, key);
    }
  }
  console.log("Unique Milanote people:", people.size);

  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, client_id, display_alias")
    .eq("role", "client");

  const { data: clients } = await supabase
    .from("clients")
    .select(
      "user_id, therapist_user_id, pipeline_status, intake_data, archived_at, access_revoked"
    )
    .is("deleted_at", null);

  const clientByUser = new Map((clients ?? []).map((c) => [c.user_id, c]));

  // Index profiles by name key
  const profilesByKey = new Map<string, typeof profiles>();
  for (const p of profiles ?? []) {
    const key = normalizePersonKey(p.first_name ?? "", p.last_name ?? "");
    if (!key) continue;
    const list = profilesByKey.get(key) ?? [];
    list.push(p);
    profilesByKey.set(key, list);
  }

  let intakeUpdated = 0;
  let dupsMerged = 0;
  let aliasFixed = 0;
  let unassigned = 0;

  // --- Dedup + intake update ---
  for (const [key, person] of people) {
    let matches = profilesByKey.get(key) ?? [];
    // email fallback
    const email = String(person.intake.email ?? "")
      .trim()
      .toLowerCase();
    if (matches.length === 0 && email) {
      for (const p of profiles ?? []) {
        const c = clientByUser.get(p.user_id);
        const e = String(
          (c?.intake_data as Record<string, unknown> | null)?.email ?? ""
        )
          .trim()
          .toLowerCase();
        if (e === email) matches.push(p);
      }
    }
    if (matches.length === 0) continue;

    // Pick keeper = richest existing intake, else first
    matches = [...matches].sort((a, b) => {
      const ra = richness(
        (clientByUser.get(a.user_id)?.intake_data ?? {}) as Record<
          string,
          unknown
        >
      );
      const rb = richness(
        (clientByUser.get(b.user_id)?.intake_data ?? {}) as Record<
          string,
          unknown
        >
      );
      return rb - ra;
    });
    const keeper = matches[0];
    const losers = matches.slice(1);

    for (const loser of losers) {
      // Merge any richer fields then archive duplicate
      const loserClient = clientByUser.get(loser.user_id);
      const keeperClient = clientByUser.get(keeper.user_id);
      const loserIntake = (loserClient?.intake_data ?? {}) as Record<
        string,
        unknown
      >;
      const keeperIntake = (keeperClient?.intake_data ?? {}) as Record<
        string,
        unknown
      >;
      const merged = {
        ...loserIntake,
        ...keeperIntake,
        ...person.intake,
        source: "milanote-lead-vault",
        milanote_name: person.name,
        imported_at: new Date().toISOString(),
      };
      if (keeperClient) {
        await supabase
          .from("clients")
          .update({
            intake_data: merged,
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", keeper.user_id);
      }
      await supabase
        .from("clients")
        .update({
          access_revoked: true,
          archived_at: new Date().toISOString(),
          therapist_user_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", loser.user_id);
      // Mark profile alias so it's obvious
      await supabase
        .from("profiles")
        .update({
          display_alias: `DUPLIKAT → ${person.name}`,
        })
        .eq("user_id", loser.user_id);
      dupsMerged++;
    }

    // Update keeper intake (always merge Milanote content when richer or empty)
    const keeperClient = clientByUser.get(keeper.user_id);
    const prev = (keeperClient?.intake_data ?? {}) as Record<string, unknown>;
    const prevRich = richness(prev);
    if (person.rich >= 20 || prevRich < 40) {
      const merged = {
        ...prev,
        ...person.intake,
        // keep notion_infotext if Milanote has no problems duplicate
        notion_infotext: prev.notion_infotext,
        source: "milanote-lead-vault",
        milanote_name: person.name,
        imported_at: new Date().toISOString(),
        imported_from:
          person.from.replace(/\\/g, "/").split("/loh-team/").pop() ??
          person.from,
      };
      const therapistRaw = String(person.intake.therapist_name ?? "").trim();
      const isClient = Boolean(therapistRaw && therapistRaw !== "-");
      await supabase
        .from("clients")
        .update({
          intake_data: merged,
          pipeline_status: isClient ? "client" : "lead",
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", keeper.user_id);
      intakeUpdated++;
    }

    // Full name on profile
    await supabase
      .from("profiles")
      .update({
        first_name: person.firstName,
        last_name: person.lastName,
        display_alias: person.name,
      })
      .eq("user_id", keeper.user_id);
  }

  // Fix abbreviated aliases everywhere
  for (const p of profiles ?? []) {
    const alias = (p.display_alias ?? "").trim();
    if (/^[A-Za-zÄÖÜäöüß]+\s+[A-Za-zÄÖÜäöüß]\.$/.test(alias)) {
      const full = `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim();
      if (full) {
        await supabase
          .from("profiles")
          .update({ display_alias: full })
          .eq("user_id", p.user_id);
        aliasFixed++;
      }
    }
  }

  // Clear therapist assignments not on allowlist
  const allow = allowlistJson as Record<string, string[]>;
  const allowedByTherapist = new Map<string, Set<string>>();
  for (const [t, names] of Object.entries(allow)) {
    allowedByTherapist.set(
      therapistKey(t),
      new Set(names.map((n) => nameKeyFromFull(n)))
    );
  }

  const { data: therapists } = await supabase
    .from("profiles")
    .select("user_id, first_name, display_alias")
    .eq("role", "therapist");
  const thNameById = new Map(
    (therapists ?? []).map((t) => [
      t.user_id,
      therapistKey(t.display_alias || t.first_name || ""),
    ])
  );

  for (const c of clients ?? []) {
    if (!c.therapist_user_id || c.archived_at) continue;
    const profile = (profiles ?? []).find((p) => p.user_id === c.user_id);
    if (!profile) continue;
    const tk = thNameById.get(c.therapist_user_id);
    if (!tk) continue;
    const allowed = allowedByTherapist.get(tk);
    if (!allowed) continue;
    const key = normalizePersonKey(
      profile.first_name ?? "",
      profile.last_name ?? ""
    );
    if (!allowed.has(key)) {
      // Keep pipeline_status — only hide from therapist board via missing therapist_user_id
      await supabase
        .from("clients")
        .update({
          therapist_user_id: null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", c.user_id);
      unassigned++;
    }
  }

  // Spot-check Jaqueline
  const { data: jq } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias, client_id")
    .ilike("first_name", "Jaqueline%")
    .limit(5);
  const jqDetails = [];
  for (const p of jq ?? []) {
    const { data: c } = await supabase
      .from("clients")
      .select("pipeline_status, intake_data, therapist_user_id, archived_at")
      .eq("user_id", p.user_id)
      .maybeSingle();
    jqDetails.push({
      ...p,
      pipeline_status: c?.pipeline_status,
      archived: Boolean(c?.archived_at),
      problemsLen: String(
        (c?.intake_data as Record<string, unknown> | null)?.problems ?? ""
      ).length,
      sideNoteLen: String(
        (c?.intake_data as Record<string, unknown> | null)?.side_note ?? ""
      ).length,
      therapist: c?.therapist_user_id ? "yes" : "no",
    });
  }

  console.log(
    JSON.stringify(
      {
        intakeUpdated,
        dupsMerged,
        aliasFixed,
        unassignedOffPlaetze: unassigned,
        jaquelineCheck: jqDetails,
      },
      null,
      2
    )
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
