import { ComingSoonPage } from "@/components/client/ComingSoonPage";
import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Klient", "Feedback");


export default function FeedbackPage() {
  return (
    <ComingSoonPage
      title="Feedback"
      description="Hier können Sie uns künftig Rückmeldung zu Kursen und der Plattform geben."
    />
  );
}
