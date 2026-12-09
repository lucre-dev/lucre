import type { Context, Next } from "hono";
import { HTTPException } from "hono/http-exception";
import { getAuth, TRUSTED_ORIGINS } from "./auth.js";
import { query } from "./db.js";
import { SAFE_METHODS, originAllowed } from "./guards.js";

export interface Viewer {
  id: string;
  email: string;
  name: string;
  role: "admin";
}

export type Env = { Variables: { user: Viewer } };

const DEFAULT_ADMIN_EMAILS = "ali@robomart.ai,s@meter.chat,a@buxor.co";

function adminEmails(): Set<string> {
  return new Set(
    (process.env.LUCRE_ADMIN_EMAILS ?? DEFAULT_ADMIN_EMAILS)
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function getViewer(c: Context): Promise<Viewer | null> {
  const session = await getAuth().api.getSession({
    headers: c.req.raw.headers,
  });
  if (!session?.user) return null;
  const u = session.user as {
    id: string;
    email: string;
    name?: string | null;
    role?: string | null;
  };
  if (!adminEmails().has(u.email.toLowerCase())) return null;
  if (u.role !== "admin") {
    await query(
      `UPDATE "user" SET role = 'admin', "updatedAt" = now() WHERE id = $1`,
      [u.id],
    );
  }
  return { id: u.id, email: u.email, name: u.name || u.email, role: "admin" };
}

export async function requireSameOrigin(c: Context, next: Next) {
  if (
    !SAFE_METHODS.has(c.req.method) &&
    !originAllowed(c.req.header("origin"), TRUSTED_ORIGINS)
  ) {
    throw new HTTPException(403, { message: "Cross-origin request refused" });
  }
  await next();
}

export async function requireSession(c: Context<Env>, next: Next) {
  const user = await getViewer(c);
  if (!user) {
    throw new HTTPException(401, { message: "Authentication required" });
  }
  c.set("user", user);
  await next();
}
