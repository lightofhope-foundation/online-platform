"use client";

import { useEffect, useState } from "react";
import { MobileNav } from "./MobileNav";
import { GlassPanel } from "./layout/GlassPanel";
import { SidebarMenuPanel } from "./layout/SidebarMenuPanel";
import { TopBar } from "./layout/TopBar";
import { UiShellToggle } from "./UiShellToggle";
import type { ShellContentWidth } from "./UiAppShell";
import {
  readSidebarCollapsed,
  writeSidebarCollapsed,
} from "@/lib/sidebarCollapse";

type AppShellV2Props = {
  children: React.ReactNode;
  contentWidth?: ShellContentWidth;
};

function SidebarCollapseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M14.5 6.5L9 12l5.5 5.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AppShellV2({
  children,
  contentWidth = "default",
}: AppShellV2Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setCollapsed(readSidebarCollapsed());
    setReady(true);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      writeSidebarCollapsed(next);
      return next;
    });
  };

  const innerClass =
    contentWidth === "wide"
      ? "shell-v2-main-inner shell-v2-main-inner--wide"
      : "shell-v2-main-inner";

  return (
    <>
      <MobileNav />
      <UiShellToggle />

      <div
        className={`shell-v2 relative z-10 min-h-screen text-white${
          collapsed ? " is-sidebar-collapsed" : ""
        }${ready ? " shell-v2--ready" : ""}`}
      >
        <aside className="shell-v2-sidebar relative hidden lg:block">
          <button
            type="button"
            className="shell-sidebar-toggle"
            onClick={toggleCollapsed}
            aria-label={
              collapsed ? "Menü ausklappen" : "Menü einklappen"
            }
            aria-expanded={!collapsed}
            title={collapsed ? "Menü ausklappen" : "Menü einklappen"}
          >
            <SidebarCollapseIcon />
          </button>
          <SidebarMenuPanel />
        </aside>

        <div className="shell-v2-main">
          <div className={innerClass}>
            <TopBar />
            <GlassPanel
              className="p-6 md:p-8"
              as="section"
              data-shell-content-panel
            >
              {children}
            </GlassPanel>
          </div>
        </div>
      </div>
    </>
  );
}
