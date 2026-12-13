import type { Metadata } from "next";
import { opTitle } from "@/lib/opPageTitle";

export const metadata: Metadata = opTitle("Admin", "Feedback");

export const dynamic = "force-dynamic";

export default function AdminUserFeedback() {
  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Feedback</h1>
      </div>

      <div className="rounded-lg border border-white/10 p-8 text-center">
        <p className="text-white/60">Feedback-Bereich - Coming Soon</p>
        <p className="text-sm text-white/40 mt-2">
          Hier werden später Chats mit den Kunden angezeigt.
        </p>
      </div>
    </div>
  );
}
