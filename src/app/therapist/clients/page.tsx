import Link from "next/link";
import { Suspense } from "react";
import { NewLeadLauncher } from "@/components/setter/NewLeadLauncher";
import { TherapistClientsBoard } from "@/components/therapist/TherapistClientsBoard";
import { checkTherapistAccess } from "@/lib/authRoles";
import { loadTherapistClientBoard } from "@/lib/therapistClients";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Therapeut", "Meine Klienten");

export const dynamic = "force-dynamic";

export default async function TherapistClientsPage() {
  const { user, supabase } = await checkTherapistAccess();
  const { active, archived } = await loadTherapistClientBoard(supabase, user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/therapist"
          className="text-sm text-[#63eca9] hover:underline"
        >
          ← Überblick
        </Link>
        <Suspense fallback={null}>
          <NewLeadLauncher
            area="therapist"
            defaultTherapistUserId={user.id}
          />
        </Suspense>
      </div>
      <TherapistClientsBoard active={active} archived={archived} />
    </div>
  );
}
