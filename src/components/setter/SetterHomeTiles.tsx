"use client";

import { MagicBentoTileGrid } from "@/components/dashboard/MagicBentoTileGrid";

export function SetterHomeTiles() {
  return (
    <MagicBentoTileGrid
      columns={2}
      tiles={[
        {
          key: "clients",
          title: "Klienten",
          description: "Alle Klienten, gruppiert nach zugewiesenem Therapeuten",
          href: "/setter/clients",
        },
        {
          key: "team",
          title: "Team",
          description: "Light-of-Hope Team im Überblick",
          href: "/setter/team",
        },
      ]}
    />
  );
}
