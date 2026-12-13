import type { Metadata } from "next";
import type { ReactNode } from "react";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Klient", "Kurse");

export default function CoursesLayout({ children }: { children: ReactNode }) {
  return children;
}
