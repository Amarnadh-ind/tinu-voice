// Hand-drawn at 24px on a 2px stroke so they sit with Atkinson's weight.
type P = { size?: number };
const base = (size = 20) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export const MicIcon = ({ size }: P) => (
  <svg {...base(size)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
);

export const MicOffIcon = ({ size }: P) => (
  <svg {...base(size)}>
    <path d="M15 9.3V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 5 2.2M19 11a7 7 0 0 1-1.1 3.8M5 11a7 7 0 0 0 10.7 5.9M12 18v3M3 3l18 18" />
  </svg>
);

export const EndIcon = ({ size }: P) => (
  <svg {...base(size)}>
    <path d="M4.5 14.5c4.3-3.6 10.7-3.6 15 0l-1.6 2.4-3.2-1.1-.4-2.3c-1.5-.5-3.1-.5-4.6 0l-.4 2.3-3.2 1.1z" />
  </svg>
);

export const StopIcon = ({ size }: P) => (
  <svg {...base(size)}>
    <rect x="7" y="7" width="10" height="10" rx="2" />
  </svg>
);

export const MoonIcon = ({ size }: P) => (
  <svg {...base(size)}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);

export const SunIcon = ({ size }: P) => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
