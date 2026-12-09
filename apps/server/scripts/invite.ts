import { randomBytes, randomUUID } from "node:crypto";
import { loadTokenStore } from "@lucre/ledger";
import { getPool, query, queryOne } from "../src/db.js";
import { hashSetupCode, PRODUCTION_ORIGIN } from "../src/auth.js";

await loadTokenStore();

const args = process.argv.slice(2).filter((a, i) => !(i === 0 && a === "--"));
const [email, name] = args;
if (!email) {
  console.error("usage: pnpm --filter @lucre/server invite -- <email> [name]");
  process.exit(1);
}

const lower = email.toLowerCase().trim();
let user = await queryOne<{ id: string }>(
  `SELECT id FROM "user" WHERE lower(email) = $1`,
  [lower],
);
if (!user) {
  user = await queryOne<{ id: string }>(
    `INSERT INTO "user" (id, email, name, role, "emailVerified")
     VALUES ($1, $2, $3, 'admin', true) RETURNING id`,
    [randomUUID(), lower, name || lower],
  );
}

const code = randomBytes(6).toString("base64url");
await query(
  `INSERT INTO auth_registration_codes (email, code_hash, expires_at, created_by)
   VALUES ($1, $2, now() + interval '7 days', 'cli')`,
  [lower, hashSetupCode(code)],
);

const origin = process.env.APP_ORIGIN?.trim() || PRODUCTION_ORIGIN;
console.log(`user:  ${lower}`);
console.log(`code:  ${code}  (valid 7 days, single use)`);
console.log(
  `link:  ${origin}/?email=${encodeURIComponent(lower)}&setup=${encodeURIComponent(code)}`,
);

await getPool().end();
