#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { ConvictionSchema, GeographySchema, ThemeSchema } from "@lucre/types";
import { reduceEvents, resolveEntity, selectPortfolioView } from "@lucre/core";
import {
  JsonlLedger,
  ledgerPath,
  loadTokenStore,
  readConfig,
  writeConfig,
} from "@lucre/ledger";
import { fetchExoticMarkets } from "@lucre/venues";
import {
  bar,
  c,
  fmtPct,
  fmtSignedPct,
  fmtSignedUsd,
  fmtUsd,
  pad,
} from "./format.js";
import { syncAllVenues } from "./sync.js";
import { startCockpitServer } from "./server.js";

function parseFlag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function hasFlag(args: string[], name: string): boolean {
  return args.includes(name);
}

function printHelp(): void {
  console.log(`
${c.bold("lucre")} — personal investment tracker & cockpit (Alpaca + Exotic)

${c.dim("USAGE")}
  lucre [portfolio] [--paper] [--json]   Show unified portfolio cockpit
  lucre sync [--no-paper]                Sync live balances & positions into ~/.lucre/ledger.jsonl
  lucre perp [--markets]                 Perp Risk Radar (+ live Exotic market board)
  lucre thesis set <entity> "<why>" [--exit "<rule>"] [--conviction high|medium|low] [--horizon "2y"]
  lucre thesis rm <entity>               Remove thesis
  lucre thesis ls                        List all theses
  lucre manual set <sym> <qty> <price> [--entry <p>] [--name "<n>"] [--theme <t>] [--geo <g>]
  lucre manual rm <sym>                  Remove manual holding
  lucre config set-exotic <0x...>        Save your Exotic wallet address
  lucre config show                      Show current config & credential status
  lucre history                          Show equity snapshots over time
  lucre verify                           Verify SHA-256 hash chain of ~/.lucre/ledger.jsonl
  lucre export [--out <file>] [--paper]  Export portfolio JSON snapshot
  lucre serve [--port 4321]              Serve lucre.dev cockpit locally backed by your ledger
`);
}

async function cmdSync(args: string[]): Promise<void> {
  const includePaper = !hasFlag(args, "--no-paper");
  const results = await syncAllVenues({ includePaper });

  console.log(c.bold("\nSync results"));
  for (const r of results) {
    if (r.skipped) {
      console.log(`  ${c.dim("○")} ${pad(r.venue, 14)} ${c.dim(r.reason ?? "skipped")}`);
    } else if (!r.ok) {
      console.log(`  ${c.red("✗")} ${pad(r.venue, 14)} ${c.red(r.reason ?? "failed")}`);
    } else if (r.snapshot) {
      const s = r.snapshot;
      console.log(
        `  ${c.green("✓")} ${pad(r.venue, 14)} ${pad(fmtUsd(s.equityUsd), 12, true)}  cash ${fmtUsd(s.cashUsd)}  ${s.positions.length} pos  (${s.accountRef})`,
      );
    }
  }
  console.log("");
}

async function cmdPortfolio(args: string[]): Promise<void> {
  const includePaper = hasFlag(args, "--paper");
  const asJson = hasFlag(args, "--json");
  const ledger = new JsonlLedger();
  const events = await ledger.readAll();
  const view = selectPortfolioView(reduceEvents(events), { includePaper });

  if (asJson) {
    console.log(JSON.stringify(view, null, 2));
    return;
  }

  if (view.venues.length === 0) {
    console.log(
      c.yellow(
        "\nNo venue snapshots recorded yet. Run `lucre config set-exotic 0x...` and `lucre sync`.\n",
      ),
    );
    return;
  }

  console.log(
    `\n${c.bold("LUCRE COCKPIT")}  ${c.dim(`events:${view.eventCount} · head:${view.chainHead?.slice(0, 10) ?? "none"}`)}`,
  );
  console.log(c.dim("─".repeat(78)));

  console.log(
    `  ${c.dim("LIVE NET WORTH")}   ${c.bold(fmtUsd(view.totals.liveNetWorthUsd))}   ` +
      `${c.dim("CASH")} ${fmtUsd(view.totals.liveCashUsd)}   ` +
      `${c.dim("NOTIONAL")} ${fmtUsd(view.totals.liveNotionalUsd)}   ` +
      `${c.dim("UNREALIZED")} ${fmtSignedUsd(view.totals.liveUnrealizedPnlUsd)}`,
  );
  if (view.totals.paperEquityUsd > 0) {
    console.log(
      `  ${c.dim("ALPACA PAPER")}     ${c.dim(fmtUsd(view.totals.paperEquityUsd))} ${c.dim("(isolated from live net worth; pass --paper to include)")}`,
    );
  }

  console.log(`\n${c.bold("VENUES")}`);
  for (const v of view.venues) {
    const tag = v.isLive ? c.green("LIVE ") : c.dim("PAPER");
    console.log(
      `  ${tag}  ${pad(v.label, 16)} ${pad(fmtUsd(v.equityUsd), 12, true)}  ` +
        `${c.dim("cash")} ${pad(fmtUsd(v.cashUsd), 11, true)}  ` +
        `${c.dim("pos")} ${pad(String(v.positionCount), 2, true)}  ` +
        `${c.dim(v.accountRef)}  ${c.dim(v.syncedAt.slice(0, 19).replace("T", " "))}`,
    );
  }

  if (view.holdings.length > 0) {
    console.log(`\n${c.bold("HOLDINGS")}`);
    console.log(
      c.dim(
        `  ${pad("ENTITY", 14)} ${pad("THEME", 12)} ${pad("GEO", 7)} ${pad("NOTIONAL", 11, true)} ${pad("WEIGHT", 8, true)} ${pad("U-PNL", 12, true)} ${pad("PNL %", 9, true)}  VENUES`,
      ),
    );
    for (const h of view.holdings) {
      const venuesStr = h.venues.join(",");
      console.log(
        `  ${pad(c.bold(h.entityId), 14)} ${pad(h.theme, 12)} ${pad(h.geo, 7)} ` +
          `${pad(fmtUsd(h.totalNotionalUsd), 11, true)} ${pad(`${h.weightPct.toFixed(1)}%`, 8, true)} ` +
          `${pad(fmtSignedUsd(h.totalUnrealizedPnlUsd), 12, true)} ${pad(fmtSignedPct(h.unrealizedPnlPct), 9, true)}  ${c.dim(venuesStr)}`,
      );
      if (h.thesis) {
        const exitTxt = h.thesis.exitCondition
          ? ` · exit: ${h.thesis.exitCondition}`
          : "";
        console.log(
          `    ${c.dim(`↳ [${h.thesis.conviction}] ${h.thesis.summary}${exitTxt}`)}`,
        );
      }
    }
  }

  if (view.byTheme.length > 0) {
    console.log(`\n${c.bold("LOOK-THROUGH EXPOSURE")}`);
    for (const b of view.byTheme) {
      console.log(
        `  ${pad(b.label, 14)} ${bar(b.weightPct, 18)}  ${pad(`${b.weightPct.toFixed(1)}%`, 6, true)}  ${c.dim(fmtUsd(b.valueUsd))}`,
      );
    }
    console.log("");
    for (const g of view.byGeo) {
      console.log(
        `  ${pad(g.label, 14)} ${bar(g.weightPct, 18)}  ${pad(`${g.weightPct.toFixed(1)}%`, 6, true)}  ${c.dim(fmtUsd(g.valueUsd))}`,
      );
    }
  }

  if (view.perpRadar) {
    const r = view.perpRadar;
    console.log(`\n${c.bold("PERP RISK RADAR (EXOTIC)")}`);
    console.log(
      `  Equity ${c.bold(fmtUsd(r.accountEquityUsd))} · Notional ${fmtUsd(r.totalNotionalUsd)} · ` +
        `Eff. Leverage ${c.bold(`${r.effectiveLeverage.toFixed(2)}×`)} · ` +
        `Withdrawable ${fmtUsd(r.withdrawableCashUsd)} · ` +
        `Carry ${fmtSignedPct(r.weightedCarryAprPct)} APR (${fmtSignedUsd(r.netFundingUsd, 4)} net)`,
    );
    for (const p of r.positions) {
      const liqStr =
        p.liquidationPrice <= 0
          ? c.green("SAFE ($0)")
          : `${fmtUsd(p.liquidationPrice)} (${p.liqDistancePct?.toFixed(1)}%)`;
      console.log(
        `  ${pad(p.symbol, 13)} ${pad(p.side.toUpperCase(), 5)} qty ${pad(p.quantity.toFixed(2), 6, true)} ` +
          `entry ${pad(fmtUsd(p.entryPrice), 9, true)} mark ${pad(fmtUsd(p.markPrice), 9, true)} ` +
          `carry ${pad(fmtSignedPct(p.fundingCarryAprPct, 1), 8, true)} APR  liq ${liqStr}`,
      );
    }
  }

  console.log("");
}

async function cmdPerp(args: string[]): Promise<void> {
  const showMarkets = hasFlag(args, "--markets");
  const ledger = new JsonlLedger();
  const view = selectPortfolioView(reduceEvents(await ledger.readAll()));

  if (view.perpRadar) {
    const r = view.perpRadar;
    console.log(`\n${c.bold("EXOTIC PERP RISK RADAR")}`);
    console.log(c.dim("─".repeat(78)));
    console.log(
      `  Equity: ${c.bold(fmtUsd(r.accountEquityUsd))}   Cash: ${fmtUsd(r.cashUsd)}   Withdrawable: ${fmtUsd(r.withdrawableCashUsd)}   Deposits: ${r.netDepositsUsd !== null ? fmtUsd(r.netDepositsUsd) : "—"}`,
    );
    console.log(
      `  Total Notional: ${fmtUsd(r.totalNotionalUsd)}   Effective Leverage: ${c.bold(`${r.effectiveLeverage.toFixed(2)}×`)}   Weighted Carry: ${fmtSignedPct(r.weightedCarryAprPct)} APR (${fmtSignedUsd(r.estDailyCarryUsd, 4)}/day)`,
    );
    console.log("");
    for (const p of r.positions) {
      const liq =
        p.liquidationPrice <= 0
          ? c.green("SAFE ($0.00)")
          : `${fmtUsd(p.liquidationPrice)} (${p.liqDistancePct?.toFixed(1)}% buffer)`;
      console.log(
        `  ${pad(c.bold(p.symbol), 14)} ${p.side.toUpperCase()} ${p.quantity}  notional ${fmtUsd(p.notionalUsd)}  ` +
          `uPnL ${fmtSignedUsd(p.unrealizedPnlUsd)} (${fmtSignedPct(p.unrealizedPnlPct)})`,
      );
      console.log(
        `    ${c.dim(`entry ${fmtUsd(p.entryPrice)} → mark ${fmtUsd(p.markPrice)} · 8h rate ${fmtPct(p.fundingRate8h * 100, 4)} · trader carry ${fmtPct(p.fundingCarryAprPct, 1)} APR · net funding ${fmtUsd(p.netFundingUsd, 4)} · liq `)}${liq}`,
      );
    }
  } else {
    console.log(c.dim("\nNo Exotic snapshot in ledger yet. Run `lucre sync`.\n"));
  }

  if (showMarkets) {
    const markets = await fetchExoticMarkets();
    markets.sort((a, b) => b.volume24hUsd - a.volume24hUsd);
    console.log(`\n${c.bold(`EXOTIC LIVE MARKETS (${markets.length})`)}`);
    console.log(
      c.dim(
        `  ${pad("MARKET", 18)} ${pad("THEME", 12)} ${pad("GEO", 7)} ${pad("MARK", 10, true)} ${pad("24H", 9, true)} ${pad("LONG CARRY", 12, true)} ${pad("MAX LEV", 8, true)}`,
      ),
    );
    for (const m of markets) {
      console.log(
        `  ${pad(m.name, 18)} ${pad(m.theme, 12)} ${pad(m.geo, 7)} ` +
          `${pad(fmtUsd(m.markPrice), 10, true)} ${pad(fmtSignedPct(m.change24hPct), 9, true)} ` +
          `${pad(fmtSignedPct(m.longCarryAprPct, 1), 12, true)} ${pad(`${m.maxLeverage}×`, 8, true)}`,
      );
    }
  }
  console.log("");
}

async function cmdThesis(args: string[]): Promise<void> {
  const sub = args[0] ?? "ls";
  const ledger = new JsonlLedger();
  const cfg = await readConfig();

  if (sub === "set") {
    const rawEntity = args[1];
    const summary = args[2];
    if (!rawEntity || !summary) {
      console.error('Usage: lucre thesis set <entity> "<summary>" [--exit "<rule>"] [--conviction high|medium|low]');
      process.exit(1);
    }
    const entity = resolveEntity(rawEntity);
    const conviction = ConvictionSchema.catch("medium").parse(
      parseFlag(args, "--conviction") ?? "medium",
    );
    const exitCondition = parseFlag(args, "--exit");
    const horizon = parseFlag(args, "--horizon");
    await ledger.append(
      "THESIS_SET",
      {
        thesis: {
          entityId: entity.entityId,
          summary,
          exitCondition,
          horizon,
          conviction,
          updatedAt: new Date().toISOString(),
        },
      },
      { owner: cfg.owner },
    );
    console.log(`${c.green("✓")} Saved thesis for ${c.bold(entity.entityId)} [${conviction}]`);
    return;
  }

  if (sub === "rm") {
    const rawEntity = args[1];
    if (!rawEntity) {
      console.error("Usage: lucre thesis rm <entity>");
      process.exit(1);
    }
    const entity = resolveEntity(rawEntity);
    await ledger.append(
      "THESIS_REMOVED",
      { entityId: entity.entityId },
      { owner: cfg.owner },
    );
    console.log(`${c.green("✓")} Removed thesis for ${entity.entityId}`);
    return;
  }

  const state = reduceEvents(await ledger.readAll());
  const list = Object.values(state.theses);
  if (list.length === 0) {
    console.log(c.dim("\nNo theses recorded yet.\n"));
    return;
  }
  console.log(`\n${c.bold("THESES")}`);
  for (const t of list) {
    console.log(`  ${c.bold(t.entityId)} ${c.cyan(`[${t.conviction}]`)} ${t.summary}`);
    if (t.exitCondition) console.log(`    ${c.dim(`exit: ${t.exitCondition}`)}`);
  }
  console.log("");
}

async function cmdManual(args: string[]): Promise<void> {
  const sub = args[0];
  const ledger = new JsonlLedger();
  const cfg = await readConfig();

  if (sub === "set") {
    const symbol = args[1];
    const quantity = Number(args[2]);
    const markPrice = Number(args[3]);
    if (!symbol || !(quantity > 0) || !Number.isFinite(markPrice)) {
      console.error("Usage: lucre manual set <symbol> <qty> <markPrice> [--entry <p>] [--name <n>] [--theme <t>] [--geo <g>]");
      process.exit(1);
    }
    const entryPrice = Number(parseFlag(args, "--entry") ?? markPrice);
    const name = parseFlag(args, "--name");
    const themeRaw = parseFlag(args, "--theme");
    const geoRaw = parseFlag(args, "--geo");
    const entity = resolveEntity(symbol, { name });
    await ledger.append(
      "MANUAL_POSITION_SET",
      {
        position: {
          entityId: entity.entityId,
          symbol: symbol.toUpperCase(),
          name: name ?? entity.name,
          quantity,
          entryPrice,
          markPrice,
          theme: themeRaw ? ThemeSchema.parse(themeRaw) : entity.theme,
          geo: geoRaw ? GeographySchema.parse(geoRaw) : entity.geo,
          updatedAt: new Date().toISOString(),
        },
      },
      { owner: cfg.owner },
    );
    console.log(`${c.green("✓")} Recorded manual holding ${c.bold(entity.entityId)} (${quantity} @ ${fmtUsd(markPrice)})`);
    return;
  }

  if (sub === "rm") {
    const symbol = args[1];
    if (!symbol) {
      console.error("Usage: lucre manual rm <symbol>");
      process.exit(1);
    }
    const entity = resolveEntity(symbol);
    await ledger.append(
      "MANUAL_POSITION_REMOVED",
      { entityId: entity.entityId },
      { owner: cfg.owner },
    );
    console.log(`${c.green("✓")} Removed manual holding ${entity.entityId}`);
    return;
  }

  console.error("Usage: lucre manual set|rm ...");
  process.exit(1);
}

async function cmdConfig(args: string[]): Promise<void> {
  await loadTokenStore();
  const sub = args[0] ?? "show";
  if (sub === "set-exotic") {
    const addr = args[1]?.trim();
    if (!addr || !/^0x[a-fA-F0-9]{40}$/.test(addr)) {
      console.error("Usage: lucre config set-exotic <0x40-hex-address>");
      process.exit(1);
    }
    await writeConfig({ exoticWallet: addr });
    console.log(`${c.green("✓")} Saved Exotic wallet ${addr}`);
    return;
  }

  const cfg = await readConfig();
  console.log(`\n${c.bold("LUCRE CONFIG")}`);
  console.log(`  Ledger:        ${ledgerPath()}`);
  console.log(`  Owner:         ${cfg.owner}`);
  console.log(`  Exotic wallet: ${cfg.exoticWallet ?? process.env.EXOTIC_WALLET ?? c.dim("not set")}`);
  console.log(
    `  Alpaca Live:   ${process.env.ALPACA_LIVE_KEY_ID ? c.green("configured") : c.dim("not set in ~/.tokens")}`,
  );
  console.log(
    `  Alpaca Paper:  ${process.env.ALPACA_PAPER_KEY_ID || process.env.APCA_API_KEY_ID ? c.green("configured") : c.dim("not set")}`,
  );
  console.log("");
}

async function cmdHistory(): Promise<void> {
  const ledger = new JsonlLedger();
  const state = reduceEvents(await ledger.readAll());
  if (state.history.length === 0) {
    console.log(c.dim("\nNo sync history yet.\n"));
    return;
  }
  console.log(`\n${c.bold("SYNC HISTORY")}`);
  for (const pt of state.history.slice(-25)) {
    console.log(
      `  ${c.dim(pt.timestamp.slice(0, 19).replace("T", " "))}  ${pad(pt.venue, 14)}  live ${pad(fmtUsd(pt.liveEquityUsd), 12, true)}  paper ${c.dim(fmtUsd(pt.paperEquityUsd))}`,
    );
  }
  console.log("");
}

async function cmdVerify(): Promise<void> {
  const ledger = new JsonlLedger();
  const check = await ledger.verify();
  if (check.ok) {
    console.log(
      `${c.green("✓")} Ledger valid · ${check.count} events · head ${check.head ?? "empty"}`,
    );
  } else {
    console.error(`${c.red("✗")} Ledger integrity error: ${check.error}`);
    process.exit(1);
  }
}

async function cmdExport(args: string[]): Promise<void> {
  const out = parseFlag(args, "--out");
  const includePaper = hasFlag(args, "--paper");
  const ledger = new JsonlLedger();
  const view = selectPortfolioView(reduceEvents(await ledger.readAll()), {
    includePaper,
  });
  const json = `${JSON.stringify(view, null, 2)}\n`;
  if (out) {
    await writeFile(out, json, "utf8");
    console.log(`${c.green("✓")} Exported portfolio snapshot to ${out}`);
  } else {
    process.stdout.write(json);
  }
}

async function main(): Promise<void> {
  const [cmd = "portfolio", ...rest] = process.argv.slice(2);
  switch (cmd) {
    case "help":
    case "-h":
    case "--help":
      printHelp();
      return;
    case "sync":
      await cmdSync(rest);
      return;
    case "portfolio":
    case "status":
      await cmdPortfolio(rest);
      return;
    case "perp":
    case "exotic":
      await cmdPerp(rest);
      return;
    case "thesis":
      await cmdThesis(rest);
      return;
    case "manual":
      await cmdManual(rest);
      return;
    case "config":
      await cmdConfig(rest);
      return;
    case "history":
      await cmdHistory();
      return;
    case "verify":
      await cmdVerify();
      return;
    case "export":
      await cmdExport(rest);
      return;
    case "serve": {
      const port = Number(parseFlag(rest, "--port") ?? "4321");
      await startCockpitServer({ port });
      return;
    }
    default:
      console.error(`Unknown command: ${cmd}`);
      printHelp();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(c.red(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
