"use client";

import Image from "next/image";

type StaffTeamCardProps = {
  displayName: string;
  roleLine: string;
  tagline: string | null;
  photoUrl: string | null;
  onOpen?: () => void;
};

export function StaffTeamCard({
  displayName,
  roleLine,
  tagline,
  photoUrl,
  onOpen,
}: StaffTeamCardProps) {
  const subtitle =
    tagline?.trim() ||
    (roleLine ? `Light of Hope · ${roleLine}` : "Light of Hope Team");

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative block w-full overflow-hidden rounded-[14px] p-[1.5px] text-left shadow-[0_0_16px_rgba(139,92,246,0.18)]"
    >
      <div className="absolute inset-0 rounded-[14px] bg-gradient-to-br from-violet-500/80 via-fuchsia-500/50 to-cyan-400/70 opacity-90" />
      <div className="relative overflow-hidden rounded-[12.5px] bg-slate-950">
        <div className="relative aspect-[3/4] w-full">
          {photoUrl ? (
            <Image
              src={photoUrl}
              alt=""
              fill
              className="object-cover object-center transition duration-300 group-hover:scale-[1.03]"
              sizes="(max-width: 640px) 50vw, (max-width: 1280px) 25vw, 16vw"
              unoptimized
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-gradient-to-b from-teal-900/40 to-black/80">
              <span className="text-3xl font-light text-white/15">
                {(displayName.trim()[0] ?? "?").toUpperCase()}
              </span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 z-10 space-y-0.5 px-2.5 pb-2.5 pt-8">
            <p className="text-[13px] font-semibold leading-tight tracking-tight text-white">
              {displayName}
            </p>
            {roleLine ? (
              <p className="text-[11px] font-medium text-white/70">{roleLine}</p>
            ) : null}
            <p className="flex items-center gap-1.5 text-[10px] leading-tight text-white/50">
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]"
                aria-hidden
              />
              <span className="truncate">{subtitle}</span>
            </p>
          </div>
        </div>
      </div>
    </button>
  );
}