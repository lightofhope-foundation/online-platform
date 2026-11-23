import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { checkSetterAccess } from "@/lib/checkSetterAccess";
import { PipelineContactDetailView } from "@/components/setter/PipelineContactDetailView";
import { fetchMirroredPipelineLeadById } from "@/lib/notion/pipelineMirror";
import { fetchTherapistOptions } from "@/lib/adminTherapistData";
import { getSupabaseAdminClient } from "@/lib/supabaseAdmin";
import { SOFT_RELEASE } from "@/lib/softRelease";

export const dynamic = "force-dynamic";

export default async function PipelineContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!SOFT_RELEASE.notionLeadboard) {
    redirect("/setter/leads");
  }

  await checkSetterAccess();
  const { id: raw } = await params;
  const id = decodeURIComponent(raw ?? "").trim();
  if (!id) notFound();

  const [{ lead, error }, therapists] = await Promise.all([
    fetchMirroredPipelineLeadById(id),
    fetchTherapistOptions(getSupabaseAdminClient()),
  ]);

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/setter/leadboard" className="text-sm text-[#63eca9]">
          ← Pipeline
        </Link>
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-5 py-4 text-sm text-amber-100">
          {error}
        </div>
      </div>
    );
  }
  if (!lead) notFound();

  return (
    <PipelineContactDetailView
      lead={lead}
      fetchedAt={lead.syncedAt ?? new Date().toISOString()}
      therapists={therapists}
      mode="page"
    />
  );
}
