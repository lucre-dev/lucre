import type { VenueFill, VenuePosition, VenueSnapshot } from "@lucre/types";
import { resolveEntity } from "@lucre/core";

export const ALPACA_LIVE_URL = "https://api.alpaca.markets";
export const ALPACA_PAPER_URL = "https://paper-api.alpaca.markets";

export interface AlpacaCredentials {
  venue: "alpaca_live" | "alpaca_paper";
  keyId: string;
  secretKey: string;
  baseUrl: string;
}

interface RawAlpacaAccount {
  account_number: string;
  status: string;
  cash: string;
  equity: string;
  buying_power: string;
}

interface RawAlpacaPosition {
  symbol: string;
  qty: string;
  side: string;
  market_value: string;
  cost_basis: string;
  avg_entry_price: string;
  current_price: string;
  unrealized_pl: string;
  unrealized_plpc: string;
}

interface RawAlpacaOrder {
  id: string;
  symbol: string;
  side: string;
  filled_qty: string;
  filled_avg_price: string | null;
  filled_at: string | null;
  status: string;
}

export function resolveAlpacaCredentialsFromEnv(
  mode: "live" | "paper",
  env: NodeJS.ProcessEnv = process.env,
): AlpacaCredentials | null {
  if (mode === "live") {
    const keyId = env.ALPACA_LIVE_KEY_ID?.trim();
    const secretKey = env.ALPACA_LIVE_SECRET_KEY?.trim();
    if (!keyId || !secretKey) return null;
    return {
      venue: "alpaca_live",
      keyId,
      secretKey,
      baseUrl: env.ALPACA_LIVE_BASE_URL?.trim() || ALPACA_LIVE_URL,
    };
  }

  const keyId =
    env.ALPACA_PAPER_KEY_ID?.trim() || env.APCA_API_KEY_ID?.trim();
  const secretKey =
    env.ALPACA_PAPER_SECRET_KEY?.trim() || env.APCA_API_SECRET_KEY?.trim();
  if (!keyId || !secretKey) return null;
  return {
    venue: "alpaca_paper",
    keyId,
    secretKey,
    baseUrl:
      env.ALPACA_PAPER_BASE_URL?.trim() ||
      env.ALPACA_BASE_URL?.trim() ||
      ALPACA_PAPER_URL,
  };
}

async function alpacaFetch<T>(
  creds: AlpacaCredentials,
  path: string,
  fetchImpl: typeof fetch,
): Promise<T> {
  const url = `${creds.baseUrl.replace(/\/$/, "")}${path}`;
  const res = await fetchImpl(url, {
    headers: {
      "APCA-API-KEY-ID": creds.keyId,
      "APCA-API-SECRET-KEY": creds.secretKey,
      accept: "application/json",
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Alpaca (${creds.venue}) ${res.status} on ${path}: ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export async function fetchAlpacaSnapshot(
  creds: AlpacaCredentials,
  opts?: { fetchImpl?: typeof fetch; now?: string },
): Promise<VenueSnapshot> {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const syncedAt = opts?.now ?? new Date().toISOString();

  const [account, rawPositions, rawOrders] = await Promise.all([
    alpacaFetch<RawAlpacaAccount>(creds, "/v2/account", fetchImpl),
    alpacaFetch<RawAlpacaPosition[]>(creds, "/v2/positions", fetchImpl),
    alpacaFetch<RawAlpacaOrder[]>(
      creds,
      "/v2/orders?status=closed&limit=25",
      fetchImpl,
    ),
  ]);

  const positions: VenuePosition[] = rawPositions.map((p) => {
    const entity = resolveEntity(p.symbol);
    const quantity = Math.abs(Number(p.qty));
    const entryPrice = Number(p.avg_entry_price);
    const markPrice = Number(p.current_price);
    const notionalUsd = Math.abs(Number(p.market_value));
    const costBasisUsd = Math.abs(Number(p.cost_basis));
    const unrealizedPnlUsd = Number(p.unrealized_pl);
    const unrealizedPnlPct = Number(p.unrealized_plpc) * 100;
    return {
      venue: creds.venue,
      symbol: p.symbol,
      entityId: entity.entityId,
      name: entity.name,
      kind: "spot",
      side: p.side === "short" ? "short" : "long",
      quantity,
      entryPrice,
      markPrice,
      notionalUsd,
      costBasisUsd,
      unrealizedPnlUsd,
      unrealizedPnlPct,
      realizedPnlUsd: 0,
      theme: entity.theme,
      geo: entity.geo,
    };
  });

  const recentFills: VenueFill[] = rawOrders
    .filter((o) => o.status === "filled" && o.filled_at && o.filled_avg_price)
    .map((o) => {
      const entity = resolveEntity(o.symbol);
      const quantity = Number(o.filled_qty);
      const price = Number(o.filled_avg_price);
      return {
        id: o.id,
        venue: creds.venue,
        symbol: o.symbol,
        entityId: entity.entityId,
        side: o.side === "sell" ? "sell" : "buy",
        quantity,
        price,
        notionalUsd: quantity * price,
        feeUsd: 0,
        timestamp: o.filled_at!,
      };
    });

  const cashUsd = Number(account.cash);
  const equityUsd = Number(account.equity);
  const buyingPowerUsd = Number(account.buying_power);
  const unrealizedPnlUsd = positions.reduce(
    (s, p) => s + p.unrealizedPnlUsd,
    0,
  );

  return {
    venue: creds.venue,
    accountRef: account.account_number,
    syncedAt,
    equityUsd,
    cashUsd,
    withdrawableCashUsd: Math.max(0, cashUsd),
    netDepositsUsd: null,
    buyingPowerUsd,
    unrealizedPnlUsd,
    positions,
    recentFills,
  };
}
