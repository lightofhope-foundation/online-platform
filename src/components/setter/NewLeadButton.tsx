"use client";

import { useEffect, useState } from "react";
import { SetterCreateClientForm, type StaffOption } from "@/components/setter/SetterCreateClientForm";
import type { LeadChannelOption } from "@/lib/leadChannels";

type Area = "admin" | "therapist" | "teamlead" | "eg" | "setter";

type Props = {
  area: Area;
  channels: LeadChannelOption[];
  egOptions: StaffOption[];
  therapistOptions: StaffOption[];
  defaultEgUserId?: string | null;
  lockEg?: boolean;
  defaultTherapistUserId?: string | null;
};

function detailHref(area: Area, clientId: string, _asClient: boolean): string {
  const id = clientId.toLowerCase();
  if (area === "therapist") {
    // Lead und Klient: gleiche Therapeuten-Akte (kein Setter-Redirect mehr)
    return `/therapist/clients/${id}`;
  }
  if (area === "eg") {
    return `/setter/users/${id}?view=eg`;
  }
  return `/setter/users/${id}`;
}

function fallbackHref(area: Area): string {
  if (area === "therapist") return "/therapist/leads";
  if (area === "admin") return "/admin/leads";
  if (area === "teamlead") return "/teamlead/leads";
  if (area === "eg") return "/setter/eg/meine-leads";
  return "/setter/leads";
}

export function NewLeadButton({
  area,
  channels,
  egOptions,
  therapistOptions,
  defaultEgUserId = null,
  lockEg = false,
  defaultTherapistUserId = null,
}: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex shrink-0 items-center gap-2.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-sm text-white transition hover:border-[#63eca9]/45"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#63eca9] text-lg font-semibold leading-none text-black">
          +
        </span>
        Neuer Lead anlegen
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-md sm:p-8"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal
            aria-labelledby="new-lead-title"
            className="my-4 w-full max-w-2xl rounded-2xl border border-white/15 bg-[#12141a] p-5 shadow-2xl shadow-black/60 sm:p-6"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="new-lead-title" className="text-xl font-semibold text-white">
                  Neuen Lead anlegen
                </h2>
                <p className="mt-1 text-sm text-white/55">
                  Optional Therapeut wählen — dann wird der Lead sofort zum Klienten.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full border border-white/15 px-3 py-1 text-sm text-white/70 hover:bg-white/[0.06]"
              >
                Schließen
              </button>
            </div>
            <SetterCreateClientForm
              channels={channels}
              egOptions={egOptions}
              therapistOptions={therapistOptions}
              defaultEgUserId={defaultEgUserId}
              lockEg={lockEg}
              defaultTherapistUserId={defaultTherapistUserId}
              cancelHref={fallbackHref(area)}
              resolveDetailHref={(clientId, asClient) =>
                detailHref(area, clientId, asClient)
              }
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
