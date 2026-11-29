/**
 * Softlaunch Staff: E-Mail anlegen/überschreiben, individuelles Temp-Passwort,
 * Rollen setzen. Bestehende Demo-Accounts per legacyEmail umhängen.
 *
 * Passwort = erste 2 Buchstaben Vorname + erste 2 Buchstaben Nachname + "loh"
 * Run: cd web && npx tsx scripts/upsert-softlaunch-staff-logins.ts
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";

const ROOT = resolve(__dirname, "..");
const ENV_PATH = resolve(ROOT, ".env.local");
const OUT_MD = resolve(ROOT, "../loh-team/softlaunch-staff-zugangsdaten-2026-11-29.md");

type PortalRole =
  | "therapist"
  | "setter"
  | "erstgespraechler"
  | "teamlead";

type StaffRow = {
  email: string;
  legacyEmail?: string;
  firstName: string;
  lastName: string;
  primary: PortalRole;
  extras: PortalRole[];
  note: string;
};

const STAFF: StaffRow[] = [
  {
    email: "michelle.kriegenhofer@thelightofhope.de",
    firstName: "Michelle",
    lastName: "Kriegenhöfer",
    primary: "erstgespraechler",
    extras: ["therapist"],
    note: "Erstgespräche & zukünftige Therapeutin",
  },
  {
    email: "sandra.dropp@thelightofhope.de",
    legacyEmail: "sandra@demo.lightofhope.local",
    firstName: "Sandra",
    lastName: "Dropp",
    primary: "therapist",
    extras: [],
    note: "Therapeutin",
  },
  {
    email: "mert.yenice@thelightofhope.de",
    legacyEmail: "mert@therapist.lightofhope.local",
    firstName: "Mert",
    lastName: "Yenice",
    primary: "therapist",
    extras: [],
    note: "Therapeut",
  },
  {
    email: "oemer.soeyler@thelightofhope.de",
    legacyEmail: "omer@therapist.lightofhope.local",
    firstName: "Ömer",
    lastName: "Söyler",
    primary: "therapist",
    extras: [],
    note: "Therapeut",
  },
  {
    email: "kevinbocian@gmail.com",
    legacyEmail: "kevin@therapist.lightofhope.local",
    firstName: "Kevin",
    lastName: "Bocian",
    primary: "therapist",
    extras: [],
    note: "Therapeut",
  },
  {
    email: "sumayo.aidarus@thelightofhope.de",
    firstName: "Sumayo",
    lastName: "Aidarus",
    primary: "therapist",
    extras: [],
    note: "zukünftige Therapeutin",
  },
  {
    email: "info@sonnen-coaching.de",
    legacyEmail: "marla@therapist.lightofhope.local",
    firstName: "Marla",
    lastName: "Bernau",
    primary: "therapist",
    extras: [],
    note: "Therapeutin",
  },
  {
    email: "soliyana98@hotmail.com",
    legacyEmail: "soliyana@therapist.lightofhope.local",
    firstName: "Soliyana",
    lastName: "Zewde",
    primary: "therapist",
    extras: [],
    note: "Therapeutin",
  },
  {
    email: "borissshentsis@gmail.com",
    legacyEmail: "boris@demo.lightofhope.local",
    firstName: "Boris",
    lastName: "Shentsis",
    primary: "therapist",
    extras: ["erstgespraechler", "teamlead"],
    note: "Therapeut & Erstgespräche & Teamleader",
  },
  {
    email: "tommy.gitas@thelightofhope.de",
    legacyEmail: "tommy@demo.lightofhope.local",
    firstName: "Tommy",
    lastName: "Gitas",
    primary: "teamlead",
    extras: ["setter", "erstgespraechler"],
    note: "Setter & Erstgesprächler & Teamleader",
  },
  {
    email: "klaudijamikulovic@gmail.com",
    legacyEmail: "klaudija@therapist.lightofhope.local",
    firstName: "Klaudija",
    lastName: "Mikulovic",
    primary: "therapist",
    extras: ["erstgespraechler"],
    note: "Erstgespräche & Therapeutin",
  },
  {
    email: "nathalie.siedka@thelightofhope.de",
    legacyEmail: "nathalie.siedka@gmail.com",
    firstName: "Nathalie",
    lastName: "Siedka",
    primary: "therapist",
    extras: ["erstgespraechler", "teamlead"],
    note: "Therapeutin & Erstgespräche & Teamleader",
  },
  {
    email: "bahija.lakhili@thelightofhope.de",
    firstName: "Bahija",
    lastName: "Lakhili",
    primary: "therapist",
    extras: [],
    note: "zukünftige Therapeutin",
  },
  {
    email: "devrand4747@gmail.com",
    firstName: "Devran",
    lastName: "Dogan",
    primary: "therapist",
    extras: [],
    note: "zukünftiger Therapeut",
  },
  {
    email: "julie.petermann@thelightofhope.de",
    legacyEmail: "julie@therapist.lightofhope.local",
    firstName: "Julie",
    lastName: "Petermann",
    primary: "therapist",
    extras: [],
    note: "Therapeutin",
  },
];

/** Erste 2 Zeichen Vorname + erste 2 Zeichen Nachname + "loh" (wie geschrieben). */
function makePassword(firstName: string, lastName: string): string {
  const a = Array.from(firstName.trim())
    .slice(0, 2)
    .join("");
  const b = Array.from(lastName.trim())
    .slice(0, 2)
    .join("");
  return `${a}${b}loh`;
}

function loadEnv(): Record<string, string> {
  const text = readFileSync(ENV_PATH, "utf8");
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

async function findUserByEmail(
  admin: ReturnType<typeof createClient>,
  email: string
) {
  const needle = email.toLowerCase();
  for (let page = 1; page <= 30; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) throw error;
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === needle);
    if (hit) return hit;
    if (data.users.length < 200) break;
  }
  return null;
}

async function main() {
  const env = loadEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing Supabase env");

  const admin = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const rows: Array<{
    name: string;
    email: string;
    password: string;
    roles: string;
    note: string;
    action: string;
  }> = [];

  for (const s of STAFF) {
    const targetEmail = s.email.toLowerCase();
    const password = makePassword(s.firstName, s.lastName);
    console.log(`\n==> ${targetEmail}  pw=${password}`);

    let user =
      (await findUserByEmail(admin, targetEmail)) ||
      (s.legacyEmail ? await findUserByEmail(admin, s.legacyEmail) : null);

    let action: string;
    if (user) {
      const prev = (user.email ?? "").toLowerCase();
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        email: targetEmail,
        password,
        email_confirm: true,
        ban_duration: "none",
        user_metadata: {
          first_name: s.firstName,
          last_name: s.lastName,
        },
      });
      if (error) throw new Error(`update ${targetEmail}: ${error.message}`);
      action =
        prev !== targetEmail
          ? `überschrieben (${prev} → ${targetEmail})`
          : "Passwort/Rollen überschrieben";
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email: targetEmail,
        password,
        email_confirm: true,
        user_metadata: {
          first_name: s.firstName,
          last_name: s.lastName,
        },
      });
      if (error) throw new Error(`create ${targetEmail}: ${error.message}`);
      user = data.user;
      action = "neu angelegt";
    }

    const { error: profErr } = await admin.from("profiles").upsert({
      user_id: user!.id,
      role: s.primary,
      first_name: s.firstName,
      last_name: s.lastName,
      display_alias: `${s.firstName} ${s.lastName}`,
    });
    if (profErr) throw new Error(`profile ${targetEmail}: ${profErr.message}`);

    await admin.from("profile_extra_roles").delete().eq("user_id", user!.id);
    for (const extra of s.extras) {
      const { error } = await admin.from("profile_extra_roles").upsert({
        user_id: user!.id,
        role: extra,
      });
      if (error) {
        throw new Error(`extra ${targetEmail} ${extra}: ${error.message}`);
      }
    }

    const roles = [s.primary, ...s.extras].join(" + ");
    rows.push({
      name: `${s.firstName} ${s.lastName}`,
      email: targetEmail,
      password,
      roles,
      note: s.note,
      action,
    });
    console.log("OK", action);
  }

  const md = [
    "# Softlaunch – Staff-Zugangsdaten",
    "",
    "**Login:** https://online-platform-olive.vercel.app/login",
    "",
    "Passwort-Regel: erste 2 Buchstaben Vorname + erste 2 Buchstaben Nachname + `loh`",
    "",
    "| Name | E-Mail | Passwort | Funktion |",
    "|------|--------|----------|----------|",
    ...rows.map(
      (r) => `| ${r.name} | ${r.email} | \`${r.password}\` | ${r.note} |`
    ),
    "",
    "## Details (Rollen / Aktion)",
    "",
    "| Name | Rollen | Aktion |",
    "|------|--------|--------|",
    ...rows.map((r) => `| ${r.name} | ${r.roles} | ${r.action} |`),
    "",
    `Stand: ${new Date().toISOString().slice(0, 10)}`,
    "",
  ].join("\n");

  writeFileSync(OUT_MD, md, "utf8");
  console.log("\nWrote", OUT_MD);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
