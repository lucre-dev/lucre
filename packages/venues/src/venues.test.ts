import { describe, expect, it } from "vitest";
import { fetchExoticSnapshot, parseFixed18 } from "./exotic.js";

describe("@lucre/venues", () => {
  it("parses decimal and hex 1e18 fixed-point numbers accurately", () => {
    expect(parseFixed18("242535894047331000000")).toBeCloseTo(242.535894, 6);
    expect(parseFixed18("0x2943e3f6d87184bc0")).toBeCloseTo(47.575533, 4);
    expect(parseFixed18("-524466746761000000")).toBeCloseTo(-0.524467, 6);
    expect(parseFixed18("0x0")).toBe(0);
    expect(parseFixed18("100000000000000")).toBeCloseTo(0.0001, 8);
  });

  it("maps Exotic REST responses into a canonical VenueSnapshot with trader-perspective carry", async () => {
    const mockFetch = (async (input: string | URL) => {
      const url = String(input);
      let body: unknown = {};
      if (url.endsWith("/clob/markets")) {
        body = [
          {
            status: "active",
            id: "0x0a",
            name: "Unitree/USD",
            base_token_symbol: "Unitree",
            quote_token_symbol: "USD",
            base_token_name: "Unitree Perpetual",
            market_type: "perp",
            max_leverage: 4,
          },
        ];
      } else if (url.endsWith("/clob/markets/stats")) {
        body = {
          markets: [
            {
              orderbook_id: "0x0a",
              mark_price: "106000000000000000000",
              funding_rate: "-185000000000000",
            },
          ],
        };
      } else if (url.includes("/clob/balances/")) {
        body = {
          cash: "242535894047331000000",
          withdrawable_cash: "190000000000000000000",
          net_deposits: "242526828000000000000",
        };
      } else if (url.includes("/clob/positions/")) {
        body = {
          positions: [
            {
              kind: "perp",
              orderbook_id: "0x0a",
              base_symbol: "Unitree",
              quote_symbol: "USD",
              side: "long",
              size: "1000000000000000000",
              notional: "106000000000000000000",
              entry_price: "108200000000000000000",
              mark_price: "106000000000000000000",
              margin: "27050000000000000000",
              leverage: "3918000000000000000",
              funding_accrued: "-10740843712000000",
              cost_basis: "108200000000000000000",
              liquidation_price: "0x0",
              unrealized_pnl: "-2200000000000000000",
              realized_pnl: "0",
            },
          ],
        };
      } else if (url.includes("/clob/fills/")) {
        body = { fills: [] };
      }
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;

    const snap = await fetchExoticSnapshot(
      "0x0C959BA0B71DA4A6C2663105cC87363ab251ec8A",
      { fetchImpl: mockFetch, now: "2026-12-09T04:00:00.000Z" },
    );

    expect(snap.venue).toBe("exotic");
    expect(snap.equityUsd).toBeCloseTo(240.335894, 4);
    expect(snap.positions).toHaveLength(1);
    const pos = snap.positions[0]!;
    expect(pos.entityId).toBe("UNITREE");
    expect(pos.perp?.fundingCarryAprPct).toBeCloseTo(20.2575, 2);
    expect(pos.perp?.netFundingUsd).toBeCloseTo(0.010741, 5);
  });
});
