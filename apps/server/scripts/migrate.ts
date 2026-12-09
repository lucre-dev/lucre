import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { loadTokenStore } from "@lucre/ledger";
import { getPool, query } from "../src/db.js";

await loadTokenStore();

const here = fileURLToPath(new URL(".", import.meta.url));
const schemaPath = resolve(here, "../../../../sql/schema.sql");
const sql = await readFile(schemaPath, "utf8");
await query(sql);

const tables = await query<{ table_name: string }>(
  `SELECT table_name FROM information_schema.tables
   WHERE table_schema = 'public' ORDER BY table_name`,
);
console.log(`schema applied: ${tables.map((t) => t.table_name).join(", ")}`);
await getPool().end();
