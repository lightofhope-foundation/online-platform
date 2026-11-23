/**
 * Read Notion archive DBs (2025 + search-discovered) and enrich LOH clients
 * by email / normalized name. Read-only Notion → write Supabase intake.
 *
 *   npx tsx scripts/enrich-from-notion-archives.ts
 *   npx tsx scripts/enrich-from-notion-archives.ts --apply
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { resolve } from "path";

config({ path: resolve(process.cwd(), ".env.local") });

const APPLY = process.argv.includes("--apply");
const NOTION_VERSION = "2022-06-28";

/** Archive + pipeline DBs (discovery 2026-11-23) — read-only enrich */
const ARCHIVE_DB_IDS = [
  "86d8dde6-efe8-83e8-aa37-014d49a21b5d", // 2025
  "d2462bc5-0092-4679-a281-59705a84e6c7", // 2025 (alt)
  "31d8dde6-efe8-8007-87b3-f54dd9243a4e", // 2026
  "9308dde6-efe8-83bf-931c-81c1e89924e8", // 2026
  "5e48dde6-efe8-8231-9f43-016f510d57f1", // Q / 2026
  "f638dde6-efe8-8274-b09a-017adfc3d509", // Q / 2026
  "0618dde6-efe8-83f3-98af-012c3ca156b6", // Q / 2026
  "1548dde6-efe8-8251-a08e-818a180fe4ed", // Q / 2026
  "ad18dde6-efe8-83d2-bec8-8163ed27cc32", // Q / 2026
  "3348dde6-efe8-82af-a5ca-818522248d17", // Q / 2026
  "31d8dde6-efe8-800e-8c4c-e0c2be6913b4", // Q / 2026
  "5d695061-a44b-4245-9095-7f80ddabb943", // aktuelle Pipeline
];

function token(): string {
  const t =
    process.env.NOTION_PERSONAL_ACCESS_TOKEN ||
    process.env.NOTION_ACCESS_TOKEN;
  if (!t) throw new Error("No Notion token");
  return t;
}

function normalizeName(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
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

function plain(chunks: { plain_text?: string }[] | undefined): string {
  return (chunks ?? []).map((c) => c.plain_text ?? "").join("").trim();
}

function people(prop: { people?: { name?: string }[] } | undefined): string {
  return (prop?.people ?? [])
    .map((p) => (p.name ?? "").trim())
    .filter(Boolean)
    .join(", ");
}

type NotionContact = {
  pageId: string;
  name: string;
  email: string | null;
  phone: string | null;
  therapist: string | null;
  setter: string | null;
  eg: string | null;
  rp: boolean;
  therapieart: string | null;
  infotext: string | null;
  credits: number | null;
  terminatedAt: string | null;
  statusEg: string | null;
  gesamtbetrag: string | number | null;
  milanote: boolean | null;
};

async function queryDb(dbId: string): Promise<NotionContact[]> {
  const t = token();
  const out: NotionContact[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 50; i++) {
    const res = await fetch(`https://api.notion.com/v1/databases/${dbId}/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${t}`,
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ start_cursor: cursor, page_size: 100 }),
    });
    const json = await res.json();
    if (!res.ok) {
      console.error("DB query failed", dbId, json.message);
      break;
    }
    for (const page of json.results ?? []) {
      const props = page.properties ?? {};
      let name = "";
      for (const v of Object.values(props) as { type?: string; title?: { plain_text?: string }[] }[]) {
        if (v?.type === "title") name = plain(v.title);
      }
      if (!name) continue;
      const emailProp = props.Email;
      const phoneProp = props.Telefon ?? props.Phone;
      out.push({
        pageId: page.id,
        name: name.trim(),
        email: emailProp?.email?.trim()?.toLowerCase() || null,
        phone: phoneProp?.phone_number?.trim() || null,
        therapist: props.Therapeut?.select?.name ?? null,
        setter: people(props.Setter) || null,
        eg: people(props.EG) || null,
        rp: Boolean(props.RP?.checkbox),
        therapieart:
          props.Therapieart?.select?.name ||
          plain(props.Therapieart?.rich_text) ||
          null,
        infotext: plain(props.Infotext?.rich_text) || null,
        credits:
          typeof props.Credits?.number === "number" ? props.Credits.number : null,
        terminatedAt: props.Terminiert?.date?.start ?? null,
        statusEg:
          props["Status EG"]?.status?.name ||
          props["Status EG"]?.select?.name ||
          null,
        gesamtbetrag:
          props.Gesamtbetrag?.number ??
          props.Gesamtbetrag?.select?.name ??
          null,
        milanote:
          typeof props.Milanote?.checkbox === "boolean"
            ? props.Milanote.checkbox
            : null,
      });
    }
    if (!json.has_more) break;
    cursor = json.next_cursor;
  }
  return out;
}

async function discoverMoreArchiveIds(): Promise<string[]> {
  const t = token();
  const res = await fetch("https://api.notion.com/v1/search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${t}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query: "2025",
      filter: { property: "object", value: "database" },
      page_size: 20,
    }),
  });
  const json = await res.json();
  const ids: string[] = [];
  for (const r of json.results ?? []) {
    if (r.object === "database" && r.id) ids.push(r.id);
  }
  return ids;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase env");
  const sb = createClient(url, key, { auth: { persistSession: false } });

  const extra = await discoverMoreArchiveIds();
  const dbIds = [...new Set([...ARCHIVE_DB_IDS, ...extra])];
  console.log("Notion DBs:", dbIds.length);

  const contacts: NotionContact[] = [];
  for (const id of dbIds) {
    const rows = await queryDb(id);
    console.log(`  ${id} → ${rows.length}`);
    contacts.push(...rows);
  }

  const byEmail = new Map<string, NotionContact>();
  const byName = new Map<string, NotionContact>();
  for (const c of contacts) {
    if (c.email) byEmail.set(c.email, c);
    const nk = normalizeName(c.name);
    if (nk && !byName.has(nk)) byName.set(nk, c);
  }

  const { data: profiles } = await sb
    .from("profiles")
    .select("user_id, first_name, last_name, display_alias, client_id")
    .eq("role", "client");
  const { data: clients } = await sb
    .from("clients")
    .select("user_id, intake_data, therapist_user_id")
    .is("deleted_at", null);
  const clientBy = new Map((clients ?? []).map((c) => [c.user_id, c]));

  let matched = 0;
  let updated = 0;
  const needMilanote: string[] = [];

  for (const p of profiles ?? []) {
    const c = clientBy.get(p.user_id);
    if (!c) continue;
    const intake =
      c.intake_data && typeof c.intake_data === "object" && !Array.isArray(c.intake_data)
        ? ({ ...(c.intake_data as object) } as Record<string, unknown>)
        : {};
    const label = (
      p.display_alias ||
      `${p.first_name ?? ""} ${p.last_name ?? ""}`
    ).trim();
    if (/^duplikat/i.test(label)) continue;

    const intakeEmail = extractEmail(intake.email);
    const nk = normalizeName(label);
    const hit =
      (intakeEmail && byEmail.get(intakeEmail)) ||
      (nk ? byName.get(nk) : undefined);
    if (!hit) continue;
    matched++;

    const before = JSON.stringify(intake);
    if (hit.email && !extractEmail(intake.email)) intake.email = hit.email;
    if (hit.phone && !intake.phone) intake.phone = hit.phone;
    if (hit.setter && !intake.setter_name) intake.setter_name = hit.setter;
    if (hit.eg && !intake.closer_name) intake.closer_name = hit.eg;
    if (hit.therapist && !intake.therapist_name) {
      intake.therapist_name = hit.therapist;
    }
    if (hit.therapieart && !intake.therapieart) {
      intake.therapieart = hit.therapieart;
    }
    if (hit.infotext && !intake.notion_infotext && !intake.problems) {
      intake.notion_infotext = hit.infotext;
      intake.problems = hit.infotext;
    }
    if (hit.credits != null && !intake.credits) {
      intake.credits = String(hit.credits);
    }
    if (hit.gesamtbetrag != null && !intake.gesamtbetrag) {
      intake.gesamtbetrag = String(hit.gesamtbetrag);
    }
    if (hit.terminatedAt && !intake.session_start) {
      intake.session_start = hit.terminatedAt;
    }
    intake.notion_page_id = hit.pageId;
    intake.notion_enriched_at = new Date().toISOString();

    const thin =
      String(intake.problems ?? "").length < 40 &&
      String(intake.side_note ?? "").length < 40;
    if (thin) {
      needMilanote.push(
        `${p.client_id} | ${label} | Notion=${hit.email ?? "—"} | Therapeut=${hit.therapist ?? "—"}`
      );
    }

    if (JSON.stringify(intake) === before) continue;
    updated++;
    if (APPLY) {
      await sb
        .from("clients")
        .update({
          intake_data: intake,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", p.user_id);

      // Fix .local auth email when we have a real one
      if (hit.email) {
        try {
          const { data: auth } = await sb.auth.admin.getUserById(p.user_id);
          const cur = (auth.user?.email ?? "").toLowerCase();
          if (
            cur.endsWith("@client.lightofhope.local") ||
            cur.endsWith("@contacts.loh.internal")
          ) {
            await sb.auth.admin.updateUserById(p.user_id, {
              email: hit.email,
              email_confirm: true,
            });
          }
        } catch {
          /* conflict ok */
        }
      }
    }
  }

  console.log(APPLY ? "APPLY" : "DRY-RUN");
  console.log({ contacts: contacts.length, matched, updated, needMilanote: needMilanote.length });
  console.log("Need Milanote (thin after Notion):");
  for (const line of needMilanote.slice(0, 40)) console.log(" -", line);
  if (needMilanote.length > 40) console.log(` … +${needMilanote.length - 40} more`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
