import { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { opTitle } from "@/lib/opPageTitle";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { getUserPortalRoles, userHasPortalRole } from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = opTitle("Therapeut", "Überblick");

export default async function TherapistLayout({ children }: { children: ReactNode }) {
  const user = await getAuthUserFromCookie();
  if (!user) {
    redirect("/login");
  }

  try {
    const roles = await getUserPortalRoles(user.id);
    const ok =
      userHasPortalRole(roles, "therapist") ||
      userHasPortalRole(roles, "admin") ||
      userHasPortalRole(roles, "teamlead");
    if (!ok) {
      redirect("/");
    }
  } catch (e) {
    console.error("TherapistLayout profile check failed:", e);
    redirect("/");
  }

  return <AppShell contentWidth="wide">{children}</AppShell>;
}
