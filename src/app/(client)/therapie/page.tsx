import { ComingSoonPage } from "@/components/client/ComingSoonPage";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Klient", "Therapie");


export default function TherapiePage() {
  return (
    <ComingSoonPage
      title="1:1 Therapie"
      description="Direkte Terminbuchung und Therapie-Kontakt — demnächst verfügbar."
    />
  );
}
