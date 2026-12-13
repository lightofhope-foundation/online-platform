import { redirect } from "next/navigation";

/** Entfernt: Teamlead nutzt nur „Klienten“ (aktive vs. Archiv konsistent). */
export default function TeamleadMyClientsRedirect() {
  redirect("/teamlead/clients");
}
