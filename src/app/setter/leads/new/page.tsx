import { redirect } from "next/navigation";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import {
  getUserPortalRoles,
  userHasPortalRole,
} from "@/lib/userRoles";

/** Alter Direktlink → Leads-Liste (Anlage ist das Plus-Popup). */
export default async function SetterNewLeadRedirect() {
  const user = await getAuthUserFromCookie();
  if (!user) redirect("/login");
  const roles = await getUserPortalRoles(user.id);
  if (userHasPortalRole(roles, "admin")) redirect("/admin/leads");
  if (userHasPortalRole(roles, "teamlead")) redirect("/teamlead/leads");
  if (
    userHasPortalRole(roles, "therapist") &&
    !userHasPortalRole(roles, "erstgespraechler")
  ) {
    redirect("/therapist/leads");
  }
  if (userHasPortalRole(roles, "erstgespraechler")) {
    redirect("/setter/eg/meine-leads");
  }
  redirect("/setter/leads");
}
