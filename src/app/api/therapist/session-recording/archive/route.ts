import { NextResponse } from "next/server";
import { checkTherapistAccess } from "@/lib/authRoles";
import {
  assertTherapistOwnsClient,
  resolveClientProfileByClientId,
} from "@/lib/clientVideoUnlock";
import {
  isBunnyStorageConfigured,
  moveBunnyStorageFile,
} from "@/lib/bunnyStorage";
import {
  buildSessionRecordingArchivePath,
  isStorageRecordingRef,
  storagePathFromRecordingRef,
} from "@/lib/sessionRecordingStorage";
import {
  revalidateTherapySessionPaths,
  setTherapySessionRecording,
} from "@/lib/therapySessionMutations";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Aufnahme aus der Sitzung entfernen und Storage-Datei nach …/archiv/ schieben.
 */
export async function POST(req: Request) {
  try {
    const { user, supabase, roles } = await checkTherapistAccess();
    const body = (await req.json()) as {
      clientId?: string;
      sessionId?: string;
    };
    const clientId = body.clientId?.trim();
    const sessionId = body.sessionId?.trim();
    if (!clientId || !sessionId) {
      return NextResponse.json(
        { error: "clientId und sessionId sind erforderlich." },
        { status: 400 }
      );
    }

    const resolved = await resolveClientProfileByClientId(supabase, clientId);
    await assertTherapistOwnsClient(supabase, user.id, resolved.userId, roles);

    const { data: session, error } = await supabase
      .from("therapy_sessions")
      .select("id, recording_bunny_video_id, client_user_id")
      .eq("id", sessionId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!session || session.client_user_id !== resolved.userId) {
      return NextResponse.json(
        { error: "Sitzung nicht gefunden." },
        { status: 404 }
      );
    }

    const ref = session.recording_bunny_video_id?.trim() ?? "";
    let archivedTo: string | null = null;

    if (ref && isStorageRecordingRef(ref) && isBunnyStorageConfigured()) {
      const fromPath = storagePathFromRecordingRef(ref);
      if (fromPath) {
        const toPath = buildSessionRecordingArchivePath(fromPath);
        archivedTo = await moveBunnyStorageFile(fromPath, toPath);
      }
    }

    await setTherapySessionRecording(supabase, sessionId, null, null);
    revalidateTherapySessionPaths(resolved.clientId);

    return NextResponse.json({
      ok: true,
      archivedTo,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Archivieren fehlgeschlagen";
    const status = message.includes("autorisiert") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}