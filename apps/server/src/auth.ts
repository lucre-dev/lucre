import { betterAuth } from "better-auth";
import { passkey } from "@better-auth/passkey";
import { createHash } from "node:crypto";
import { getPool, query } from "./db.js";

const isProduction = process.env.NODE_ENV === "production";
export const PRODUCTION_ORIGIN = "https://lucre.dev";
export const APP_ORIGIN =
  process.env.APP_ORIGIN?.trim() ||
  (isProduction ? PRODUCTION_ORIGIN : "http://localhost:5173");
export const RP_ID =
  process.env.PASSKEY_RP_ID?.trim() ||
  (isProduction ? "lucre.dev" : "localhost");

export const TRUSTED_ORIGINS: readonly string[] = [
  ...new Set([
    APP_ORIGIN,
    ...(isProduction
      ? []
      : ["http://localhost:4321", "http://localhost:5173"]),
  ]),
];

export function resolveAuthSecret(): string {
  const secret =
    process.env.LUCRE_BETTER_AUTH_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET (or LUCRE_BETTER_AUTH_SECRET) is not configured",
    );
  }
  return secret;
}

export function hashSetupCode(code: string): string {
  return createHash("sha256")
    .update(`${resolveAuthSecret()}:${code}`)
    .digest("hex");
}

function parseRegistrationContext(context?: string | null) {
  if (!context) throw new Error("Registration context is required");
  const parsed = JSON.parse(context) as { email?: string; setupCode?: string };
  if (!parsed.email || !parsed.setupCode) {
    throw new Error("Email and setup code are required");
  }
  return {
    email: parsed.email.toLowerCase().trim(),
    setupCode: parsed.setupCode.trim(),
  };
}

let cachedAuth: ReturnType<typeof createAuth> | undefined;

function createAuth() {
  return betterAuth({
    appName: "Lucre",
    secret: resolveAuthSecret(),
    database: getPool(),
    emailAndPassword: { enabled: false },
    baseURL: process.env.BETTER_AUTH_URL?.trim() || `${APP_ORIGIN}/api/auth`,
    trustedOrigins: [...TRUSTED_ORIGINS],
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "viewer",
          input: false,
        },
      },
    },
    advanced: {
      cookiePrefix: "lucre",
      defaultCookieAttributes: isProduction
        ? { sameSite: "lax" as const, secure: true, httpOnly: true }
        : undefined,
    },
    plugins: [
      passkey({
        rpID: RP_ID,
        rpName: "Lucre",
        origin: [...TRUSTED_ORIGINS],
        registration: {
          requireSession: false,
          resolveUser: async ({ context }: { context?: string | null }) => {
            const { email, setupCode } = parseRegistrationContext(context);
            const rows = await query<{
              id: string;
              email: string;
              name: string | null;
            }>(
              `SELECT u.id, u.email, u.name FROM "user" u
               JOIN auth_registration_codes arc ON lower(arc.email) = lower(u.email)
               WHERE lower(u.email) = lower($1) AND arc.code_hash = $2
                 AND arc.used_at IS NULL AND arc.expires_at > now() LIMIT 1`,
              [email, hashSetupCode(setupCode)],
            );
            const user = rows[0];
            if (!user) throw new Error("Invalid or expired setup code");
            return {
              id: user.id,
              name: user.email,
              displayName: user.name || user.email,
            };
          },
          afterVerification: async ({
            context,
          }: {
            context?: string | null;
          }) => {
            const { email, setupCode } = parseRegistrationContext(context);
            await query(
              `UPDATE auth_registration_codes SET used_at = now()
               WHERE lower(email) = lower($1) AND code_hash = $2 AND used_at IS NULL`,
              [email, hashSetupCode(setupCode)],
            );
          },
        },
      }),
    ],
  });
}

export function getAuth() {
  if (!cachedAuth) cachedAuth = createAuth();
  return cachedAuth;
}
