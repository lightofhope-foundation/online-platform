import React from "react";

type IconProps = { className?: string; size?: number };

const withIcon = (d: string, viewBox = "0 0 16 16") =>
  function Icon({ className, size = 24 }: IconProps) {
    return (
      <svg
        className={className}
        width={size}
        height={(size * parseInt(viewBox.split(" ")[3])) / parseInt(viewBox.split(" ")[2])}
        viewBox={viewBox}
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
      >
        <path d={d} fill="currentColor" stroke="currentColor" strokeWidth={0} />
      </svg>
    );
  };

export const HomeIcon = withIcon(
  "M7.47333 0.526789C7.41136 0.464303 7.33762 0.414707 7.25638 0.380861C7.17515 0.347015 7.08801 0.32959 7 0.32959C6.91199 0.32959 6.82486 0.347015 6.74362 0.380861C6.66238 0.414707 6.58864 0.464303 6.52667 0.526789L0.526667 6.52679C0.464181 6.58876 0.414585 6.6625 0.380739 6.74374C0.346893 6.82498 0.329468 6.91211 0.329468 7.00012C0.329468 7.08813 0.346893 7.17527 0.380739 7.25651C0.414585 7.33775 0.464181 7.41148 0.526667 7.47346C0.58896 7.53524 0.662837 7.58413 0.744062 7.6173C0.825287 7.65048 0.912262 7.6673 1 7.66679H1.66667V12.3335C1.66667 12.6871 1.80714 13.0262 2.05719 13.2763C2.30724 13.5263 2.64638 13.6668 3 13.6668H11C11.3536 13.6668 11.6928 13.5263 11.9428 13.2763C12.1929 13.0262 12.3333 12.6871 12.3333 12.3335V7.66679H13C13.1768 7.66679 13.3464 7.59655 13.4714 7.47153C13.5964 7.3465 13.6667 7.17693 13.6667 7.00012C13.6672 6.91238 13.6504 6.82541 13.6172 6.74418C13.584 6.66296 13.5351 6.58908 13.4733 6.52679L7.47333 0.526789ZM3 12.3335V5.94012L7 1.94012L11 5.94012V12.3335H3Z",
  "0 0 14 14"
);

export const VideosIcon = withIcon(
  "M13.3333 0H1.33333C0.593333 0 0 0.593333 0 1.33333V9.33333C0 9.68696 0.140476 10.0261 0.390524 10.2761C0.640573 10.5262 0.979711 10.6667 1.33333 10.6667H4.66667V12H10V10.6667H13.3333C14.0667 10.6667 14.66 10.0667 14.66 9.33333L14.6667 1.33333C14.6667 0.979711 14.5262 0.640573 14.2761 0.390524C14.0261 0.140476 13.687 0 13.3333 0ZM13.3333 9.33333H1.33333V1.33333H13.3333V9.33333ZM10 5.33333L5.33333 8V2.66667L10 5.33333Z",
  "0 0 15 12"
);

// Stroke-based icon so the checkmark shows in white
export function SelbstcheckIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={(size * 14) / 12}
      viewBox="0 0 12 14"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
    >
      <path
        d="M1 13V11.6667C1 10.9594 1.28095 10.2811 1.78105 9.78105C2.28115 9.28095 2.95942 9 3.66667 9H6.33333M7 11.6667L8.33333 13L11 10.3333M2.33333 3.66667C2.33333 4.37391 2.61428 5.05219 3.11438 5.55229C3.61448 6.05238 4.29276 6.33333 5 6.33333C5.70724 6.33333 6.38552 6.05238 6.88562 5.55229C7.38572 5.05219 7.66667 4.37391 7.66667 3.66667C7.66667 2.95942 7.38572 2.28115 6.88562 1.78105C6.38552 1.28095 5.70724 1 5 1C4.29276 1 3.61448 1.28095 3.11438 1.78105C2.61428 2.28115 2.33333 2.95942 2.33333 3.66667Z"
        stroke="currentColor"
        strokeWidth={1.33333}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const RecordingsIcon = withIcon(
  "M10.6667 4.66667C10.6667 3.93133 10.0687 3.33333 9.33333 3.33333H8.37733L6.76533 0.647333C6.64654 0.450349 6.47898 0.2873 6.27884 0.173914C6.07869 0.0605283 5.8527 0.000631086 5.62267 0H2V1.33333H5.62267L6.82267 3.33333H1.33333C0.598 3.33333 0 3.93133 0 4.66667V10.6667C0 11.402 0.598 12 1.33333 12H9.33333C10.0687 12 10.6667 11.402 10.6667 10.6667V8.66667L13.3333 10V5.33333L10.6667 6.66667V4.66667ZM6 10H2V8.66667H6V10Z",
  "0 0 14 12"
);

export const TherapyIcon = withIcon(
  "M13.6666 9.0001C13.1133 9.0001 12.6666 8.55343 12.6666 8.0001V6.33343C12.6666 5.7801 13.1133 5.33343 13.6666 5.33343C14.22 5.33343 14.6666 5.7801 14.6666 6.33343V8.0001C14.6666 8.55343 14.22 9.0001 13.6666 9.0001ZM13.3333 11.3334H14V10.3068C15.1266 10.1468 16 9.17343 16 8.0001H15.3333C15.3333 8.44213 15.1577 8.86605 14.8451 9.17861C14.5326 9.49117 14.1087 9.66677 13.6666 9.66677C13.2246 9.66677 12.8007 9.49117 12.4881 9.17861C12.1756 8.86605 12 8.44213 12 8.0001H11.3333C11.3333 9.17343 12.2066 10.1468 13.3333 10.3068V11.3334ZM5.99996 6.0001C4.52663 6.0001 3.33329 4.80677 3.33329 3.33343C3.33317 2.90636 3.43563 2.4855 3.63205 2.10627C3.82846 1.72704 4.11309 1.40053 4.46198 1.15421C4.81087 0.907901 5.21381 0.748987 5.63692 0.690844C6.06002 0.632701 6.49089 0.67703 6.89329 0.820101C6.31383 1.52937 5.99813 2.41756 5.99996 3.33343C5.99996 4.28677 6.33329 5.1601 6.89329 5.84677C6.61329 5.94677 6.31329 6.0001 5.99996 6.0001ZM4.73996 6.75343C4.30304 7.06085 3.94694 7.46936 3.702 7.94414C3.45707 8.41891 3.33057 8.94588 3.33329 9.4801V11.3334H0.666626V9.4801C0.666626 8.73343 1.07329 8.04677 1.73996 7.70677C2.56663 7.2801 3.57996 6.91343 4.73996 6.75343ZM7.33329 3.33343C7.33329 1.8601 8.52663 0.666768 9.99996 0.666768C11.4733 0.666768 12.6666 1.8601 12.6666 3.33343C12.6666 4.80677 11.4733 6.0001 9.99996 6.0001C8.52663 6.0001 7.33329 4.80677 7.33329 3.33343ZM12.2133 11.3334C11.6498 11.0604 11.1746 10.6342 10.8421 10.1037C10.5096 9.57308 10.3333 8.95958 10.3333 8.33343C10.3333 7.7401 10.4866 7.1801 10.76 6.7001C10.5133 6.6801 10.26 6.66677 9.99996 6.66677C8.31329 6.66677 6.85996 7.13343 5.73996 7.70677C5.41466 7.87431 5.14216 8.12872 4.95269 8.44176C4.76322 8.75479 4.66421 9.1142 4.66663 9.4801V11.3334H12.2133Z",
  "0 0 16 12"
);

// Stroked gear outline + filled center dot for clarity in both mobile and desktop
export function SettingsIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
    >
      <path
        d="M13.5 8.3802V7.6152L14.46 6.7752C14.637 6.61923 14.7531 6.40572 14.7879 6.1724C14.8226 5.93909 14.7738 5.701 14.65 5.5002L13.47 3.5002C13.3823 3.34833 13.2562 3.22219 13.1044 3.13443C12.9526 3.04667 12.7804 3.00038 12.605 3.0002C12.4963 2.99937 12.3882 3.01626 12.285 3.0502L11.07 3.4602C10.8605 3.32035 10.6417 3.19506 10.415 3.0852L10.16 1.8252C10.1143 1.59501 9.98905 1.38822 9.80623 1.24105C9.62341 1.09389 9.39466 1.01571 9.16 1.0202H6.82C6.58535 1.01571 6.3566 1.09389 6.17378 1.24105C5.99096 1.38822 5.86573 1.59501 5.82 1.8252L5.565 3.0852C5.33698 3.19553 5.1165 3.3208 4.905 3.4602L3.715 3.0302C3.61065 3.00302 3.50259 2.99288 3.395 3.0002C3.21964 3.00038 3.04741 3.04667 2.89559 3.13443C2.74376 3.22219 2.61769 3.34833 2.53 3.5002L1.35 5.5002C1.2333 5.7007 1.18993 5.93553 1.22733 6.16448C1.26473 6.39344 1.38057 6.60227 1.555 6.7552L2.5 7.6202V8.3852L1.555 9.2252C1.37564 9.3792 1.25663 9.59177 1.2191 9.82518C1.18158 10.0586 1.22795 10.2977 1.35 10.5002L2.53 12.5002C2.61769 12.6521 2.74376 12.7782 2.89559 12.866C3.04741 12.9537 3.21964 13 3.395 13.0002C3.50368 13.001 3.61176 12.9841 3.715 12.9502L4.93 12.5402C5.13949 12.6801 5.35834 12.8053 5.585 12.9152L5.84 14.1752C5.88573 14.4054 6.01096 14.6122 6.19378 14.7594C6.3766 14.9065 6.60535 14.9847 6.84 14.9802H9.2C9.43466 14.9847 9.66341 14.9065 9.84623 14.7594C10.0291 14.6122 10.1543 14.4054 10.2 14.1752L10.455 12.9152C10.683 12.8049 10.9035 12.6796 11.115 12.5402L12.325 12.9502C12.4282 12.9841 12.5363 13.001 12.645 13.0002C12.8204 13 12.9926 12.9537 13.1444 12.866C13.2962 12.7782 13.4223 12.6521 13.51 12.5002L14.65 10.5002C14.7667 10.2997 14.8101 10.0649 14.7727 9.83592C14.7353 9.60697 14.6194 9.39814 14.445 9.2452L13.5 8.3802Z"
        stroke="currentColor"
        strokeWidth={1.2}
        fill="none"
      />
      <circle cx="8" cy="8" r="2" fill="currentColor" />
    </svg>
  );
}

export function LogoutIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={(size * 13) / 14}
      viewBox="0 0 14 13"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
    >
      <path
        d="M8.33333 3.66667V2.33333C8.33333 1.97971 8.19286 1.64057 7.94281 1.39052C7.69276 1.14048 7.35362 1 7 1H2.33333C1.97971 1 1.64057 1.14048 1.39052 1.39052C1.14048 1.64057 1 1.97971 1 2.33333V10.3333C1 10.687 1.14048 11.0261 1.39052 11.2761C1.64057 11.5262 1.97971 11.6667 2.33333 11.6667H7C7.35362 11.6667 7.69276 11.5262 7.94281 11.2761C8.19286 11.0261 8.33333 10.687 8.33333 10.3333V9"
        stroke="currentColor"
        strokeWidth={1.33333}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 6.3335H13M13 6.3335L11 4.3335M13 6.3335L11 8.3335"
        stroke="currentColor"
        strokeWidth={1.33333}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const PlayIcon: React.FC<IconProps> = ({ size = 18, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor" xmlns="http://www.w3.org/2000/svg" className={className}>
    <path d="M4.5 3.5L10.5 7L4.5 10.5V3.5Z" />
  </svg>
);

export function CopyIcon({ className, size = 16 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5.5 2.5H11.5C12.328 2.5 13 3.172 13 4V10.5"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <rect
        x="3"
        y="5.5"
        width="8.5"
        height="8.5"
        rx="1.25"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    </svg>
  );
}

export const HamburgerIcon = withIcon(
  "M0 8H12V6.66667H0V8ZM0 4.66667H12V3.33333H0V4.66667ZM0 0V1.33333H12V0H0Z",
  "0 0 12 8"
);

export const FeedbackIcon = withIcon(
  "M12.3334 0.333496H1.66671C0.933374 0.333496 0.340041 0.933496 0.340041 1.66683L0.333374 13.6668L3.00004 11.0002H12.3334C13.0667 11.0002 13.6667 10.4002 13.6667 9.66683V1.66683C13.6667 0.933496 13.0667 0.333496 12.3334 0.333496ZM12.3334 9.66683H2.44671L2.05337 10.0602L1.66671 10.4468V1.66683H12.3334V9.66683ZM6.33337 7.00016H7.66671V8.3335H6.33337V7.00016ZM6.33337 3.00016H7.66671V5.66683H6.33337V3.00016Z",
  "0 0 14 14"
);

// Admin menu icons - minimalistic black & white (stroke-based)
export function OverviewIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 14 14"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
    >
      <rect x="1" y="1" width="5" height="5" stroke="currentColor" strokeWidth="1.2" />
      <rect x="8" y="1" width="5" height="5" stroke="currentColor" strokeWidth="1.2" />
      <rect x="1" y="8" width="5" height="5" stroke="currentColor" strokeWidth="1.2" />
      <rect x="8" y="8" width="5" height="5" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function CoursesManageIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={(size * 12) / 14}
      viewBox="0 0 14 12"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
    >
      <rect x="0.5" y="1.5" width="13" height="10" stroke="currentColor" strokeWidth="1.2" rx="0.5" />
      <line x1="1" y1="4" x2="13" y2="4" stroke="currentColor" strokeWidth="1.2" />
      <line x1="2" y1="6" x2="12" y2="6" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export function UsersIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={(size * 13) / 14}
      viewBox="0 0 14 13"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
    >
      <circle cx="7" cy="3" r="2.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3 11C3 8.79 4.79 7 7 7C9.21 7 11 8.79 11 11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="12" cy="3" r="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M12 5.5V6.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Compact edit (pen) for inline rename actions */
export function EditIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden
    >
      <path
        d="M10.5 2.5L13.5 5.5M2 14L5.5 13.5L12.5 6.5L9.5 3.5L2.5 10.5L2 14H5.5L2 14Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Text / description editing */
export function TextEditIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <path
        d="M2.5 4H13.5M2.5 8H10M2.5 12H8"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PlusVideoIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M8 5.25V10.75M5.25 8H10.75"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M11.5 11.5L13 13"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PencilIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden
    >
      <path
        d="M11.3333 2.00004C11.5083 1.82508 11.7162 1.68698 1.94444 1.59493C12.1727 1.50288 12.4159 1.45911 12.6611 1.46671C12.9063 1.47431 13.1461 1.53308 13.3666 1.63915C13.5872 1.74522 13.7833 1.89618 13.9422 2.08226C14.1011 2.26834 14.2192 2.48522 14.2889 2.71893C14.3586 2.95264 14.378 3.19812 14.3456 3.43915C14.3131 3.68018 14.2296 3.9113 14.1 4.11671L5.43333 12.7834L1.33333 13.6667L2.21667 9.56671L10.8833 0.900037C11.0389 0.74437 11.2236 0.62037 11.4281 0.53437C11.6326 0.44837 11.8533 0.401926 12.0778 0.397815C12.3022 0.393704 12.5261 0.432 12.7378 0.510815C12.9494 0.58963 13.1451 0.707407 13.3167 0.858371L11.3333 2.00004Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TrashIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden
    >
      {/* Deckel */}
      <path
        d="M3 4.25h10"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M6.25 4.25V3.1c0-.4.32-.72.72-.72h2.06c.4 0 .72.32.72.72v1.15"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Tonne */}
      <path
        d="M4.35 4.25h7.3v8.1c0 .66-.54 1.2-1.2 1.2H5.55c-.66 0-1.2-.54-1.2-1.2v-8.1Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M6.5 6.75v4.2M9.5 6.75v4.2"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Calendar + clock — for unlock datetime pickers in admin */
export function CalendarIcon({ className, size = 24 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      aria-hidden
    >
      <path
        d="M5.33333 1.33337V3.33337M10.6667 1.33337V3.33337M2 5.33337H14M3.33333 3.33337H12.6667C13.403 3.33337 14 3.93037 14 4.66671V13.3334C14 14.0697 13.403 14.6667 12.6667 14.6667H3.33333C2.597 14.6667 2 14.0697 2 13.3334V4.66671C2 3.93037 2.597 3.33337 3.33333 3.33337Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 8.66671V11.3334M6.66667 10H9.33333"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
