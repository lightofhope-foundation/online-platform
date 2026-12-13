import { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { opTitle } from "@/lib/opPageTitle";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getUserPortalRoles, userHasPortalRole } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = opTitle("Teamleitung", "Überblick");

export default async function TeamleadLayout({ children }: { children: ReactNode }) {
  const user = await getAuthUserFromCookie();
  if (!user) redirect("/login");

  const roles = await getUserPortalRoles(user.id);
  if (
    !userHasPortalRole(roles, "teamlead") &&
    !userHasPortalRole(roles, "admin")
  ) {
    redirect("/");
  }

  return <AppShell contentWidth="wide">{children}</AppShell>;
}
