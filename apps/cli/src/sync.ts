import type { VenueId, VenueSnapshot } from "@lucre/types";
import { JsonlLedger, loadTokenStore, readConfig } from "@lucre/ledger";
import {
  fetchAlpacaSnapshot,
  fetchExoticSnapshot,
  resolveAlpacaCredentialsFromEnv,
} from "@lucre/venues";

export interface SyncVenueResult {
  venue: VenueId;
  ok: boolean;
  snapshot?: VenueSnapshot;
  skipped?: boolean;
  reason?: string;
}

export async function syncAllVenues(opts?: {
  home?: string;
  includePaper?: boolean;
}): Promise<SyncVenueResult[]> {
  await loadTokenStore();
  const cfg = await readConfig(opts?.home);
  const ledger = new JsonlLedger(opts?.home);
  const includePaper = opts?.includePaper ?? cfg.syncPaperByDefault ?? true;
  const results: SyncVenueResult[] = [];

  // 1. Exotic (Pod Network)
  const exoticWallet =
    process.env.EXOTIC_WALLET?.trim() || cfg.exoticWallet?.trim();
  if (exoticWallet) {
    try {
      const snapshot = await fetchExoticSnapshot(exoticWallet);
      await ledger.append("VENUE_SYNCED", { snapshot }, { owner: cfg.owner });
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
      reason: "no Exotic wallet configured (run: lucre config set-exotic 0x...)",
    });
  }

  // 2. Alpaca Live
  const liveCreds = resolveAlpacaCredentialsFromEnv("live");
  if (liveCreds) {
    try {
      const snapshot = await fetchAlpacaSnapshot(liveCreds);
      await ledger.append("VENUE_SYNCED", { snapshot }, { owner: cfg.owner });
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
      reason: "ALPACA_LIVE_KEY_ID / ALPACA_LIVE_SECRET_KEY not set in ~/.tokens",
    });
  }

  // 3. Alpaca Paper
  if (includePaper) {
    const paperCreds = resolveAlpacaCredentialsFromEnv("paper");
    if (paperCreds) {
      try {
        const snapshot = await fetchAlpacaSnapshot(paperCreds);
        await ledger.append("VENUE_SYNCED", { snapshot }, { owner: cfg.owner });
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
  }

  return results;
}
