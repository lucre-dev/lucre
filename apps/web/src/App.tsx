import React, { useCallback, useEffect, useState } from "react";
import type {
  Conviction,
  ExoticMarketSummary,
  HoldingRow,
  PortfolioView,
} from "@lucre/types";
import { AuthScreen } from "./AuthScreen";
import { signOut } from "./lib/auth";

type Tab = "cockpit" | "perp" | "markets";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

function fmtUsd(n: number, decimals = 2): string {
  const abs = Math.abs(n);
  const s = abs.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return n < 0 ? `-$${s}` : `$${s}`;
}

function fmtSignedUsd(n: number, decimals = 2): string {
  return `${n >= 0 ? "+" : ""}${fmtUsd(n, decimals)}`;
}

function fmtPct(n: number, decimals = 2): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(decimals)}%`;
}

export function App() {
  const [authState, setAuthState] = useState<
    "checking" | "unauthenticated" | "cloud" | "local"
  >("checking");
  const [user, setUser] = useState<SessionUser | null>(null);

  const [tab, setTab] = useState<Tab>("cockpit");
  const [includePaper, setIncludePaper] = useState(false);
  const [portfolio, setPortfolio] = useState<PortfolioView | null>(null);
  const [markets, setMarkets] = useState<ExoticMarketSummary[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>("");
  const [editing, setEditing] = useState<HoldingRow | null>(null);
  const [thesisText, setThesisText] = useState("");
  const [thesisExit, setThesisExit] = useState("");
  const [thesisConv, setThesisConv] = useState<Conviction>("high");

  const apiBase = authState === "local" ? "/api" : "/v1";

  const checkSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/v1/session", { credentials: "include" });
      if (res.ok) {
        const body = (await res.json()) as {
          data: { user: SessionUser } | null;
        };
        if (body.data?.user) {
          setUser(body.data.user);
          setAuthState("cloud");
          return true;
        } else {
          setUser(null);
          setAuthState("unauthenticated");
          return false;
        }
      }
      if (res.status === 404) {
        setAuthState("local");
        return true;
      }
      setAuthState("unauthenticated");
      return false;
    } catch {
      setAuthState("local");
      return true;
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const loadPortfolio = useCallback(
    async (paper: boolean, base: string) => {
      try {
        const res = await fetch(`${base}/portfolio?paper=${paper ? "1" : "0"}`, {
          credentials: "include",
        });
        if (res.status === 401) {
          setUser(null);
          setAuthState("unauthenticated");
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as PortfolioView;
        setPortfolio(data);
        setStatusMsg("");
      } catch {
        setStatusMsg("Unable to load ledger data.");
      }
    },
    [],
  );

  useEffect(() => {
    if (authState === "cloud" || authState === "local") {
      void loadPortfolio(includePaper, apiBase);
    }
  }, [authState, includePaper, apiBase, loadPortfolio]);

  useEffect(() => {
    if (
      (authState === "cloud" || authState === "local") &&
      tab === "markets" &&
      markets.length === 0
    ) {
      fetch(`${apiBase}/markets`, { credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { markets?: ExoticMarketSummary[] } | null) => {
          if (d?.markets) {
            setMarkets(
              [...d.markets].sort((a, b) => b.volume24hUsd - a.volume24hUsd),
            );
          }
        })
        .catch(() => {});
    }
  }, [authState, apiBase, tab, markets.length]);

  async function handleSync() {
    setSyncing(true);
    setStatusMsg("Syncing Exotic & Alpaca...");
    try {
      const res = await fetch(`${apiBase}/sync`, {
        method: "POST",
        credentials: "include",
      });
      if (res.status === 401) {
        setUser(null);
        setAuthState("unauthenticated");
        return;
      }
      if (!res.ok) throw new Error(`Sync failed (${res.status})`);
      const data = (await res.json()) as { portfolio: PortfolioView };
      if (includePaper) {
        await loadPortfolio(true, apiBase);
      } else {
        setPortfolio(data.portfolio);
      }
      setStatusMsg("Synced");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    setPortfolio(null);
    setUser(null);
    setAuthState("unauthenticated");
  }

  function openThesisEditor(row: HoldingRow) {
    setEditing(row);
    setThesisText(row.thesis?.summary ?? "");
    setThesisExit(row.thesis?.exitCondition ?? "");
    setThesisConv(row.thesis?.conviction ?? "high");
  }

  async function saveThesis(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !thesisText.trim()) return;
    const res = await fetch(`${apiBase}/thesis`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        entityId: editing.entityId,
        summary: thesisText.trim(),
        exitCondition: thesisExit.trim() || undefined,
        conviction: thesisConv,
      }),
    });
    if (res.ok) {
      await loadPortfolio(includePaper, apiBase);
      setEditing(null);
    }
  }

  if (authState === "checking") {
    return (
      <div
        style={{
          position: "fixed",
          inset: 0,
          background: "#0b0c0e",
          display: "grid",
          placeItems: "center",
          color: "#5d6370",
          fontFamily: "ui-monospace, Menlo, monospace",
          fontSize: 11,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
        }}
      >
        LUCRE
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return <AuthScreen onAuthenticated={checkSession} />;
  }

  const p = portfolio;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">LUCRE</span>
          <span className="brand-sub">
            {p
              ? `${p.eventCount} events · head ${p.chainHead?.slice(0, 8) ?? "—"}`
              : "private investment ledger"}
          </span>
          {statusMsg && <span className="pill">{statusMsg}</span>}
        </div>
        <div className="controls">
          <div className="tabs">
            <button
              className={`tab-btn ${tab === "cockpit" ? "active" : ""}`}
              onClick={() => setTab("cockpit")}
            >
              Cockpit
            </button>
            <button
              className={`tab-btn ${tab === "perp" ? "active" : ""}`}
              onClick={() => setTab("perp")}
            >
              Perp Radar
            </button>
            <button
              className={`tab-btn ${tab === "markets" ? "active" : ""}`}
              onClick={() => setTab("markets")}
            >
              Exotic Board
            </button>
          </div>
          <button
            className="btn"
            onClick={() => setIncludePaper((v) => !v)}
          >
            {includePaper ? "Hide Paper" : "Show Paper"}
          </button>
          <button
            className="btn btn-primary"
            disabled={syncing}
            onClick={handleSync}
          >
            {syncing ? "Syncing..." : "Sync Venues"}
          </button>
          {authState === "cloud" && (
            <button
              className="btn"
              onClick={handleSignOut}
              title={user?.email ?? "Sign out"}
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      {!p ? (
        <div className="card" style={{ marginTop: 24 }}>
          <div className="muted">
            Waiting for ledger data. Run <code>pnpm lucre sync</code> and{" "}
            <code>pnpm lucre serve</code>.
          </div>
        </div>
      ) : tab === "cockpit" ? (
        <>
          <section className="hero">
            <div className="card">
              <div className="card-label">Live Net Worth</div>
              <div className="hero-value num">
                {fmtUsd(p.totals.liveNetWorthUsd)}
              </div>
              <div className="stat-sub">
                Exotic + Alpaca Live + Manual
                {p.totals.paperEquityUsd > 0 &&
                  ` · Paper ${fmtUsd(p.totals.paperEquityUsd, 0)} isolated`}
              </div>
            </div>
            <div className="card">
              <div className="card-label">Unrealized P&amp;L</div>
              <div
                className={`stat-value num ${
                  p.totals.liveUnrealizedPnlUsd >= 0 ? "pos" : "neg"
                }`}
              >
                {fmtSignedUsd(p.totals.liveUnrealizedPnlUsd)}
              </div>
              <div className="stat-sub">Across active live positions</div>
            </div>
            <div className="card">
              <div className="card-label">Deployed Notional</div>
              <div className="stat-value num">
                {fmtUsd(p.totals.liveNotionalUsd)}
              </div>
              <div className="stat-sub">
                {p.totals.liveNetWorthUsd > 0
                  ? `${((p.totals.liveNotionalUsd / p.totals.liveNetWorthUsd) * 100).toFixed(0)}% gross exposure`
                  : "—"}
              </div>
            </div>
            <div className="card">
              <div className="card-label">Live Cash</div>
              <div className="stat-value num">{fmtUsd(p.totals.liveCashUsd)}</div>
              <div className="stat-sub">
                {p.perpRadar
                  ? `${fmtUsd(p.perpRadar.withdrawableCashUsd)} withdrawable on Exotic`
                  : "Available liquidity"}
              </div>
            </div>
          </section>

          <section className="section">
            <div className="section-header">
              <span className="section-title">Venues</span>
            </div>
            <div className="venues-grid">
              {p.venues.map((v) => (
                <div
                  key={v.venue}
                  className={`venue-card ${v.isLive ? "" : "paper"}`}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 8,
                    }}
                  >
                    <strong>{v.label}</strong>
                    <span className={`pill ${v.isLive ? "pill-live" : ""}`}>
                      {v.isLive ? "LIVE" : "PAPER"}
                    </span>
                  </div>
                  <div className="stat-value num">{fmtUsd(v.equityUsd)}</div>
                  <div className="stat-sub">
                    Cash {fmtUsd(v.cashUsd)} · {v.positionCount} pos ·{" "}
                    {v.accountRef}
                  </div>
                </div>
              ))}
              {!p.venues.some((v) => v.venue === "alpaca_live") && (
                <div className="venue-card paper">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 8,
                    }}
                  >
                    <strong>Alpaca Live</strong>
                    <span className="pill">PENDING KEYS</span>
                  </div>
                  <div className="stat-value num dim">—</div>
                  <div className="stat-sub">
                    Add ALPACA_LIVE_KEY_ID to ~/.tokens
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="section">
            <div className="section-header">
              <span className="section-title">
                Holdings &amp; Theses ({p.holdings.length})
              </span>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Entity / Thesis</th>
                    <th>Theme</th>
                    <th>Geo</th>
                    <th className="right">Notional</th>
                    <th className="right">Weight</th>
                    <th className="right">Unrealized P&amp;L</th>
                    <th className="right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {p.holdings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="muted">
                        No open positions in current view.
                      </td>
                    </tr>
                  ) : (
                    p.holdings.map((h) => (
                      <tr key={h.entityId}>
                        <td>
                          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                            <strong>{h.name}</strong>
                            <span className="num dim" style={{ fontSize: 11 }}>
                              {h.entityId}
                            </span>
                            {h.kinds.includes("perp") && (
                              <span className="pill pill-perp">PERP</span>
                            )}
                          </div>
                          {h.thesis ? (
                            <div className="thesis-box">
                              <span
                                className={`pill pill-${h.thesis.conviction}`}
                              >
                                {h.thesis.conviction}
                              </span>
                              <span>{h.thesis.summary}</span>
                              {h.thesis.exitCondition && (
                                <span className="dim">
                                  · Exit: {h.thesis.exitCondition}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="thesis-box dim">
                              No thesis written yet
                            </div>
                          )}
                        </td>
                        <td className="muted">{h.theme}</td>
                        <td className="muted">{h.geo}</td>
                        <td className="right num">
                          {fmtUsd(h.totalNotionalUsd)}
                        </td>
                        <td className="right num">{h.weightPct.toFixed(1)}%</td>
                        <td
                          className={`right num ${
                            h.totalUnrealizedPnlUsd >= 0 ? "pos" : "neg"
                          }`}
                        >
                          {fmtSignedUsd(h.totalUnrealizedPnlUsd)}
                          <div style={{ fontSize: 11 }}>
                            {fmtPct(h.unrealizedPnlPct)}
                          </div>
                        </td>
                        <td className="right">
                          <button
                            className="btn"
                            onClick={() => openThesisEditor(h)}
                          >
                            {h.thesis ? "Edit" : "+ Thesis"}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="section two-col">
            <div className="card">
              <div className="section-header">
                <span className="section-title">Exposure by Theme</span>
              </div>
              {p.byTheme.map((b) => (
                <div className="bar-row" key={b.key}>
                  <div className="bar-meta">
                    <span>{b.label}</span>
                    <span className="num muted">
                      {b.weightPct.toFixed(1)}% · {fmtUsd(b.valueUsd)}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${Math.min(100, b.weightPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="card">
              <div className="section-header">
                <span className="section-title">Exposure by Geography</span>
              </div>
              {p.byGeo.map((g) => (
                <div className="bar-row" key={g.key}>
                  <div className="bar-meta">
                    <span>{g.label}</span>
                    <span className="num muted">
                      {g.weightPct.toFixed(1)}% · {fmtUsd(g.valueUsd)}
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ width: `${Math.min(100, g.weightPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : tab === "perp" ? (
        <section className="section">
          {!p.perpRadar ? (
            <div className="card muted">No Exotic perpetual snapshot yet.</div>
          ) : (
            <>
              <div className="hero" style={{ marginTop: 0 }}>
                <div className="card">
                  <div className="card-label">Effective Leverage</div>
                  <div className="hero-value num">
                    {p.perpRadar.effectiveLeverage.toFixed(2)}×
                  </div>
                  <div className="stat-sub">
                    {fmtUsd(p.perpRadar.totalNotionalUsd)} notional /{" "}
                    {fmtUsd(p.perpRadar.accountEquityUsd)} equity
                  </div>
                </div>
                <div className="card">
                  <div className="card-label">Weighted Carry APR</div>
                  <div
                    className={`stat-value num ${
                      p.perpRadar.weightedCarryAprPct >= 0 ? "pos" : "neg"
                    }`}
                  >
                    {fmtPct(p.perpRadar.weightedCarryAprPct, 1)}
                  </div>
                  <div className="stat-sub">
                    Est {fmtSignedUsd(p.perpRadar.estDailyCarryUsd, 4)}/day
                  </div>
                </div>
                <div className="card">
                  <div className="card-label">Net Funding Settled</div>
                  <div
                    className={`stat-value num ${
                      p.perpRadar.netFundingUsd >= 0 ? "pos" : "neg"
                    }`}
                  >
                    {fmtSignedUsd(p.perpRadar.netFundingUsd, 4)}
                  </div>
                  <div className="stat-sub">Positive = shorts paying you</div>
                </div>
                <div className="card">
                  <div className="card-label">Withdrawable Buffer</div>
                  <div className="stat-value num">
                    {fmtUsd(p.perpRadar.withdrawableCashUsd)}
                  </div>
                  <div className="stat-sub">
                    Deposits:{" "}
                    {p.perpRadar.netDepositsUsd !== null
                      ? fmtUsd(p.perpRadar.netDepositsUsd)
                      : "—"}
                  </div>
                </div>
              </div>

              <div className="table-wrap" style={{ marginTop: 18 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Market</th>
                      <th>Side</th>
                      <th className="right">Size</th>
                      <th className="right">Entry → Mark</th>
                      <th className="right">Notional</th>
                      <th className="right">Unrealized</th>
                      <th className="right">Carry APR</th>
                      <th className="right">Net Funding</th>
                      <th className="right">Liquidation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.perpRadar.positions.map((pos) => (
                      <tr key={pos.symbol}>
                        <td>
                          <strong>{pos.symbol}</strong>
                        </td>
                        <td>
                          <span className="pill pill-perp">
                            {pos.side.toUpperCase()}
                          </span>
                        </td>
                        <td className="right num">{pos.quantity.toFixed(2)}</td>
                        <td className="right num">
                          {fmtUsd(pos.entryPrice)} → {fmtUsd(pos.markPrice)}
                        </td>
                        <td className="right num">{fmtUsd(pos.notionalUsd)}</td>
                        <td
                          className={`right num ${
                            pos.unrealizedPnlUsd >= 0 ? "pos" : "neg"
                          }`}
                        >
                          {fmtSignedUsd(pos.unrealizedPnlUsd)}
                        </td>
                        <td
                          className={`right num ${
                            pos.fundingCarryAprPct >= 0 ? "pos" : "neg"
                          }`}
                        >
                          {fmtPct(pos.fundingCarryAprPct, 1)}
                        </td>
                        <td
                          className={`right num ${
                            pos.netFundingUsd >= 0 ? "pos" : "neg"
                          }`}
                        >
                          {fmtSignedUsd(pos.netFundingUsd, 4)}
                        </td>
                        <td className="right num">
                          {pos.liquidationPrice <= 0 ? (
                            <span className="pos">SAFE ($0)</span>
                          ) : (
                            `${fmtUsd(pos.liquidationPrice)} (${pos.liqDistancePct?.toFixed(1)}%)`
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="section">
          <div className="section-header">
            <span className="section-title">
              Exotic Live Markets ({markets.length})
            </span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Market</th>
                  <th>Theme</th>
                  <th>Geo</th>
                  <th className="right">Mark</th>
                  <th className="right">24h</th>
                  <th className="right">Long Carry APR</th>
                  <th className="right">Max Lev</th>
                </tr>
              </thead>
              <tbody>
                {markets.map((m) => (
                  <tr key={m.orderbookId}>
                    <td>
                      <strong>{m.name}</strong>
                    </td>
                    <td className="muted">{m.theme}</td>
                    <td className="muted">{m.geo}</td>
                    <td className="right num">{fmtUsd(m.markPrice)}</td>
                    <td
                      className={`right num ${
                        m.change24hPct >= 0 ? "pos" : "neg"
                      }`}
                    >
                      {fmtPct(m.change24hPct)}
                    </td>
                    <td
                      className={`right num ${
                        m.longCarryAprPct >= 0 ? "pos" : "neg"
                      }`}
                    >
                      {fmtPct(m.longCarryAprPct, 1)}
                    </td>
                    <td className="right num">{m.maxLeverage}×</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <form
            className="modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={saveThesis}
          >
            <div className="section-title" style={{ marginBottom: 14 }}>
              Thesis · {editing.name} ({editing.entityId})
            </div>
            <div className="field">
              <label>Why do you own this?</label>
              <textarea
                rows={3}
                value={thesisText}
                onChange={(e) => setThesisText(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Exit condition (what breaks the thesis?)</label>
              <input
                value={thesisExit}
                onChange={(e) => setThesisExit(e.target.value)}
                placeholder="e.g., Margin collapse or 30x revenue"
              />
            </div>
            <div className="field">
              <label>Conviction</label>
              <select
                value={thesisConv}
                onChange={(e) => setThesisConv(e.target.value as Conviction)}
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save to Ledger
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
