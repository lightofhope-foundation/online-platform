import { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { userIsAdmin } from "@/lib/checkAdminAccess";
import { opTitle } from "@/lib/opPageTitle";
import { getAuthUserFromCookie } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = opTitle("Admin", "Überblick");

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getAuthUserFromCookie();
  if (!user) {
    redirect("/login");
  }

  if (!(await userIsAdmin(user.id))) {
    redirect("/");
  }

  return <AppShell contentWidth="wide">{children}</AppShell>;
}
