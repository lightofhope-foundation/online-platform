import { NextResponse } from "next/server";
import { loadAkteHistory } from "@/lib/akteHistory";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { getUserPortalRoles, userHasPortalRole } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getAuthUserFromCookie();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const roles = await getUserPortalRoles(user.id);
  const staff =
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "therapist") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "setter_closer");
  if (!staff) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const userId = new URL(request.url).searchParams.get("userId")?.trim();
  if (!userId) {
    return NextResponse.json({ error: "userId required" }, { status: 400 });
  }

  const entries = await loadAkteHistory(getSupabaseAdminClient(), userId);
  return NextResponse.json({ entries });
}
