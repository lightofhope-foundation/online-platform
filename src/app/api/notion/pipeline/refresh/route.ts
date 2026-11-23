import { NextResponse } from "next/server";
import { syncNotionPipeline } from "@/lib/notion/pipelineSync";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import {
  getUserPortalRoles,
  userHasPortalRole,
  userHasSalesAccess,
} from "@/lib/userRoles";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Staff-triggered background refresh (Setter/EG/Closer/Admin/Teamlead).
 * Fire-and-forget from the shell — does not block UI rendering.
 */
export async function POST() {
  const user = await getAuthUserFromCookie();
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const roles = await getUserPortalRoles(user.id);
  const allowed =
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasSalesAccess(roles);

  if (!allowed) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  const result = await syncNotionPipeline({
    source: "staff_refresh",
    provisionClients: true,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
