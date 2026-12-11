export function LucreMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      className="mark"
      aria-hidden="true"
    >
      <rect width="44" height="44" rx="10" className="mark-bg" />
      <path d="M15 12V32H30" className="mark-stroke" strokeWidth="3.4" strokeLinecap="square" />
      <circle cx="29.5" cy="14.5" r="3.1" className="mark-dot" />
    </svg>
  );
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function SyncIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg {...iconProps} width={14} height={14} className={spinning ? "spin" : undefined}>
      <path d="M21 12a9 9 0 0 1-15.5 6.2" />
      <path d="M3 12A9 9 0 0 1 18.5 5.8" />
      <path d="M18.5 2.5v3.3h-3.3" />
      <path d="M5.5 21.5v-3.3h3.3" />
    </svg>
  );
}

export function FingerprintIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
      <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
      <path d="M2 12a10 10 0 0 1 18-6" />
      <path d="M2 16h.01" />
      <path d="M21.8 16c.2-2 .131-5.354 0-6" />
      <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
      <path d="M8.65 22c.21-.66.45-1.32.57-2" />
      <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    </svg>
  );
}

export function Spinner() {
  return (
    <svg {...iconProps} className="spin">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg {...iconProps} width={14} height={14}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function ArrowIcon({ dir }: { dir: "up" | "down" }) {
  return (
    <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true" className="tri">
      {dir === "up" ? <path d="M5 1.5 9 8.5H1z" fill="currentColor" /> : <path d="M5 8.5 1 1.5h8z" fill="currentColor" />}
    </svg>
  );
}

export function Conviction({ level }: { level: "high" | "medium" | "low" }) {
  const n = level === "high" ? 3 : level === "medium" ? 2 : 1;
  return (
    <span className="conviction" title={`${level} conviction`} aria-label={`${level} conviction`}>
      {[0, 1, 2].map((i) => (
        <i key={i} className={i < n ? "on" : ""} />
      ))}
    </span>
  );
}
