# lucre

Unified personal investment tracker & cockpit across **Alpaca** (US spot equities/ETFs/ADRs) and **Exotic on Pod Network** (non-US & pre-IPO AI/robotics perpetuals).

## Quickstart

```bash
pnpm install
pnpm build
pnpm test

# Configure your Exotic address once (saved to ~/.lucre/config.json)
pnpm lucre config set-exotic 0x0C959BA0B71DA4A6C2663105cC87363ab251ec8A

# Sync live balances & positions from Exotic + Alpaca
pnpm lucre sync

# View unified portfolio cockpit in terminal
pnpm lucre portfolio

# Deep dive on Exotic perp risk & funding carry
pnpm lucre perp

# Attach a thesis to any entity
pnpm lucre thesis set UNITREE "Low-cost humanoid & quadruped robotics leader" --exit "Margin collapse or valuation >30x rev" --conviction high

# Launch local lucre.dev web cockpit (reads/writes ~/.lucre/ledger.jsonl)
pnpm lucre serve
```

## Credentials (`~/.tokens`)

- **Exotic:** No API keys required — public read-only Pod Network REST (`https://brahma.pod.network/v1`), configured via `EXOTIC_WALLET` or `~/.lucre/config.json`.
- **Alpaca Live:** `ALPACA_LIVE_KEY_ID` and `ALPACA_LIVE_SECRET_KEY` in `~/.tokens`.
- **Alpaca Paper (optional):** `ALPACA_PAPER_KEY_ID` and `ALPACA_PAPER_SECRET_KEY` in `~/.tokens` (strictly isolated from live Net Worth).

## Packages

- `packages/types` — Zod schemas for ledger events, venue snapshots, perps, theses, and portfolio views
- `packages/core` — Pure deterministic reducer, entity taxonomy, hash chain, and portfolio/perp selectors
- `packages/venues` — Exotic (Pod CLOB REST) and Alpaca (Trading API v2) connectors
- `packages/ledger` — Locked, fsync'd JSONL ledger store (`~/.lucre/ledger.jsonl`) and config loader
- `apps/cli` — `lucre` CLI and local cockpit API server
- `apps/web` — `lucre.dev` private portfolio cockpit UI
