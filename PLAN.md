# lucre — Build Plan (v1)

**lucre (`lucre.dev`)** is Ali's unified personal investment tracker & operating system.

Previous autonomous Alpaca-only bot prototype (Jul 10, 2026) is preserved intact at git tag `archive/autonomous-bot-v0`.

## Day-1 Venues (v1)

| Venue | Asset Universe | Connection | Role |
| --- | --- | --- | --- |
| **Alpaca** (Live + Paper) | US equities, ETFs, ADRs (e.g. `NVDA`, `MPNGY`, `SPY`, `QQQ`) | Static API keys (`~/.tokens`) → Trading API v2 REST | Regulated spot equities & cash |
| **Exotic** (Pod Network) | Non-US & pre-IPO AI, robotics, and semiconductor perps (`Unitree`, `Z.ai`, `SK Hynix`, `OpenAI`, `MiniMax`, etc.) | Zero-auth public REST (`https://brahma.pod.network/v1`) keyed by `0x` wallet address | Frontier hardware/AI perpetuals |
| **Manual** (optional) | Private equity, SAFEs, off-broker cash | Local ledger events (`lucre manual`) | Escape hatch for non-API holdings |

*Robinhood MCP was intentionally excluded from core v1 due to single-use OAuth refresh token rotation and redundant US equity coverage with Alpaca.*

## Architecture

```
lucre/
  packages/types    Zod schemas & TS types: multi-venue events, positions, perps, theses, portfolio views
  packages/core     Pure deterministic engine: SHA-256 hash chain, entity taxonomy, reducer, portfolio & perp risk selectors
  packages/venues   Read-only venue connectors: Exotic (Pod CLOB REST, 1e18 hex/dec math) & Alpaca (Live + Paper REST)
  packages/ledger   Locked, fsync'd append-only JSONL ledger (~/.lucre/ledger.jsonl) + config + ~/.tokens loader
  apps/cli          `lucre` CLI: sync, portfolio, perp, thesis, manual, history, verify, export, serve
  apps/web          `lucre.dev` private personal portfolio cockpit (Vite + React + TS)
```

## Core Invariants

1. **Append-only, hash-chained ledger:** `~/.lucre/ledger.jsonl` records every venue sync, thesis update, and manual holding with SHA-256 tamper-evident chaining (`lucre verify`).
2. **Live vs. Paper never mix:** Alpaca Paper (`$100k` test balance) is tracked and inspectable, never blended into live Net Worth.
3. **Look-through first:** Holdings roll up by canonical company entity, **Theme** (`robotics`, `china_ai`, `frontier_ai`, `semis`, `us_tech`, `macro`, `cash`), and **Geography** (`US`, `China`, `Korea`, `Global`) — not just siloed by broker.
4. **Perp risk is first-class:** Every perpetual tracks notional, margin, effective portfolio leverage, liquidation price & buffer, live 8h funding rate & APR carry/bleed, and net accrued funding.
5. **Private by default:** `lucre.dev` is a personal cockpit behind a minimal private gate. No public API platform bloat before real daily use.

## Milestones

- **M1 — Ledger, Connectors & CLI:** `@lucre/types`, `@lucre/core`, `@lucre/venues`, `@lucre/ledger`, `@lucre/cli` verified live against Exotic (`0x0C95...ec8A`) and Alpaca.
- **M2 — `lucre.dev` Private Portfolio Cockpit:** `@lucre/web` with live cockpit, positions + inline theses, Perp Risk Radar, Theme & Geography look-through exposure, sync history, and local API server (`lucre serve`).
- **M3 — Live Alpaca & Deployment:** Drop `ALPACA_LIVE_KEY_ID` / `ALPACA_LIVE_SECRET_KEY` into `~/.tokens` once ACH settles; deploy `lucre.dev` private cockpit with passkey/passcode gate and scheduled snapshot sync.
