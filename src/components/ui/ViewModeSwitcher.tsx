"use client";

type ViewModeSwitcherProps<T extends string> = {
  value: T;
  options: { id: T; label: string }[];
  onChange: (next: T) => void;
  ariaLabel?: string;
};

export function ViewModeSwitcher<T extends string>({
  value,
  options,
  onChange,
  ariaLabel = "Ansicht wechseln",
}: ViewModeSwitcherProps<T>) {
  return (
    <div
      className="flex rounded-full border border-white/15 bg-black/30 p-0.5 text-xs"
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`rounded-full px-3 py-1.5 font-medium transition ${
            value === opt.id
              ? "bg-[#63eca9]/25 text-[#63eca9]"
              : "text-white/55 hover:text-white/85"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}