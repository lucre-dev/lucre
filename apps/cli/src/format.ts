const NO_COLOR = Boolean(process.env.NO_COLOR || !process.stdout.isTTY);

const ansi = (code: string, text: string) =>
  NO_COLOR ? text : `\x1b[${code}m${text}\x1b[0m`;

export const c = {
  bold: (s: string) => ansi("1", s),
  dim: (s: string) => ansi("2", s),
  green: (s: string) => ansi("32", s),
  red: (s: string) => ansi("31", s),
  yellow: (s: string) => ansi("33", s),
  cyan: (s: string) => ansi("36", s),
};

export function fmtUsd(n: number, decimals = 2): string {
  const abs = Math.abs(n);
  const s = abs.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return n < 0 ? `-$${s}` : `$${s}`;
}

export function fmtSignedUsd(n: number, decimals = 2): string {
  const raw = `${n >= 0 ? "+" : ""}${fmtUsd(n, decimals)}`;
  if (Math.abs(n) < 1e-9) return c.dim(raw);
  return n >= 0 ? c.green(raw) : c.red(raw);
}

export function fmtPct(n: number, decimals = 2): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(decimals)}%`;
}

export function fmtSignedPct(n: number, decimals = 2): string {
  const raw = fmtPct(n, decimals);
  if (Math.abs(n) < 1e-9) return c.dim(raw);
  return n >= 0 ? c.green(raw) : c.red(raw);
}

export function pad(s: string, width: number, right = false): string {
  // Strip ANSI for width calculation
  const plain = s.replace(/\x1b\[[0-9;]*m/g, "");
  const gap = Math.max(0, width - plain.length);
  return right ? `${" ".repeat(gap)}${s}` : `${s}${" ".repeat(gap)}`;
}

export function bar(pct: number, width = 20): string {
  const filled = Math.max(0, Math.min(width, Math.round((pct / 100) * width)));
  return c.cyan("█".repeat(filled)) + c.dim("░".repeat(width - filled));
}
