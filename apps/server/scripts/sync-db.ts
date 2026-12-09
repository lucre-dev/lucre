import { loadTokenStore, readConfig } from "@lucre/ledger";
import { getPool } from "../src/db.js";
import { syncAllVenuesToDb } from "../src/sync.js";

await loadTokenStore();
const cfg = await readConfig();
if (!process.env.EXOTIC_WALLET && cfg.exoticWallet) {
  process.env.EXOTIC_WALLET = cfg.exoticWallet;
}

const results = await syncAllVenuesToDb();
for (const r of results) {
  if (r.skipped) {
    console.log(`skip  ${r.venue}: ${r.reason}`);
  } else if (!r.ok) {
    console.error(`err   ${r.venue}: ${r.reason}`);
  } else if (r.snapshot) {
    console.log(
      `ok    ${r.venue}: $${r.snapshot.equityUsd.toFixed(2)} (${r.snapshot.positions.length} pos)`,
    );
  }
}

await getPool().end();
