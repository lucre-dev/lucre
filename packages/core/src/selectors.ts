import type {
  ExposureBucket,
  HoldingRow,
  ManualPosition,
  PerpPositionRisk,
  PerpRadarView,
  PortfolioView,
  VenueFill,
  VenueId,
  VenuePosition,
  VenueSummary,
} from "@lucre/types";
import { resolveEntity, THEME_LABELS, VENUE_LABELS } from "./entities.js";
import type { PortfolioState } from "./reducer.js";

export interface SelectOptions {
  includePaper?: boolean;
  now?: string;
}

function manualToVenuePosition(m: ManualPosition): VenuePosition {
  const entity = resolveEntity(m.entityId || m.symbol, {
    name: m.name,
    theme: m.theme,
    geo: m.geo,
  });
  const notionalUsd = m.quantity * m.markPrice;
  const costBasisUsd = m.quantity * m.entryPrice;
  const unrealizedPnlUsd = notionalUsd - costBasisUsd;
  const unrealizedPnlPct =
    costBasisUsd > 0 ? (unrealizedPnlUsd / costBasisUsd) * 100 : 0;
  return {
    venue: "manual",
    symbol: m.symbol,
    entityId: entity.entityId,
    name: m.name || entity.name,
    kind: "spot",
    side: "long",
    quantity: m.quantity,
    entryPrice: m.entryPrice,
    markPrice: m.markPrice,
    notionalUsd,
    costBasisUsd,
    unrealizedPnlUsd,
    unrealizedPnlPct,
    realizedPnlUsd: 0,
    theme: m.theme ?? entity.theme,
    geo: m.geo ?? entity.geo,
  };
}

export function selectPortfolioView(
  state: PortfolioState,
  opts: SelectOptions = {},
): PortfolioView {
  const includePaper = opts.includePaper ?? false;
  const generatedAt = opts.now ?? new Date().toISOString();

  const venues: VenueSummary[] = [];
  const activePositions: VenuePosition[] = [];
  const fills: VenueFill[] = [];

  let liveNetWorthUsd = 0;
  let liveCashUsd = 0;
  let liveNotionalUsd = 0;
  let liveUnrealizedPnlUsd = 0;
  let paperEquityUsd = 0;
  let paperCashUsd = 0;

  const venueOrder: VenueId[] = ["exotic", "alpaca_live", "manual", "alpaca_paper"];

  for (const venueId of venueOrder) {
    if (venueId === "manual") {
      const manualList = Object.values(state.manualPositions);
      if (manualList.length === 0) continue;
      const positions = manualList.map(manualToVenuePosition);
      const equityUsd = positions.reduce((s, p) => s + p.notionalUsd, 0);
      const unrealizedPnlUsd = positions.reduce((s, p) => s + p.unrealizedPnlUsd, 0);
      const latestTs = manualList
        .map((m) => m.updatedAt)
        .sort()
        .at(-1) ?? generatedAt;
      venues.push({
        venue: "manual",
        label: VENUE_LABELS.manual ?? "Manual",
        isLive: true,
        accountRef: "local",
        syncedAt: latestTs,
        equityUsd,
        cashUsd: 0,
        withdrawableCashUsd: 0,
        netDepositsUsd: null,
        unrealizedPnlUsd,
        positionCount: positions.length,
        notionalUsd: equityUsd,
      });
      liveNetWorthUsd += equityUsd;
      liveNotionalUsd += equityUsd;
      liveUnrealizedPnlUsd += unrealizedPnlUsd;
      activePositions.push(...positions);
      continue;
    }

    const snap = state.snapshots[venueId];
    if (!snap) continue;

    const isLive = venueId !== "alpaca_paper";
    const notionalUsd = snap.positions.reduce((s, p) => s + p.notionalUsd, 0);

    venues.push({
      venue: venueId,
      label: VENUE_LABELS[venueId] ?? venueId,
      isLive,
      accountRef: snap.accountRef,
      syncedAt: snap.syncedAt,
      equityUsd: snap.equityUsd,
      cashUsd: snap.cashUsd,
      withdrawableCashUsd: snap.withdrawableCashUsd,
      netDepositsUsd: snap.netDepositsUsd,
      unrealizedPnlUsd: snap.unrealizedPnlUsd,
      positionCount: snap.positions.length,
      notionalUsd,
    });

    if (isLive) {
      liveNetWorthUsd += snap.equityUsd;
      liveCashUsd += snap.cashUsd;
      liveNotionalUsd += notionalUsd;
      liveUnrealizedPnlUsd += snap.unrealizedPnlUsd;
      activePositions.push(...snap.positions);
      fills.push(...snap.recentFills);
    } else {
      paperEquityUsd += snap.equityUsd;
      paperCashUsd += snap.cashUsd;
      if (includePaper) {
        activePositions.push(...snap.positions);
        fills.push(...snap.recentFills);
      }
    }
  }

  // Group positions by canonical entityId
  const byEntity = new Map<string, VenuePosition[]>();
  for (const pos of activePositions) {
    const entity = resolveEntity(pos.entityId || pos.symbol, {
      name: pos.name,
      theme: pos.theme,
      geo: pos.geo,
    });
    const list = byEntity.get(entity.entityId) ?? [];
    list.push({
      ...pos,
      entityId: entity.entityId,
      theme: pos.theme ?? entity.theme,
      geo: pos.geo ?? entity.geo,
    });
    byEntity.set(entity.entityId, list);
  }

  const denominator = includePaper
    ? liveNetWorthUsd + paperEquityUsd
    : liveNetWorthUsd;

  const holdings: HoldingRow[] = [];
  for (const [entityId, legs] of byEntity.entries()) {
    const first = legs[0]!;
    const meta = resolveEntity(entityId, {
      name: first.name,
      theme: first.theme,
      geo: first.geo,
    });
    const totalNotionalUsd = legs.reduce((s, l) => s + l.notionalUsd, 0);
    const totalCostBasisUsd = legs.reduce((s, l) => s + l.costBasisUsd, 0);
    const totalUnrealizedPnlUsd = legs.reduce((s, l) => s + l.unrealizedPnlUsd, 0);
    const unrealizedPnlPct =
      totalCostBasisUsd > 0 ? (totalUnrealizedPnlUsd / totalCostBasisUsd) * 100 : 0;
    const weightPct = denominator > 0 ? (totalNotionalUsd / denominator) * 100 : 0;

    holdings.push({
      entityId,
      name: meta.name,
      theme: first.theme ?? meta.theme,
      geo: first.geo ?? meta.geo,
      venues: Array.from(new Set(legs.map((l) => l.venue))),
      kinds: Array.from(new Set(legs.map((l) => l.kind))),
      totalNotionalUsd,
      totalCostBasisUsd,
      totalUnrealizedPnlUsd,
      unrealizedPnlPct,
      weightPct,
      legs,
      thesis: state.theses[entityId] ?? null,
    });
  }
  holdings.sort((a, b) => b.totalNotionalUsd - a.totalNotionalUsd);

  // Exposure by Theme (notional exposure across positions)
  const totalExposureNotional = activePositions.reduce(
    (s, p) => s + p.notionalUsd,
    0,
  );
  const themeMap = new Map<string, { valueUsd: number; count: number }>();
  const geoMap = new Map<string, { valueUsd: number; count: number }>();
  for (const h of holdings) {
    const t = themeMap.get(h.theme) ?? { valueUsd: 0, count: 0 };
    t.valueUsd += h.totalNotionalUsd;
    t.count += 1;
    themeMap.set(h.theme, t);

    const g = geoMap.get(h.geo) ?? { valueUsd: 0, count: 0 };
    g.valueUsd += h.totalNotionalUsd;
    g.count += 1;
    geoMap.set(h.geo, g);
  }

  const toBuckets = (
    map: Map<string, { valueUsd: number; count: number }>,
    denom: number,
    labels?: Record<string, string>,
  ): ExposureBucket[] =>
    Array.from(map.entries())
      .map(([key, v]) => ({
        key,
        label: labels?.[key] ?? key,
        valueUsd: v.valueUsd,
        weightPct: denom > 0 ? (v.valueUsd / denom) * 100 : 0,
        positionCount: v.count,
      }))
      .sort((a, b) => b.valueUsd - a.valueUsd);

  const byTheme = toBuckets(themeMap, totalExposureNotional, THEME_LABELS);
  const byGeo = toBuckets(geoMap, totalExposureNotional);

  const relevantVenues = includePaper ? venues : venues.filter((v) => v.isLive);
  const venueDenom = relevantVenues.reduce((s, v) => s + v.equityUsd, 0);
  const byVenue: ExposureBucket[] = relevantVenues
    .map((v) => ({
      key: v.venue,
      label: v.label,
      valueUsd: v.equityUsd,
      weightPct: venueDenom > 0 ? (v.equityUsd / venueDenom) * 100 : 0,
      positionCount: v.positionCount,
    }))
    .sort((a, b) => b.valueUsd - a.valueUsd);

  // Perp Risk Radar (Exotic)
  const exoticSnap = state.snapshots.exotic;
  let perpRadar: PerpRadarView | null = null;
  if (exoticSnap) {
    const perpRisks: PerpPositionRisk[] = exoticSnap.positions
      .filter((p) => p.kind === "perp" && p.perp)
      .map((p) => {
        const perp = p.perp!;
        let liqDistancePct: number | null = null;
        if (perp.liquidationPrice > 0 && p.markPrice > 0) {
          liqDistancePct =
            p.side === "long"
              ? ((p.markPrice - perp.liquidationPrice) / p.markPrice) * 100
              : ((perp.liquidationPrice - p.markPrice) / p.markPrice) * 100;
        }
        const estDailyCarryUsd =
          (p.notionalUsd * (perp.fundingCarryAprPct / 100)) / 365;
        return {
          venue: p.venue,
          symbol: p.symbol,
          entityId: p.entityId,
          name: p.name,
          side: p.side,
          quantity: p.quantity,
          entryPrice: p.entryPrice,
          markPrice: p.markPrice,
          notionalUsd: p.notionalUsd,
          marginUsd: perp.marginUsd,
          unrealizedPnlUsd: p.unrealizedPnlUsd,
          unrealizedPnlPct: p.unrealizedPnlPct,
          liquidationPrice: perp.liquidationPrice,
          liqDistancePct,
          fundingRate8h: perp.fundingRate8h,
          fundingCarryAprPct: perp.fundingCarryAprPct,
          netFundingUsd: perp.netFundingUsd,
          estDailyCarryUsd,
        };
      });

    const totalNotionalUsd = perpRisks.reduce((s, p) => s + p.notionalUsd, 0);
    const effectiveLeverage =
      exoticSnap.equityUsd > 0 ? totalNotionalUsd / exoticSnap.equityUsd : 0;
    const netFundingUsd = perpRisks.reduce((s, p) => s + p.netFundingUsd, 0);
    const estDailyCarryUsd = perpRisks.reduce((s, p) => s + p.estDailyCarryUsd, 0);
    const weightedCarryAprPct =
      totalNotionalUsd > 0
        ? perpRisks.reduce(
            (s, p) => s + p.notionalUsd * p.fundingCarryAprPct,
            0,
          ) / totalNotionalUsd
        : 0;

    perpRadar = {
      accountEquityUsd: exoticSnap.equityUsd,
      cashUsd: exoticSnap.cashUsd,
      withdrawableCashUsd: exoticSnap.withdrawableCashUsd,
      netDepositsUsd: exoticSnap.netDepositsUsd,
      totalNotionalUsd,
      effectiveLeverage,
      netFundingUsd,
      estDailyCarryUsd,
      weightedCarryAprPct,
      positions: perpRisks,
    };
  }

  fills.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    generatedAt,
    includePaper,
    chainHead: state.chainHead,
    eventCount: state.eventCount,
    totals: {
      liveNetWorthUsd,
      liveCashUsd,
      liveNotionalUsd,
      liveUnrealizedPnlUsd,
      paperEquityUsd,
      paperCashUsd,
    },
    venues,
    holdings,
    byTheme,
    byGeo,
    byVenue,
    perpRadar,
    recentFills: fills.slice(0, 50),
    history: state.history,
    theses: Object.values(state.theses).sort((a, b) =>
      a.entityId.localeCompare(b.entityId),
    ),
  };
}
