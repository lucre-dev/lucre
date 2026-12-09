export const SAFE_METHODS: ReadonlySet<string> = new Set([
  "GET",
  "HEAD",
  "OPTIONS",
]);

export function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, "").toLowerCase();
}

export function isJsonContentType(header: string | null | undefined): boolean {
  if (!header) return false;
  const type = header.split(";")[0]?.trim().toLowerCase() ?? "";
  return type === "application/json" || type.endsWith("+json");
}

export function originAllowed(
  origin: string | null | undefined,
  allowed: readonly string[],
): boolean {
  if (origin === undefined || origin === null || origin === "") return true;
  const o = normalizeOrigin(origin);
  return allowed.some((a) => normalizeOrigin(a) === o);
}
