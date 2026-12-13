import { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { PipelineBackgroundSync } from "@/components/setter/PipelineBackgroundSync";
import { opTitle } from "@/lib/opPageTitle";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";
import { SOFT_RELEASE } from "@/lib/softRelease";
import {
  getUserPortalRoles,
  userHasPortalRole,
  userHasSalesAccess,
} from "@/lib/userRoles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = opTitle("Setter", "Überblick");

export default async function SetterLayout({ children }: { children: ReactNode }) {
  const user = await getAuthUserFromCookie();
  if (!user) redirect("/login");

  const roles = await getUserPortalRoles(user.id);
  const isAdminOrTl =
    userHasPortalRole(roles, "admin") || userHasPortalRole(roles, "teamlead");
  const isEg = userHasPortalRole(roles, "erstgespraechler");
  const hasSetter =
    userHasPortalRole(roles, "setter") ||
    userHasPortalRole(roles, "setter_closer");

  // Softlaunch: ohne Setter-Portal nur EG / Admin / Teamlead in /setter/*
  if (!SOFT_RELEASE.setterPortal) {
    if (!isEg && !isAdminOrTl) {
      redirect(userHasPortalRole(roles, "therapist") ? "/therapist" : "/");
    }
  } else {
    const allowed = isAdminOrTl || userHasSalesAccess(roles) || isEg;
    if (!allowed) redirect("/");
  }

  // Softlaunch: Pipeline-UI ist aus, RP→Lead-Sync muss trotzdem laufen
  // (EG/Admin/TL öffnen /setter/leads). Leadboard-Flag steuert nur die UI.
  const bgSync =
    isEg ||
    isAdminOrTl ||
    (SOFT_RELEASE.notionLeadboard &&
      (hasSetter || userHasSalesAccess(roles)));

  return (
    <AppShell contentWidth="wide">
      <PipelineBackgroundSync enabled={Boolean(bgSync)} />
      {children}
    </AppShell>
  );
}
