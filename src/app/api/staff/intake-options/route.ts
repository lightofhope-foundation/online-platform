import { NextResponse } from "next/server";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { fetchIntakeStaffNameOptions } from "@/lib/intakeStaffOptions";
import {
  getUserPortalRoles,
  userHasPortalRole,
  type PortalRole,
} from "@/lib/userRoles";

export const dynamic = "force-dynamic";

function isStaff(roles: PortalRole[]): boolean {
  return (
    userHasPortalRole(roles, "admin") ||
    userHasPortalRole(roles, "therapist") ||
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "erstgespraechler") ||
    userHasPortalRole(roles, "teamlead") ||
    userHasPortalRole(roles, "setter_closer")
  );
}

/** Lazy dropdown-Namen für Akte — bewusst nicht im SSR-Kritikalpfad. */
export async function GET() {
  const user = await getAuthUserFromCookie();
  if (!user) {
    return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
  }
  const roles = await getUserPortalRoles(user.id);
  if (!isStaff(roles)) {
    return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
  }

  const options = await fetchIntakeStaffNameOptions(getSupabaseAdminClient());
  return NextResponse.json(options, {
    headers: {
      "Cache-Control": "private, max-age=120",
    },
  });
}
