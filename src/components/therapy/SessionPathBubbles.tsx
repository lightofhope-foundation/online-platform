"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { TherapySessionWithNotes } from "@/lib/therapySessions";
import { formatTherapySessionLabel } from "@/lib/therapySessions";
import { formatGermanDateTime } from "@/lib/clientId";
import { LOH_LOGO_SRC, LOH_SESSION_PATH_FOOTER, LOH_SESSION_PATH_TAGLINE } from "@/lib/branding";
import {
  BUBBLE_R,
  buildPathLayout,
  bubbleLabel,
  isArcSegment,
  trimmedSegmentD,
} from "@/lib/therapyPathLayout";
import { SessionPathBackgroundEditor } from "./SessionPathBackgroundEditor";
import {
  hexToRgba,
  resolveSpecialAccent,
  type SpecialKind,
} from "@/lib/specialSessionUi";

const PATH_INACTIVE_STROKE = "rgba(255,255,255,0.3)";
const ACTIVE_GREEN = "#63eca9";
const ACTIVE_GREEN_GLOW = "rgba(99,236,169,0.4)";

export type SessionPathChrome = {
  title: string;
  backgroundUrl: string;
  subtitle?: ReactNode;
  backLink?: ReactNode;
  canEditBackground?: boolean;
  clientUserId?: string;
  clientId?: string;
};

type SessionPathBubblesProps = {
  sessions: TherapySessionWithNotes[];
  selectedSessionId: string | null;
  onSelect: (sessionId: string) => void;
  clientView?: boolean;
  therapistName?: string;
  canAddSpecial?: boolean;
  onAddSpecial?: (
    afterPathOrder: number,
    kind: SpecialKind
  ) => void | Promise<void>;
  highlightSessionId?: string | null;
  pathChrome?: SessionPathChrome | null;
  /** Extra bottom margin + footer line (Admin Sitzungsakte) */
  adminLayout?: boolean;
  /** Parent-driven loading while special session is created */
  insertingSpecial?: boolean;
};

export function SessionPathBubbles({
  sessions,
  selectedSessionId,
  onSelect,
  clientView,
  therapistName,
  canAddSpecial,
  onAddSpecial,
  highlightSessionId,
  pathChrome,
  adminLayout,
  insertingSpecial = false,
}: SessionPathBubblesProps) {
  const [hoveredSegment, setHoveredSegment] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [kindPicker, setKindPicker] = useState<number | null>(null);

  const { nodes, points, segments, viewBox } = buildPathLayout(sessions);
  const nodeCount = nodes.length;
  const busy = pending || insertingSpecial;

  const openKindPicker = (afterPathOrder: number) => {
    if (!onAddSpecial || busy) return;
    setKindPicker(afterPathOrder);
  };

  const confirmKind = (kind: SpecialKind) => {
    if (!onAddSpecial || kindPicker == null || busy) return;
    const after = kindPicker;
    setKindPicker(null);
    startTransition(async () => {
      await onAddSpecial(after, kind);
    });
  };

  return (
    <div className="session-path-chart relative overflow-hidden rounded-[28px] border border-white/12">
      {pathChrome?.backgroundUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={pathChrome.backgroundUrl}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-40"
          />
          <div className="pointer-events-none absolute inset-0 bg-black/45" />
        </>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-black/40" />
      )}

      <div
        className={[
          "relative z-10 px-3 pt-5 sm:px-5 sm:pt-6",
          adminLayout ? "pb-12 sm:pb-14" : "pb-4 sm:pb-5",
        ].join(" ")}
      >
        {pathChrome ? (
          <div className="mb-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div className="min-w-0">{pathChrome.backLink}</div>
              {pathChrome.canEditBackground &&
              pathChrome.clientUserId &&
              pathChrome.clientId ? (
                <SessionPathBackgroundEditor
                  clientUserId={pathChrome.clientUserId}
                  clientId={pathChrome.clientId}
                  currentUrl={pathChrome.backgroundUrl}
                />
              ) : null}
            </div>

            <div className="mx-auto max-w-2xl text-center">
              <div className="mb-5 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={LOH_LOGO_SRC}
                  alt="Light of Hope"
                  className="h-[4.75rem] w-auto max-w-[300px] object-contain opacity-95 sm:h-24 sm:max-w-[340px]"
                />
              </div>
              <h1 className="typo-session-hero font-semibold tracking-[0.12em] text-white">
                {pathChrome.title}
              </h1>
              <p className="mt-3 text-sm text-white/75 sm:text-base">
                {LOH_SESSION_PATH_TAGLINE}
              </p>
              {pathChrome.subtitle ? (
                <div className="mt-4 text-sm text-white/55">{pathChrome.subtitle}</div>
              ) : null}
            </div>
          </div>
        ) : null}

        <svg
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          className="session-path-chart-path-fade mx-auto block h-auto w-full"
          style={{ maxHeight: "min(62vh, 520px)" }}
          role="img"
          aria-label={`${nodeCount} Sitzungen auf dem Therapiepfad`}
        >
          <defs>
            <filter id="bubble-soft-glow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="1.35" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="path-soft-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="0.7" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {segments.map(({ fromIndex, toIndex, d }) => (
            <path
              key={`base-${fromIndex}-${toIndex}`}
              d={d}
              fill="none"
              stroke={PATH_INACTIVE_STROKE}
              strokeWidth={0.42}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {segments.map(({ fromIndex, toIndex, d }) => {
            const fromSession = nodes[fromIndex];
            const toSession = nodes[toIndex];
            const fromSpecial = fromSession.is_special;
            const toSpecial = toSession.is_special;
            const fromReleased = fromSession.released_to_client;
            const toReleased = toSession.released_to_client;

            if (!fromReleased || !toReleased) return null;

            const specialSession = fromSpecial
              ? fromSession
              : toSpecial
                ? toSession
                : null;
            const accent = specialSession
              ? resolveSpecialAccent(specialSession) ?? "#f87171"
              : null;
            const segmentD = isArcSegment(d)
              ? d
              : trimmedSegmentD(fromIndex, toIndex, nodeCount);
            if (!segmentD) return null;

            const strokeOuter = accent
              ? hexToRgba(accent, 0.4)
              : ACTIVE_GREEN_GLOW;
            const strokeInner = accent ?? ACTIVE_GREEN;

            return (
              <g
                key={`active-${fromIndex}-${toIndex}`}
                pointerEvents="none"
                filter="url(#path-soft-glow)"
              >
                <path
                  d={segmentD}
                  fill="none"
                  stroke={strokeOuter}
                  strokeWidth={1.15}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={segmentD}
                  fill="none"
                  stroke={strokeInner}
                  strokeWidth={0.7}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {/* Hit-area unter den Bubbles — Hover entlang der Linie */}
          {canAddSpecial &&
            onAddSpecial &&
            segments.map((segment, idx) => (
              <path
                key={`insert-hit-${segment.fromIndex}-${segment.toIndex}`}
                d={segment.d}
                fill="none"
                stroke="transparent"
                strokeWidth={4.5}
                strokeLinecap="round"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredSegment(idx)}
                onMouseLeave={() => setHoveredSegment(null)}
                onClick={() => openKindPicker(segment.afterPathOrder)}
              />
            ))}

          {nodes.map((session, index) => {
            const { x, y } = points[index];
            const released = session.released_to_client;
            const locked = clientView && !released;
            const selected = selectedSessionId === session.id;
            const isSpecial = session.is_special;
            const accent = resolveSpecialAccent(session) ?? "#f87171";
            const isEntering = highlightSessionId === session.id;
            const title = formatTherapySessionLabel(
              session.session_number,
              session.topic,
              session.is_special
            );
            const schedule = session.scheduled_at
              ? formatGermanDateTime(session.scheduled_at)
              : null;

            const tooltip = locked
              ? `Dein Therapeut ${therapistName ?? ""} hat die Sitzung noch nicht freigegeben.`.trim()
              : [title, schedule, session.meeting_url].filter(Boolean).join(" · ");

            const plateFill = locked
              ? "rgba(36, 42, 40, 0.96)"
              : selected
                ? isSpecial
                  ? hexToRgba(accent, 0.55)
                  : "rgba(58, 98, 76, 0.96)"
                : released
                  ? isSpecial
                    ? hexToRgba(accent, 0.45)
                    : "rgba(54, 92, 72, 0.96)"
                  : isSpecial
                    ? hexToRgba(accent, 0.28)
                    : "rgba(40, 46, 44, 0.96)";

            const stroke = locked
              ? "rgba(255,255,255,0.22)"
              : selected
                ? isSpecial
                  ? accent
                  : "rgba(99,236,169,0.9)"
                : released
                  ? isSpecial
                    ? accent
                    : "rgba(99,236,169,0.95)"
                  : isSpecial
                    ? hexToRgba(accent, 0.65)
                    : "rgba(255,255,255,0.32)";

            const textFill = locked
              ? "rgba(255,255,255,0.42)"
              : released && !selected
                ? isSpecial
                  ? accent
                  : "#b8ffd9"
                : "#f8fffc";

            const glowHalo = isSpecial
              ? hexToRgba(accent, 0.28)
              : "rgba(99,236,169,0.22)";

            return (
              <g
                key={session.id}
                className={[
                  locked
                    ? "cursor-not-allowed outline-none"
                    : "session-path-bubble cursor-pointer outline-none focus:outline-none focus-visible:outline-none",
                  isEntering ? "session-path-bubble-enter" : "",
                ].join(" ")}
                transform={`translate(${x} ${y})`}
                onClick={() => !locked && onSelect(session.id)}
                onKeyDown={(e) => {
                  if (!locked && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelect(session.id);
                  }
                }}
                role="button"
                aria-label={tooltip}
                aria-disabled={locked}
                aria-current={selected ? "true" : undefined}
              >
                {released && (
                  <circle
                    cx={0}
                    cy={0}
                    r={BUBBLE_R + 1.15}
                    fill={glowHalo}
                    filter="url(#bubble-soft-glow)"
                  />
                )}
                <circle cx={0} cy={0} r={BUBBLE_R + 0.2} fill={plateFill} />
                <circle
                  cx={0}
                  cy={0}
                  r={BUBBLE_R}
                  fill={plateFill}
                  stroke={stroke}
                  strokeWidth={selected ? 0.4 : released ? 0.38 : 0.3}
                />
                {selected && (
                  <circle
                    cx={0}
                    cy={0}
                    r={BUBBLE_R + 0.5}
                    fill="none"
                    stroke={
                      isSpecial ? "rgba(248,113,113,0.55)" : "rgba(99,236,169,0.55)"
                    }
                    strokeWidth="0.22"
                  />
                )}
                <text
                  x={0}
                  y={0}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={textFill}
                  fontSize={isSpecial ? "3.2" : "3.55"}
                  fontWeight="600"
                  style={{ pointerEvents: "none", userSelect: "none" }}
                >
                  {bubbleLabel(session)}
                </text>
                {released && !clientView && (
                  <circle
                    cx={BUBBLE_R * 0.72}
                    cy={-BUBBLE_R * 0.72}
                    r={0.8}
                    fill={isSpecial ? accent : "#63eca9"}
                    stroke="#2a3834"
                    strokeWidth="0.18"
                  />
                )}
              </g>
            );
          })}

          {canAddSpecial &&
            onAddSpecial &&
            segments.map((segment, idx) => (
              <g
                key={`insert-${segment.fromIndex}-${segment.toIndex}`}
                className="session-path-add-special cursor-pointer"
                transform={`translate(${segment.mid.x} ${segment.mid.y})`}
                opacity={busy ? 0.25 : hoveredSegment === idx ? 1 : 0.4}
                onMouseEnter={() => setHoveredSegment(idx)}
                onMouseLeave={() => setHoveredSegment(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  openKindPicker(segment.afterPathOrder);
                }}
              >
                <circle r={2.4} fill="transparent" />
                <circle
                  r={hoveredSegment === idx ? 1.9 : 1.35}
                  fill="rgba(190,40,40,0.92)"
                  stroke="rgba(255,180,180,0.9)"
                  strokeWidth={0.22}
                  className={
                    hoveredSegment === idx ? "session-path-add-pulse" : undefined
                  }
                />
                <line
                  x1={-0.7}
                  y1={0}
                  x2={0.7}
                  y2={0}
                  stroke="#fff"
                  strokeWidth={0.32}
                  strokeLinecap="round"
                />
                <line
                  x1={0}
                  y1={-0.7}
                  x2={0}
                  y2={0.7}
                  stroke="#fff"
                  strokeWidth={0.32}
                  strokeLinecap="round"
                />
              </g>
            ))}
        </svg>

        {busy ? (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/45 backdrop-blur-[2px]">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#12151c]/95 px-4 py-2 text-sm text-white/85 shadow-xl">
              <span
                className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/25 border-t-[#63eca9]"
                aria-hidden
              />
              Sitzung wird eingefügt …
            </div>
          </div>
        ) : null}

        {kindPicker != null ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 p-4">
            <div
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#14161c] p-4 shadow-2xl"
              role="dialog"
              aria-modal
              aria-label="Sitzungstyp wählen"
            >
              <p className="text-sm font-medium text-white">
                Welche Sitzung einfügen?
              </p>
              <p className="mt-1 text-xs text-white/45">
                Farbe kannst du danach bei der Freigabe anpassen.
              </p>
              <div className="mt-4 grid gap-2">
                <button
                  type="button"
                  onClick={() => confirmKind("notsitzung")}
                  className="rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-left text-sm font-medium text-red-200 hover:bg-red-500/25"
                >
                  Notsitzung
                  <span className="mt-0.5 block text-xs font-normal text-red-200/70">
                    Akuter Bedarf · Standardfarbe Koralle
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => confirmKind("sondersitzung")}
                  className="rounded-xl border border-violet-400/40 bg-violet-500/15 px-4 py-3 text-left text-sm font-medium text-violet-100 hover:bg-violet-500/25"
                >
                  Sondersitzung
                  <span className="mt-0.5 block text-xs font-normal text-violet-100/70">
                    Extra-Termin · Standardfarbe Violett
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setKindPicker(null)}
                  className="rounded-xl border border-white/12 px-4 py-2 text-sm text-white/55 hover:bg-white/5"
                >
                  Abbrechen
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {clientView ? (
          <p className="mt-3 text-center text-xs text-white/45">
            Grün = freigegeben. Farbige Bubbles = Not- oder Sondersitzungen.
          </p>
        ) : canAddSpecial ? (
          <p className="mt-3 text-center text-xs text-white/45">
            Über eine Verbindungslinie hovern und <span className="text-red-300">+</span>{" "}
            klicken → Notsitzung oder Sondersitzung wählen.
          </p>
        ) : adminLayout ? (
          <p className="mt-3 text-center text-xs text-white/45">
            Admin-Ansicht — Freigaben und Notizen wie beim Therapeuten (inkl. Änderungszähler).
          </p>
        ) : null}

        {adminLayout ? (
          <p className="mt-8 text-right text-sm tracking-wide text-[#63eca9]/85">
            <span className="mr-1.5 text-[#63eca9]" aria-hidden>
              ♥
            </span>
            {LOH_SESSION_PATH_FOOTER}
          </p>
        ) : null}
      </div>
    </div>
  );
}
