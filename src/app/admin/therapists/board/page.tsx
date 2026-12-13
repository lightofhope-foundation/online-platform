import Link from "next/link";
import { TherapistBoardCards } from "@/components/admin/TherapistBoardCards";
import { TherapistViewTabs } from "@/components/admin/TherapistViewTabs";
import { checkAdminAccess } from "@/lib/checkAdminAccess";
import { fetchTherapistsWithClients } from "@/lib/adminTherapistData";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Admin", "Therapeuten-Board");


export const dynamic = "force-dynamic";

export default async function AdminTherapistsBoardPage() {
  const { supabase } = await checkAdminAccess();
  const { therapists, unassigned } = await fetchTherapistsWithClients(supabase);

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin" className="text-sm text-[#63eca9] hover:underline">
          ← Zurück zum Überblick
        </Link>
        <h1 className="mt-2 text-xl font-semibold">Therapeuten — Übersicht</h1>
        <p className="text-sm text-white/60">
          Karten pro Therapeut mit Klient:innen und offene Zuweisungen
        </p>
      </div>

      <TherapistViewTabs active="board" />

      <TherapistBoardCards therapists={therapists} unassigned={unassigned} />
    </div>
  );
}
