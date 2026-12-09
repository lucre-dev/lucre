import type {
  ExoticMarketSummary,
  VenueFill,
  VenuePosition,
  VenueSnapshot,
} from "@lucre/types";
import { resolveEntity } from "@lucre/core";

export const EXOTIC_BASE_URL = "https://brahma.pod.network/v1";

const E18 = 10n ** 18n;

export function parseFixed18(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const s = raw.trim();
  if (!s) return 0;

  // Handle decimal floating-point strings directly if they contain a dot
  if (s.includes(".") && !s.startsWith("0x") && !s.startsWith("-0x")) {
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  const negative = s.startsWith("-");
  const magStr = negative ? s.slice(1) : s;
  const big = BigInt(magStr);
  const whole = big / E18;
  const frac = big % E18;
  const val = Number(whole) + Number(frac) / 1e18;
  return negative ? -val : val;
}

interface RawMarket {
  status: string;
  id: string;
  name: string;
  base_token_symbol: string;
  quote_token_symbol: string;
  base_token_name: string;
  market_type: string;
  max_leverage: number;
}

interface RawMarketStat {
  orderbook_id: string;
  last_clearing_price?: string;
  volume_24h?: string;
  price_change_24h?: number;
  oracle_price?: string;
  mark_price?: string;
  funding_rate?: string;
  open_interest?: string;
}

interface RawBalances {
  cash?: string;
  withdrawable_cash?: string;
  net_deposits?: string;
  timestamp?: number;
}

interface RawPosition {
  kind: string;
  orderbook_id: string;
  base_symbol: string;
  quote_symbol: string;
  side: "long" | "short";
  size: string;
  notional: string;
  entry_price: string;
  mark_price: string;
  margin: string;
  leverage: string;
  funding_accrued: string;
  cost_basis: string;
  liquidation_price: string;
  unrealized_pnl: string;
  realized_pnl: string;
}

interface RawFill {
  orderbook_id: string;
  order_id: string;
  base_amount: string;
  quote_amount: string;
  fee: string;
  price: string;
  timestamp: number;
  side?: string;
}

async function fetchJson<T>(url: string, fetchImpl: typeof fetch): Promise<T> {
  const res = await fetchImpl(url, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Exotic API ${res.status} on ${url}: ${body.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export function formatShortAddress(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export async function fetchExoticMarkets(opts?: {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<ExoticMarketSummary[]> {
  const baseUrl = (opts?.baseUrl ?? EXOTIC_BASE_URL).replace(/\/$/, "");
  const fetchImpl = opts?.fetchImpl ?? fetch;

  const [markets, statsResp] = await Promise.all([
    fetchJson<RawMarket[]>(`${baseUrl}/clob/markets`, fetchImpl),
    fetchJson<{ markets: RawMarketStat[] }>(
      `${baseUrl}/clob/markets/stats`,
      fetchImpl,
    ),
  ]);

  const statById = new Map<string, RawMarketStat>();
  for (const s of statsResp.markets ?? []) {
    statById.set(s.orderbook_id.toLowerCase(), s);
  }

  return markets
    .filter((m) => m.status === "active")
    .map((m) => {
      const stat = statById.get(m.id.toLowerCase());
      const entity = resolveEntity(m.base_token_symbol, {
        name: m.base_token_name,
      });
      const fundingRate8h = parseFixed18(stat?.funding_rate);
      return {
        orderbookId: m.id,
        name: m.name,
        baseSymbol: m.base_token_symbol,
        baseName: m.base_token_name,
        entityId: entity.entityId,
        theme: entity.theme,
        geo: entity.geo,
        markPrice: parseFixed18(stat?.mark_price ?? stat?.last_clearing_price),
        oraclePrice: parseFixed18(stat?.oracle_price),
        change24hPct: (stat?.price_change_24h ?? 0) / 100,
        volume24hUsd: parseFixed18(stat?.volume_24h),
        openInterestUsd: parseFixed18(stat?.open_interest),
        maxLeverage: m.max_leverage ?? 1,
        fundingRate8h,
        longCarryAprPct: -fundingRate8h * 3 * 365 * 100,
      };
    });
}

export async function fetchExoticSnapshot(
  address: string,
  opts?: { baseUrl?: string; fetchImpl?: typeof fetch; now?: string },
): Promise<VenueSnapshot> {
  const cleanAddr = address.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(cleanAddr)) {
    throw new Error(`Invalid Exotic EVM address: ${address}`);
  }
  const baseUrl = (opts?.baseUrl ?? EXOTIC_BASE_URL).replace(/\/$/, "");
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const syncedAt = opts?.now ?? new Date().toISOString();

  const [markets, statsResp, balancesResp, positionsResp, fillsResp] =
    await Promise.all([
      fetchJson<RawMarket[]>(`${baseUrl}/clob/markets`, fetchImpl),
      fetchJson<{ markets: RawMarketStat[] }>(
        `${baseUrl}/clob/markets/stats`,
        fetchImpl,
      ),
      fetchJson<RawBalances>(`${baseUrl}/clob/balances/${cleanAddr}`, fetchImpl),
      fetchJson<{ positions: RawPosition[] }>(
        `${baseUrl}/clob/positions/${cleanAddr}`,
        fetchImpl,
      ),
      fetchJson<{ fills: RawFill[] }>(
        `${baseUrl}/clob/fills/${cleanAddr}`,
        fetchImpl,
      ),
    ]);

  const marketById = new Map<string, RawMarket>();
  for (const m of markets) marketById.set(m.id.toLowerCase(), m);

  const statById = new Map<string, RawMarketStat>();
  for (const s of statsResp.markets ?? []) {
    statById.set(s.orderbook_id.toLowerCase(), s);
  }

  const positions: VenuePosition[] = (positionsResp.positions ?? []).map((p) => {
    const market = marketById.get(p.orderbook_id.toLowerCase());
    const stat = statById.get(p.orderbook_id.toLowerCase());
    const symbol = market?.name ?? `${p.base_symbol}/${p.quote_symbol}`;
    const entity = resolveEntity(p.base_symbol, {
      name: market?.base_token_name ?? p.base_symbol,
    });

    const quantity = parseFixed18(p.size);
    const entryPrice = parseFixed18(p.entry_price);
    const markPrice = parseFixed18(p.mark_price);
    const notionalUsd = parseFixed18(p.notional);
    const costBasisUsd = parseFixed18(p.cost_basis);
    const unrealizedPnlUsd = parseFixed18(p.unrealized_pnl);
    const realizedPnlUsd = parseFixed18(p.realized_pnl);
    const marginUsd = parseFixed18(p.margin);
    const leverage = parseFixed18(p.leverage);
    const liquidationPrice = parseFixed18(p.liquidation_price);
    const fundingRate8h = parseFixed18(stat?.funding_rate);

    // Pod CLOB sign convention: positive funding_accrued = trader paid; negative = trader earned.
    const rawFundingAccrued = parseFixed18(p.funding_accrued);
    const netFundingUsd = -rawFundingAccrued;
    const fundingCarryAprPct =
      p.side === "long"
        ? -fundingRate8h * 3 * 365 * 100
        : fundingRate8h * 3 * 365 * 100;

    const unrealizedPnlPct =
      costBasisUsd > 0 ? (unrealizedPnlUsd / costBasisUsd) * 100 : 0;

    return {
      venue: "exotic",
      symbol,
      entityId: entity.entityId,
      name: entity.name,
      kind: p.kind === "perp" ? "perp" : "spot",
      side: p.side,
      quantity,
      entryPrice,
      markPrice,
      notionalUsd,
      costBasisUsd,
      unrealizedPnlUsd,
      unrealizedPnlPct,
      realizedPnlUsd,
      theme: entity.theme,
      geo: entity.geo,
      perp: {
        orderbookId: p.orderbook_id,
        marginUsd,
        leverage,
        liquidationPrice,
        fundingRate8h,
        fundingCarryAprPct,
        netFundingUsd,
      },
    };
  });

  const cashUsd = parseFixed18(balancesResp.cash);
  const withdrawableCashUsd = parseFixed18(balancesResp.withdrawable_cash);
  const netDepositsUsd =
    balancesResp.net_deposits !== undefined
      ? parseFixed18(balancesResp.net_deposits)
      : null;
  const unrealizedPnlUsd = positions.reduce(
    (s, p) => s + p.unrealizedPnlUsd,
    0,
  );
  const equityUsd = cashUsd + unrealizedPnlUsd;

  const recentFills: VenueFill[] = (fillsResp.fills ?? []).map((f) => {
    const market = marketById.get(f.orderbook_id.toLowerCase());
    const baseSym = market?.base_token_symbol ?? f.orderbook_id.slice(0, 10);
    const entity = resolveEntity(baseSym);
    const quantity = parseFixed18(f.base_amount);
    const notionalUsd = parseFixed18(f.quote_amount);
    const price = parseFixed18(f.price);
    const feeUsd = parseFixed18(f.fee);
    const tsMs = Math.floor(f.timestamp / 1000);
    return {
      id: f.order_id,
      venue: "exotic",
      symbol: market?.name ?? `${baseSym}/USD`,
      entityId: entity.entityId,
      side: f.side === "sell" ? "sell" : "buy",
      quantity,
      price,
      notionalUsd,
      feeUsd,
      timestamp: new Date(tsMs).toISOString(),
    };
  });

  return {
    venue: "exotic",
    accountRef: formatShortAddress(cleanAddr),
    syncedAt,
    equityUsd,
    cashUsd,
    withdrawableCashUsd,
    netDepositsUsd,
    buyingPowerUsd: withdrawableCashUsd,
    unrealizedPnlUsd,
    positions,
    recentFills,
  };
}
