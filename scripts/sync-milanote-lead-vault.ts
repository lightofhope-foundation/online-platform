/**
 * Sync Milanote Lead-Vault month MDs → profiles/clients.
 *
 * Rule (Milanote):
 *   - Therapeut field empty → pipeline_status = lead (no therapist_user_id)
 *   - Therapeut set → pipeline_status = client + assign matching therapist
 *
 * Side Note = Notion sidenotes (copy-paste).
 * Bark→Notion Infotext is NOT in these MDs (stays in Notion sync).
 *
 * Usage:
 *   npx tsx scripts/sync-milanote-lead-vault.ts
 *   npx tsx scripts/sync-milanote-lead-vault.ts --dirs "September - rest,Oktober,november"
 *   npx tsx scripts/sync-milanote-lead-vault.ts --dirs=ALL
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
  type ParsedLeadVaultPerson,
} from "../src/lib/parseLeadVaultMd";

const CLIENT_PASSWORD = "LohClient2026!";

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

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing Supabase env");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const THERAPIST_ALIASES: Record<string, string[]> = {
  boris: ["boris"],
  enisa: ["enisa"],
  sandra: ["sandra"],
  nathalie: ["nathalie", "natalie"],
  julie: ["julie"],
  soliyana: ["soliyana", "solyana"],
  klaudija: ["klaudija", "klaudia"],
  marla: ["marla"],
  mert: ["mert"],
  kevin: ["kevin"],
  omer: ["omer", "ömer", "oemr"],
  anna: ["anna"],
};

function therapistKeyFromName(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const t = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ä/g, "ae")
    .trim();
  if (!t || t === "-" || t === "–" || t === "—") return null;
  for (const [canon, aliases] of Object.entries(THERAPIST_ALIASES)) {
    if (aliases.some((a) => t === a || t.startsWith(a + " ") || t.includes(a))) {
      return canon;
    }
  }
  // first token fallback
  const first = t.split(/\s+/)[0];
  return first || null;
}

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

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 48);
}

function collectMarkdowns(dirs: string[]): string[] {
  const vaultRoot = resolve(process.cwd(), "../loh-team/lead-vault");
  const out: string[] = [];
  const seen = new Set<string>();

  const addFile = (p: string) => {
    if (seen.has(p)) return;
    if (!existsSync(p) || !statSync(p).isFile() || !p.endsWith(".md")) return;
    if (/Mathias Arnold/i.test(p)) return;
    seen.add(p);
    out.push(p);
  };

  for (const d of dirs) {
    if (d === "__root__" || d === "." || d === "ALL") {
      for (const name of readdirSync(vaultRoot)) {
        const p = join(vaultRoot, name);
        if (statSync(p).isFile() && name.endsWith(".md")) addFile(p);
      }
      if (d === "ALL") {
        for (const name of readdirSync(vaultRoot)) {
          const sub = join(vaultRoot, name);
          if (!statSync(sub).isDirectory()) continue;
          for (const f of readdirSync(sub)) {
            addFile(join(sub, f));
          }
        }
      }
      continue;
    }
    const base = resolve(vaultRoot, d);
    if (!existsSync(base)) {
      // Maybe a single root file name was passed
      const asFile = join(vaultRoot, d);
      if (existsSync(asFile) && asFile.endsWith(".md")) {
        addFile(asFile);
        continue;
      }
      console.warn("Missing dir:", base);
      continue;
    }
    if (statSync(base).isFile()) {
      addFile(base);
      continue;
    }
    for (const name of readdirSync(base)) {
      addFile(join(base, name));
    }
  }
  return out.sort();
}

async function listAllUsers(admin: SupabaseClient) {
  const users: { id: string; email?: string }[] = [];
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) throw error;
    users.push(...data.users.map((u) => ({ id: u.id, email: u.email })));
    if (data.users.length < 1000) break;
    page++;
  }
  return users;
}

async function main() {
  const dirsArg = process.argv.find((a) => a.startsWith("--dirs="));
  const dirs = dirsArg
    ? dirsArg
        .slice("--dirs=".length)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : ["ALL"];

  const files = collectMarkdowns(
    dirs.length === 1 && dirs[0] === "ALL" ? ["ALL"] : dirs
  );
  console.log("Dirs:", dirs.join(", "));
  console.log("Files:", files.length);

  // Therapist map by display alias / first name
  const { data: therapistProfiles, error: thErr } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias, role")
    .eq("role", "therapist");
  if (thErr) throw thErr;

  const therapistByKey = new Map<string, string>();
  for (const p of therapistProfiles ?? []) {
    const keys = [
      therapistKeyFromName(p.display_alias),
      therapistKeyFromName(p.first_name),
      therapistKeyFromName(`${p.first_name} ${p.last_name}`),
    ].filter(Boolean) as string[];
    for (const k of keys) therapistByKey.set(k, p.user_id);
  }

  const { data: clientProfiles, error: cErr } = await supabase
    .from("profiles")
    .select("user_id, first_name, last_name, client_id, display_alias")
    .eq("role", "client");
  if (cErr) throw cErr;

  const byKey = new Map<
    string,
    { user_id: string; client_id: string | null; label: string }
  >();
  for (const p of clientProfiles ?? []) {
    const key = normalizePersonKey(p.first_name ?? "", p.last_name ?? "");
    if (key) {
      byKey.set(key, {
        user_id: p.user_id,
        client_id: p.client_id,
        label: `${p.first_name} ${p.last_name}`,
      });
    }
    const aliasKey = normalizePersonKey(
      (p.display_alias ?? "").split(" ")[0] ?? "",
      (p.display_alias ?? "").split(" ").slice(1).join(" ")
    );
    if (aliasKey && !byKey.has(aliasKey)) {
      byKey.set(aliasKey, {
        user_id: p.user_id,
        client_id: p.client_id,
        label: p.display_alias ?? key,
      });
    }
  }

  const authUsers = await listAllUsers(supabase);
  const emailToId = new Map(
    authUsers
      .filter((u) => u.email)
      .map((u) => [u.email!.toLowerCase(), u.id] as const)
  );

  // Dedupe people across months: keep richest intake, prefer later month file order
  const peopleByKey = new Map<
    string,
    { person: ParsedLeadVaultPerson; from: string; rich: number }
  >();

  for (const mdPath of files) {
    const people = parseLeadVaultMonthMarkdown(readFileSync(mdPath, "utf8"));
    console.log(`=== ${mdPath.split(/[/\\]/).slice(-2).join("/")} → ${people.length}`);
    for (const person of people) {
      if (/^muster$/i.test(person.name.trim())) continue;
      const key = normalizePersonKey(person.firstName, person.lastName);
      if (!key) continue;
      const rich = richness(person.intake as Record<string, unknown>);
      const prev = peopleByKey.get(key);
      if (!prev || rich >= prev.rich) {
        peopleByKey.set(key, { person, from: mdPath, rich });
      }
    }
  }

  console.log("Unique people:", peopleByKey.size);

  let created = 0;
  let updated = 0;
  let leads = 0;
  let clients = 0;
  let skippedEmpty = 0;
  const failures: string[] = [];

  for (const { person, from, rich } of peopleByKey.values()) {
    if (rich < 8 && !person.intake.therapist_name?.trim()) {
      skippedEmpty++;
      continue;
    }

    const key = normalizePersonKey(person.firstName, person.lastName);
    let profile = byKey.get(key);

    const therapistRaw = person.intake.therapist_name?.trim() || "";
    const thKey = therapistKeyFromName(therapistRaw);
    const therapistUserId = thKey ? therapistByKey.get(thKey) ?? null : null;
    const isClient = Boolean(therapistRaw && therapistRaw !== "-");
    const pipelineStatus = isClient ? "client" : "lead";

    if (!profile) {
      const slug = slugify(person.name) || `lead.${Date.now()}`;
      const email = `${slug}@client.lightofhope.local`;
      let userId = emailToId.get(email.toLowerCase());
      try {
        if (!userId) {
          const { data, error } = await supabase.auth.admin.createUser({
            email,
            password: CLIENT_PASSWORD,
            email_confirm: true,
            user_metadata: {
              first_name: person.firstName,
              last_name: person.lastName,
            },
          });
          if (error) throw error;
          userId = data.user.id;
          emailToId.set(email.toLowerCase(), userId);
          created++;
        }
        const { error: pErr } = await supabase.from("profiles").upsert({
          user_id: userId,
          role: "client",
          first_name: person.firstName,
          last_name: person.lastName,
          display_alias: person.name,
        });
        if (pErr) throw pErr;
        profile = {
          user_id: userId,
          client_id: null,
          label: person.name,
        };
        byKey.set(key, profile);
      } catch (e) {
        failures.push(`${person.name}: ${e instanceof Error ? e.message : e}`);
        continue;
      }
    }

    const { data: existing } = await supabase
      .from("clients")
      .select("intake_data, therapist_user_id, pipeline_status")
      .eq("user_id", profile.user_id)
      .maybeSingle();

    const prev = (existing?.intake_data ?? {}) as Record<string, unknown>;
    const prevRich = richness(prev);
    // Prefer richer content; always refresh therapist/pipeline meta
    const intakeBase =
      prevRich > rich + 120 && String(prev.problems ?? "").length > 150
        ? prev
        : { ...prev, ...person.intake };

    const merged = {
      ...intakeBase,
      source: "milanote-lead-vault",
      milanote_name: person.name,
      imported_at: new Date().toISOString(),
      imported_from:
        from.replace(/\\/g, "/").split("/loh-team/").pop() ?? from,
      // preserve bark/notion infotext if already synced
      notion_infotext:
        (prev as { notion_infotext?: string }).notion_infotext ??
        (person.intake as { notion_infotext?: string }).notion_infotext,
    };

    const now = new Date().toISOString();
    const payload: Record<string, unknown> = {
      intake_data: merged,
      pipeline_status: pipelineStatus,
      updated_at: now,
    };
    if (isClient) {
      payload.therapist_user_id =
        therapistUserId ?? existing?.therapist_user_id ?? null;
      clients++;
    } else {
      payload.therapist_user_id = null;
      leads++;
    }

    try {
      if (existing) {
        const { error } = await supabase
          .from("clients")
          .update(payload)
          .eq("user_id", profile.user_id);
        if (error) throw error;
        updated++;
      } else {
        const { error } = await supabase.from("clients").insert({
          user_id: profile.user_id,
          is_paid: false,
          access_revoked: false,
          created_at: now,
          ...payload,
        });
        if (error) throw error;
        updated++;
      }

      // Real Milanote email → Auth (überschreibt *.@client.lightofhope.local)
      const realEmail = String(person.intake.email ?? "")
        .replace(/^[-*\s]+/, "")
        .replace(/\*+/g, "")
        .trim()
        .toLowerCase();
      if (
        realEmail.includes("@") &&
        !realEmail.endsWith("@client.lightofhope.local") &&
        !realEmail.endsWith("@contacts.loh.internal")
      ) {
        const { data: authUser } = await supabase.auth.admin.getUserById(
          profile.user_id
        );
        const current = (authUser.user?.email ?? "").toLowerCase();
        if (
          current.endsWith("@client.lightofhope.local") ||
          current.endsWith("@contacts.loh.internal")
        ) {
          await supabase.auth.admin.updateUserById(profile.user_id, {
            email: realEmail,
            email_confirm: true,
          });
        }
      }
    } catch (e) {
      failures.push(
        `client row ${person.name}: ${e instanceof Error ? e.message : e}`
      );
    }
  }

  console.log(
    JSON.stringify(
      {
        uniquePeople: peopleByKey.size,
        createdUsers: created,
        upsertedRows: updated,
        markedClient: clients,
        markedLead: leads,
        skippedEmpty,
        failures: failures.slice(0, 30),
        failureCount: failures.length,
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
