import { NavSpinner } from "@/components/ui/NavSpinner";

/** Shared UI for route loading.tsx — sofort sichtbar beim Navigieren. */
export function RouteLoading({ label = "Seite wird geladen ..." }: { label?: string }) {
  return (
    <div
      className="flex min-h-[40vh] flex-col items-center justify-center gap-4 px-6 py-16"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <NavSpinner className="!h-8 !w-8 border-[3px]" />
      <p className="text-sm text-white/60">{label}</p>
      <div className="h-1 w-48 overflow-hidden rounded-full bg-white/10">
        <div className="loh-route-loading-indeterminate h-full w-1/3 rounded-full bg-[#63eca9]" />
      </div>
    </div>
  );
}
