import { NextResponse } from "next/server";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import {
  getBunnyStorageDirectUploadTarget,
  isBunnyStorageConfigured,
} from "@/lib/bunnyStorage";
import { buildAkteAttachmentStoragePath } from "@/lib/akteStorage";
import {
  getUserPortalRoles,
  userHasClientStaffOverride,
  userHasPortalRole,
  userHasSalesAccess,
  type PortalRole,
} from "@/lib/userRoles";
import {
  assertTherapistOwnsClient,
  resolveClientProfileByClientId,
} from "@/lib/clientVideoUnlock";

export const runtime = "nodejs";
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

/**
 * Prepare direct Bunny PUT for Akte attachments.
 * Body: { clientId, clientName?, fileName, contentType? }
 */
export async function POST(req: Request) {
  try {
    const user = await getAuthUserFromCookie();
    if (!user) {
      return NextResponse.json({ error: "Nicht autorisiert" }, { status: 401 });
    }
    const roles = await getUserPortalRoles(user.id);
    if (!isStaff(roles)) {
      return NextResponse.json({ error: "Kein Zugriff" }, { status: 403 });
    }

    const body = (await req.json()) as {
      clientId?: string;
      clientName?: string;
      fileName?: string;
      contentType?: string;
    };

    const clientId = body.clientId?.trim();
    const fileName = body.fileName?.trim();
    if (!clientId || !fileName) {
      return NextResponse.json(
        { error: "clientId und fileName sind erforderlich." },
        { status: 400 }
      );
    }

    if (!isBunnyStorageConfigured()) {
      return NextResponse.json(
        {
          error:
            "Bunny Storage fehlt (BUNNY_STORAGE_ZONE_NAME / BUNNY_STORAGE_ACCESS_KEY).",
          configured: false,
        },
        { status: 500 }
      );
    }

    const supabase = getSupabaseAdminClient();
    const resolved = await resolveClientProfileByClientId(supabase, clientId);

    // Admin/Teamlead/Setter·EG: alle Akten; Therapeut: nur zugewiesene
    if (!userHasClientStaffOverride(roles) && !userHasSalesAccess(roles)) {
      await assertTherapistOwnsClient(supabase, user.id, resolved.userId, roles);
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("first_name, last_name, display_alias, client_id")
      .eq("user_id", resolved.userId)
      .maybeSingle();

    const nameFromProfile = [profile?.first_name, profile?.last_name]
      .filter(Boolean)
      .join(" ")
      .trim();
    const clientName =
      body.clientName?.trim() ||
      profile?.display_alias?.trim() ||
      nameFromProfile ||
      clientId;

    const { folderSlug, storagePath } = buildAkteAttachmentStoragePath({
      clientName,
      clientId: profile?.client_id ?? clientId,
      fileName,
    });

    const target = getBunnyStorageDirectUploadTarget(storagePath);

    return NextResponse.json({
      putUrl: target.putUrl,
      accessKey: target.accessKey,
      publicUrl: target.publicUrl,
      storagePath: target.storagePath,
      folderSlug,
      contentType: body.contentType?.trim() || "application/octet-stream",
    });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof Error ? e.message : "Upload-Vorbereitung fehlgeschlagen",
      },
      { status: 500 }
    );
  }
}
