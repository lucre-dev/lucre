export const THEME_LABELS: Record<string, string> = {
  robotics: "Robotics",
  china_ai: "China AI",
  frontier_ai: "Frontier AI",
  semis: "Semis & Infra",
  us_tech: "US Tech",
  china_tech: "China Tech",
  crypto: "Crypto",
  macro: "Macro / ETF",
  cash: "Cash",
  other: "Other",
};

export const VENUE_NAMES: Record<string, { name: string; kind: string }> = {
  exotic: { name: "Exotic", kind: "Pod Network · Perpetuals" },
  alpaca_live: { name: "Alpaca", kind: "US equities & ETFs" },
  alpaca_paper: { name: "Alpaca Paper", kind: "Simulated account" },
  manual: { name: "Manual", kind: "Off-venue holdings" },
};

export function themeLabel(key: string): string {
  return THEME_LABELS[key] ?? key;
}

export function usd(n: number, decimals = 2): string {
  const abs = Math.abs(n);
  const s = abs.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return n < 0 ? `−$${s}` : `$${s}`;
}

/** Splits $1,234.56 into ["$1,234", ".56"] for typographic emphasis. */
export function usdParts(n: number): [string, string] {
  const s = usd(n, 2);
  const i = s.lastIndexOf(".");
  return i === -1 ? [s, ""] : [s.slice(0, i), s.slice(i)];
}

export function signedUsd(n: number, decimals = 2): string {
  if (Math.abs(n) < 0.5 * 10 ** -decimals) return usd(0, decimals);
  return n > 0 ? `+${usd(n, decimals)}` : usd(n, decimals);
}

export function compactUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${n < 0 ? "−" : ""}$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${n < 0 ? "−" : ""}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e4) return `${n < 0 ? "−" : ""}$${(abs / 1e3).toFixed(1)}K`;
  return usd(n, abs >= 100 ? 0 : 2);
}

export function pct(n: number, decimals = 2): string {
  if (Math.abs(n) < 0.5 * 10 ** -decimals) return `${(0).toFixed(decimals)}%`;
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(decimals)}%`;
}

export function plainPct(n: number, decimals = 1): string {
  return `${n.toFixed(decimals)}%`;
}

export function price(n: number): string {
  if (n >= 1000) return usd(n, 2);
  if (n >= 1) return usd(n, 2);
  return usd(n, 4);
}

export function tone(n: number): "pos" | "neg" | "flat" {
  if (n > 1e-9) return "pos";
  if (n < -1e-9) return "neg";
  return "flat";
}

export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function marketName(name: string): string {
  return name.replace(/\/USD$/i, "");
}

export function marketSub(baseName: string): string {
  return baseName.replace(/\s*Perpetual$/i, "");
}
