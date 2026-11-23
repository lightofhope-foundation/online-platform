import { NextResponse } from "next/server";
import { syncNotionPipeline } from "@/lib/notion/pipelineSync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization") ?? "";
  return (
    auth === `Bearer ${secret}` ||
    request.headers.get("x-cron-secret") === secret
  );
}

/**
 * Polls Notion Arbeits-Pipeline → Supabase mirror (+ Auto-Klient wenn Therapeut gesetzt).
 * Secured via CRON_SECRET (Vercel Cron Authorization: Bearer …).
 */
async function handle(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const result = await syncNotionPipeline({
    source: "cron",
    provisionClients: true,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
