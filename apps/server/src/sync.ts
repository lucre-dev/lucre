import type { VenueId, VenueSnapshot } from "@lucre/types";
import {
  fetchAlpacaSnapshot,
  fetchExoticSnapshot,
  resolveAlpacaCredentialsFromEnv,
} from "@lucre/venues";
import { PgLedger } from "./pg-ledger.js";

export interface SyncVenueResult {
  venue: VenueId;
  ok: boolean;
  snapshot?: VenueSnapshot;
  skipped?: boolean;
  reason?: string;
}

const DEFAULT_OWNER = "ali";

export async function syncAllVenuesToDb(
  ledger = new PgLedger(),
): Promise<SyncVenueResult[]> {
  const owner = process.env.LUCRE_OWNER?.trim() || DEFAULT_OWNER;
  const results: SyncVenueResult[] = [];

  const exoticWallet = process.env.EXOTIC_WALLET?.trim();
  if (exoticWallet) {
    try {
      const snapshot = await fetchExoticSnapshot(exoticWallet);
      await ledger.append("VENUE_SYNCED", { snapshot }, { owner });
      results.push({ venue: "exotic", ok: true, snapshot });
    } catch (err) {
      results.push({
        venue: "exotic",
        ok: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    results.push({
      venue: "exotic",
      ok: true,
      skipped: true,
      reason: "EXOTIC_WALLET env var not set",
    });
  }

  const liveCreds = resolveAlpacaCredentialsFromEnv("live");
  if (liveCreds) {
    try {
      const snapshot = await fetchAlpacaSnapshot(liveCreds);
      await ledger.append("VENUE_SYNCED", { snapshot }, { owner });
      results.push({ venue: "alpaca_live", ok: true, snapshot });
    } catch (err) {
      results.push({
        venue: "alpaca_live",
        ok: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    results.push({
      venue: "alpaca_live",
      ok: true,
      skipped: true,
      reason: "ALPACA_LIVE_KEY_ID / ALPACA_LIVE_SECRET_KEY not set",
    });
  }

  const paperCreds = resolveAlpacaCredentialsFromEnv("paper");
  if (paperCreds) {
    try {
      const snapshot = await fetchAlpacaSnapshot(paperCreds);
      await ledger.append("VENUE_SYNCED", { snapshot }, { owner });
      results.push({ venue: "alpaca_paper", ok: true, snapshot });
    } catch (err) {
      results.push({
        venue: "alpaca_paper",
        ok: false,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    results.push({
      venue: "alpaca_paper",
      ok: true,
      skipped: true,
      reason: "ALPACA_PAPER_KEY_ID not set",
    });
  }

  return results;
}

export function startPeriodicSync(ledger = new PgLedger()): void {
  const minutes = Number(process.env.SYNC_INTERVAL_MINUTES ?? "15");
  if (!Number.isFinite(minutes) || minutes <= 0) return;

  let running = false;
  const run = async (label: string) => {
    if (running) return;
    running = true;
    try {
      const res = await syncAllVenuesToDb(ledger);
      const summary = res
        .map((r) => `${r.venue}:${r.skipped ? "skip" : r.ok ? "ok" : "err"}`)
        .join(" ");
      console.log(`[lucre sync:${label}] ${summary}`);
    } catch (err) {
      console.error(`[lucre sync:${label}] failed:`, err);
    } finally {
      running = false;
    }
  };

  setTimeout(() => void run("boot"), 15_000).unref();
  setInterval(() => void run("periodic"), minutes * 60_000).unref();
}
