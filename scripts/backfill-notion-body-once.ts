/**
 * One-shot: Notion page body → empty intake fields for RP leads.
 * Usage: npx tsx scripts/backfill-notion-body-once.ts
 */
import { config } from "dotenv";
import { resolve } from "path";
import { backfillNotionBodyForExistingRpLeads } from "@/lib/notion/pipelineSync";

config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env") });

async function main() {
  if (!process.env.NOTION_ACCESS_TOKEN?.trim()) {
    throw new Error("NOTION_ACCESS_TOKEN fehlt");
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL && !process.env.SUPABASE_URL) {
    throw new Error("Supabase URL fehlt");
  }
  const result = await backfillNotionBodyForExistingRpLeads({ limit: 80 });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
