import { NextResponse } from "next/server";
import { checkInternalStaffAccess } from "@/lib/authRoles";
import { buildTeamProfilePhotoStoragePath } from "@/lib/teamProfileStorage";
import {
  getBunnyStorageDirectUploadTarget,
  isBunnyStorageConfigured,
} from "@/lib/bunnyStorage";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { user, supabase, profile } = await checkInternalStaffAccess();
    const body = (await req.json()) as {
      fileName?: string;
      firstName?: string;
      lastName?: string;
    };
    const fileName = "profil.jpg";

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

    const storagePath = buildTeamProfilePhotoStoragePath({
      firstName: body.firstName?.trim() || profile?.first_name,
      lastName: body.lastName?.trim() || profile?.last_name,
      userId: user.id,
      fileName,
    });

    const target = getBunnyStorageDirectUploadTarget(storagePath);

    return NextResponse.json({
      ok: true,
      putUrl: target.putUrl,
      accessKey: target.accessKey,
      publicUrl: target.publicUrl,
      storagePath: target.storagePath,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unbekannter Fehler";
  const status = message.includes("autorisiert") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}