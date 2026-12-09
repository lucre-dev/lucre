import { describe, expect, it } from "vitest";
import { SCHEMA_VERSION, type LucreEvent, type LucreEventEnvelope } from "@lucre/types";
import {
  hashEvent,
  reduceEvents,
  resolveEntity,
  selectPortfolioView,
  verifyHashChain,
} from "./index.js";

function makeEvent(
  prevHash: string | null,
  seq: number,
  kind: LucreEvent["kind"],
  payload: unknown,
): LucreEvent {
  const envelope = {
    id: `ev_${seq}`,
    seq,
    createdAt: `2026-12-09T0${seq}:00:00.000Z`,
    schemaVersion: SCHEMA_VERSION,
    kind,
    payload,
  } as LucreEventEnvelope;
  const hash = hashEvent(prevHash, envelope);
  return { ...envelope, prevHash, hash } as LucreEvent;
}

describe("@lucre/core", () => {
  it("verifies valid hash chains and detects tampering", () => {
    const e0 = makeEvent(null, 0, "GENESIS", { owner: "ali" });
    const e1 = makeEvent(e0.hash, 1, "THESIS_SET", {
      thesis: {
        entityId: "UNITREE",
        summary: "Low-cost humanoid robotics leader",
        conviction: "high",
        updatedAt: "2026-12-09T01:00:00.000Z",
      },
    });
    expect(verifyHashChain([e0, e1]).ok).toBe(true);

    const tampered = { ...e1, payload: { thesis: { ...e1.payload.thesis, summary: "tampered" } } } as LucreEvent;
    expect(verifyHashChain([e0, tampered]).ok).toBe(false);
  });

  it("isolates Alpaca paper equity from live Net Worth and computes perp radar", () => {
    const e0 = makeEvent(null, 0, "GENESIS", { owner: "ali" });
    const e1 = makeEvent(e0.hash, 1, "VENUE_SYNCED", {
      snapshot: {
        venue: "exotic",
        accountRef: "0x0C95...ec8A",
        syncedAt: "2026-12-09T01:00:00.000Z",
        equityUsd: 240,
        cashUsd: 242.5,
        withdrawableCashUsd: 190,
        netDepositsUsd: 242.5,
        buyingPowerUsd: null,
        unrealizedPnlUsd: -2.5,
        positions: [
          {
            venue: "exotic",
            symbol: "Unitree/USD",
            entityId: "UNITREE",
            name: "Unitree Robotics",
            kind: "perp",
            side: "long",
            quantity: 1,
            entryPrice: 108.2,
            markPrice: 106.2,
            notionalUsd: 106.2,
            costBasisUsd: 108.2,
            unrealizedPnlUsd: -2.0,
            unrealizedPnlPct: -1.85,
            realizedPnlUsd: 0,
            perp: {
              orderbookId: "0x0a",
              marginUsd: 27.05,
              leverage: 3.9,
              liquidationPrice: 0,
              fundingRate8h: -0.000185,
              fundingCarryAprPct: 20.2575,
              netFundingUsd: 0.0107,
            },
          },
          {
            venue: "exotic",
            symbol: "Z.ai/USD",
            entityId: "ZAI",
            name: "Z.ai (Zhipu AI)",
            kind: "perp",
            side: "long",
            quantity: 1,
            entryPrice: 48.1,
            markPrice: 47.6,
            notionalUsd: 47.6,
            costBasisUsd: 48.1,
            unrealizedPnlUsd: -0.5,
            unrealizedPnlPct: -1.04,
            realizedPnlUsd: 0,
            perp: {
              orderbookId: "0x09",
              marginUsd: 24.05,
              leverage: 1.98,
              liquidationPrice: 0,
              fundingRate8h: 0.0001,
              fundingCarryAprPct: -10.95,
              netFundingUsd: -0.0017,
            },
          },
        ],
        recentFills: [],
      },
    });
    const e2 = makeEvent(e1.hash, 2, "VENUE_SYNCED", {
      snapshot: {
        venue: "alpaca_paper",
        accountRef: "PA3APBLCQX44",
        syncedAt: "2026-12-09T02:00:00.000Z",
        equityUsd: 100000,
        cashUsd: 100000,
        withdrawableCashUsd: 100000,
        netDepositsUsd: null,
        buyingPowerUsd: 400000,
        unrealizedPnlUsd: 0,
        positions: [],
        recentFills: [],
      },
    });
    const e3 = makeEvent(e2.hash, 3, "THESIS_SET", {
      thesis: {
        entityId: "UNITREE",
        summary: "Low-cost humanoid robotics leader",
        exitCondition: "Valuation > 30x rev",
        conviction: "high",
        updatedAt: "2026-12-09T03:00:00.000Z",
      },
    });

    const state = reduceEvents([e0, e1, e2, e3]);
    const view = selectPortfolioView(state);

    expect(view.totals.liveNetWorthUsd).toBe(240);
    expect(view.totals.paperEquityUsd).toBe(100000);
    expect(view.holdings).toHaveLength(2);
    expect(view.holdings[0]!.entityId).toBe("UNITREE");
    expect(view.holdings[0]!.thesis?.conviction).toBe("high");
    expect(view.byGeo.find((g) => g.key === "China")?.weightPct).toBeCloseTo(100, 1);
    expect(view.perpRadar?.effectiveLeverage).toBeCloseTo(153.8 / 240, 3);
    expect(view.perpRadar?.positions[0]!.liqDistancePct).toBeNull();
    expect(view.perpRadar?.netFundingUsd).toBeCloseTo(0.009, 4);
  });

  it("maps cross-venue aliases to the same canonical entity", () => {
    expect(resolveEntity("NVDA").entityId).toBe("NVDA");
    expect(resolveEntity("NVDA/USD").entityId).toBe("NVDA");
    expect(resolveEntity("MPNGY").entityId).toBe("MEITUAN");
    expect(resolveEntity("Z.ai/USD").entityId).toBe("ZAI");
    expect(resolveEntity("SK Hynix/USD").geo).toBe("Korea");
  });
});
