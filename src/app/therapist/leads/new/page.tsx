import { redirect } from "next/navigation";

/** Alter Direktlink → Leads-Liste (Anlage ist das Plus-Popup). */
export default function TherapistNewLeadRedirect() {
  redirect("/therapist/leads");
}
