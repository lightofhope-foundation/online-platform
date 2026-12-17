/**
 * Force-refresh Notion body sections into one LOH client (overwrites problems/side_note/…).
 *
 *   npx tsx scripts/refresh-notion-body-page.ts 02jatr413
 */
import { config } from "dotenv";
import { resolve } from "path";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { fetchNotionPageBodySections } from "@/lib/notion/notionPageBody";
import type { Json } from "@/lib/database.types";

config({ path: resolve(process.cwd(), ".env.local") });

async function main() {
  const clientId = (process.argv[2] ?? "").trim().toLowerCase();
  if (!clientId) throw new Error("Usage: npx tsx scripts/refresh-notion-body-page.ts <clientId>");

  const admin = getSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("user_id, client_id")
    .eq("client_id", clientId)
    .maybeSingle();
  if (!profile?.user_id) throw new Error(`Kein Profil für ${clientId}`);

  const { data: client } = await admin
    .from("clients")
    .select("intake_data")
    .eq("user_id", profile.user_id)
    .maybeSingle();
  if (!client) throw new Error("Kein clients-Row");

  const prev =
    client.intake_data &&
    typeof client.intake_data === "object" &&
    !Array.isArray(client.intake_data)
      ? (client.intake_data as Record<string, unknown>)
      : {};
  const pageId =
    typeof prev.notion_page_id === "string" ? prev.notion_page_id : null;
  if (!pageId) throw new Error("Kein notion_page_id in intake_data");

  const extras = await fetchNotionPageBodySections(pageId);
  const patch: Record<string, unknown> = { ...prev };
  if (extras.problems) patch.problems = extras.problems;
  if (extras.sideNote) patch.side_note = extras.sideNote;
  if (extras.goals) patch.goals = extras.goals;
  if (extras.expectations) patch.expectations = extras.expectations;
  if (extras.valueSet) patch.value_set = extras.valueSet;
  if (extras.consequences) patch.consequences = extras.consequences;
  if (extras.therapistNotes) patch.free_notes = extras.therapistNotes;
  if (extras.addressHint && !String(prev.address ?? "").trim()) {
    patch.address = extras.addressHint;
  }

  const { error } = await admin
    .from("clients")
    .update({
      intake_data: patch as Json,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", profile.user_id);
  if (error) throw error;

  console.log(
    JSON.stringify(
      {
        clientId,
        pageId,
        problemsLen: String(patch.problems ?? "").length,
        sideNoteLen: String(patch.side_note ?? "").length,
        problemsPreview: String(patch.problems ?? "").slice(0, 200),
        sideNotePreview: String(patch.side_note ?? "").slice(0, 200),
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
