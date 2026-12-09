import { Pool, type QueryResultRow } from "pg";

let pool: Pool | undefined;

export function resolveDatabaseUrl(): string {
  const url =
    process.env.LUCRE_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL (or LUCRE_DATABASE_URL) is not configured");
  }
  return url;
}

export function getPool(): Pool {
  if (!pool) {
    const connectionString = resolveDatabaseUrl();
    const plain =
      /sslmode=disable/.test(connectionString) ||
      /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(connectionString);
    pool = new Pool({
      connectionString,
      ssl: plain ? false : { rejectUnauthorized: false },
      idleTimeoutMillis: 30_000,
      keepAlive: true,
      connectionTimeoutMillis: 10_000,
    });
    pool.on("error", (err) =>
      console.error(`pg pool: idle client error (${err.message}); replacing`),
    );
  }
  return pool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<T[]> {
  const result = await getPool().query<T>(text, values);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, values);
  return rows[0] ?? null;
}
