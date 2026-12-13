import type { Metadata } from "next";
import type { ReactNode } from "react";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Login", "Anmelden");

export default function LoginLayout({ children }: { children: ReactNode }) {
  return children;
}
