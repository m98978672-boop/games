import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const stroke = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function PawIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <g fill="currentColor" stroke="none">
        <ellipse cx="6.3" cy="9.5" rx="1.55" ry="2.05" transform="rotate(-18 6.3 9.5)" />
        <ellipse cx="10.2" cy="6.1" rx="1.55" ry="2.1" />
        <ellipse cx="14.4" cy="6.3" rx="1.55" ry="2.1" transform="rotate(8 14.4 6.3)" />
        <ellipse cx="18.1" cy="9.9" rx="1.5" ry="2" transform="rotate(20 18.1 9.9)" />
        <path d="M12.1 11.2c2.7 0 5.7 2.7 5.7 5.2 0 1.9-1.5 3-3.1 2.7-1.2-.2-1.8-.9-2.6-.9s-1.4.7-2.6.9c-1.6.3-3.1-.8-3.1-2.7 0-2.5 3-5.2 5.7-5.2Z" />
      </g>
    </svg>
  );
}

export function BagIcon(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M5.2 8.2h13.6l1 11.2H4.2L5.2 8.2Z" />
      <path d="M8.9 8V6.2a3.1 3.1 0 0 1 6.2 0V8" />
      <path d="M9.3 12.2h5.4" />
    </svg>
  );
}

export function MapIcon(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M9 4.4 3.6 6.5v12.9L9 17.3l6 2.3 5.4-2.1V4.6L15 6.7 9 4.4Z" />
      <path d="M9 4.4v12.9M15 6.7v12.9" />
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M8.2 5.4a.9.9 0 0 1 1.4-.76l9 6.6a.9.9 0 0 1 0 1.52l-9 6.6a.9.9 0 0 1-1.4-.76V5.4Z" />
    </svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <rect x="6.4" y="5" width="4" height="14" rx="1.3" />
      <rect x="13.6" y="5" width="4" height="14" rx="1.3" />
    </svg>
  );
}

export function ReplayIcon(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M4.2 5.6v4.6h4.6" />
      <path d="M4.9 10.2A7.6 7.6 0 1 1 6.8 17" />
    </svg>
  );
}

export function ResetCameraIcon(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 3.4v3.2M12 17.4v3.2M3.4 12h3.2M17.4 12h3.2" />
      <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function MouseHintIcon(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <rect x="7.2" y="3.4" width="9.6" height="17.2" rx="4.8" />
      <path d="M12 3.8v5.4" />
    </svg>
  );
}

export function SparkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M12 2.6c.4 4.6 2.8 7 7.4 7.4-4.6.4-7 2.8-7.4 7.4-.4-4.6-2.8-7-7.4-7.4 4.6-.4 7-2.8 7.4-7.4Z" />
      <path d="M18.4 15.2c.2 2.1 1.3 3.2 3.4 3.4-2.1.2-3.2 1.3-3.4 3.4-.2-2.1-1.3-3.2-3.4-3.4 2.1-.2 3.2-1.3 3.4-3.4Z" opacity=".7" />
    </svg>
  );
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <svg {...stroke} {...props}>
      <path d="M7.5 16.5 16.5 7.5M9 7.5h7.5V15" />
    </svg>
  );
}

/** Little crowned rat used as the field-guide crest. */
export function BrandMark(props: IconProps) {
  return (
    <svg viewBox="0 0 40 40" {...props}>
      <circle cx="10.2" cy="17.4" r="6.1" fill="#fcf6ea" />
      <circle cx="29.8" cy="17.4" r="6.1" fill="#fcf6ea" />
      <circle cx="10.2" cy="17.4" r="3" fill="#d9978f" />
      <circle cx="29.8" cy="17.4" r="3" fill="#d9978f" />
      <rect x="11" y="12.4" width="18" height="17.2" rx="6.2" fill="#fcf6ea" />
      <rect x="15.6" y="23.6" width="8.8" height="6.4" rx="2.6" fill="#f3e3cd" />
      <circle cx="15.8" cy="19.6" r="1.5" fill="#2b241d" />
      <circle cx="24.2" cy="19.6" r="1.5" fill="#2b241d" />
      <circle cx="16.25" cy="19.15" r=".45" fill="#fcf6ea" />
      <circle cx="24.65" cy="19.15" r=".45" fill="#fcf6ea" />
      <rect x="18.7" y="24.7" width="2.6" height="2.1" rx="0.9" fill="#2b241d" />
      <path d="M12.6 13.2 13.4 6.6 16.6 9.4 20 4.4 23.4 9.4 26.6 6.6 27.4 13.2Z" fill="#e9b949" />
      <circle cx="20" cy="10.9" r="1.2" fill="#c8463d" />
      <path d="M14.6 26.2 7.2 25.2M14.6 27.8 7.8 28.8M25.4 26.2l7.4-1M25.4 27.8l6.8 1" stroke="#2b241d" strokeWidth="1.1" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}
