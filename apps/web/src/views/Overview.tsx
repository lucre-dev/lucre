import { useMemo, useState } from "react";
import type { EquityPoint, HoldingRow, PortfolioView } from "@lucre/types";
import { ArrowIcon, Conviction } from "../components/Brand";
import { EquityChart, type SeriesPoint } from "../components/EquityChart";
import {
  VENUE_NAMES,
  dateTime,
  pct,
  plainPct,
  price,
  relativeTime,
  shortDate,
  signedUsd,
  themeLabel,
  tone,
  usd,
  usdParts,
} from "../lib/format";

type Range = "1W" | "1M" | "3M" | "ALL";
const RANGE_MS: Record<Range, number> = {
  "1W": 7 * 864e5,
  "1M": 30 * 864e5,
  "3M": 91 * 864e5,
  ALL: Infinity,
};
const RANGE_LABEL: Record<Range, string> = {
  "1W": "past week",
  "1M": "past month",
  "3M": "past 3 months",
  ALL: "all time",
};

function equitySeries(history: EquityPoint[]): SeriesPoint[] {
  const sorted = [...history].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const out: SeriesPoint[] = [];
  for (const h of sorted) {
    const t = Date.parse(h.timestamp);
    if (Number.isNaN(t)) continue;
    const prev = out[out.length - 1];
    // One sync writes one point per venue within seconds; collapse them.
    if (prev && t - prev.t < 60_000) {
      prev.v = h.liveEquityUsd;
    } else {
      out.push({ t, v: h.liveEquityUsd });
    }
  }
  return out;
}

function sliceRange(series: SeriesPoint[], range: Range): SeriesPoint[] {
  if (range === "ALL" || series.length < 2) return series;
  const cutoff = series[series.length - 1]!.t - RANGE_MS[range];
  const idx = series.findIndex((p) => p.t >= cutoff);
  if (idx <= 0) return series;
  return series.slice(idx - 1);
}

const SEGMENTS = 6;

export function Overview({
  p,
  includePaper,
  onTogglePaper,
  onEditThesis,
}: {
  p: PortfolioView;
  includePaper: boolean;
  onTogglePaper: (v: boolean) => void;
  onEditThesis: (row: HoldingRow) => void;
}) {
  const [range, setRange] = useState<Range>("1M");
  const [hover, setHover] = useState<SeriesPoint | null>(null);

  const series = useMemo(() => equitySeries(p.history), [p.history]);
  const visible = useMemo(() => sliceRange(series, range), [series, range]);
  const hasHistory =
    visible.length >= 2 && visible[visible.length - 1]!.t - visible[0]!.t > 3_600_000;

  const t = p.totals;
  const shown = hover ?? null;
  const heroValue = shown ? shown.v : t.liveNetWorthUsd;
  const [whole, cents] = usdParts(heroValue);

  let delta: number;
  let deltaBase: number;
  let deltaLabel: string;
  if (hasHistory) {
    const start = visible[0]!.v;
    delta = heroValue - start;
    deltaBase = start;
    deltaLabel = shown ? dateTime(new Date(shown.t).toISOString()) : RANGE_LABEL[range];
  } else {
    delta = t.liveUnrealizedPnlUsd;
    deltaBase = t.liveNetWorthUsd - t.liveUnrealizedPnlUsd;
    deltaLabel = "unrealized";
  }
  const deltaPct = deltaBase !== 0 ? (delta / Math.abs(deltaBase)) * 100 : 0;
  const deltaTone = tone(delta);

  const gross = t.liveNetWorthUsd > 0 ? (t.liveNotionalUsd / t.liveNetWorthUsd) * 100 : 0;
  const radar = p.perpRadar;
  const lastSync = p.venues.reduce<string | null>(
    (acc, v) => (!acc || v.syncedAt > acc ? v.syncedAt : acc),
    null,
  );

  const allocation = useMemo(() => {
    const rows = [...p.holdings].sort((a, b) => b.weightPct - a.weightPct);
    const top = rows.slice(0, SEGMENTS - 1);
    const rest = rows.slice(SEGMENTS - 1);
    const segs = top.map((h) => ({ key: h.entityId, label: h.name, weight: h.weightPct, value: h.totalNotionalUsd }));
    if (rest.length) {
      segs.push({
        key: "_other",
        label: `${rest.length} more`,
        weight: rest.reduce((s, h) => s + h.weightPct, 0),
        value: rest.reduce((s, h) => s + h.totalNotionalUsd, 0),
      });
    }
    const used = segs.reduce((s, x) => s + x.weight, 0);
    const scale = Math.max(100, used);
    const free = Math.max(0, 100 - used);
    return { segs, scale, free, used };
  }, [p.holdings]);

  const alpacaLiveMissing = !p.venues.some((v) => v.venue === "alpaca_live");
  const venues = [...p.venues].sort((a, b) => Number(b.isLive) - Number(a.isLive) || b.equityUsd - a.equityUsd);

  return (
    <>
      <section className="hero">
        <div className="hero-top">
          <div className="eyebrow">Net worth · Live</div>
          <div className="seg" role="group" aria-label="Accounts in view">
            <button className={!includePaper ? "on" : ""} onClick={() => onTogglePaper(false)}>
              Live
            </button>
            <button className={includePaper ? "on" : ""} onClick={() => onTogglePaper(true)}>
              With paper
            </button>
          </div>
        </div>
        <div className="hero-value num" aria-live="polite">
          {whole}
          <span className="cents">{cents}</span>
        </div>
        <div className="hero-delta">
          <span className={`delta ${deltaTone}`}>
            {deltaTone !== "flat" && <ArrowIcon dir={deltaTone === "pos" ? "up" : "down"} />}
            {signedUsd(delta).replace(/^[+−]/, "")}
            <span className="delta-pct">({pct(deltaPct).replace(/^[+−]/, "")})</span>
          </span>
          <span className="muted">{deltaLabel}</span>
          {t.paperEquityUsd > 0 && !shown && (
            <span className="muted hide-sm">· Paper {usd(t.paperEquityUsd, 0)} held apart</span>
          )}
        </div>

        <div className="chart-block">
          <EquityChart points={visible} onHover={setHover} />
          <div className="chart-foot">
            <span className="muted small">
              {hasHistory
                ? (
                  <>
                    {series.length} snapshots
                    <span className="hide-sm"> · last sync {relativeTime(lastSync)}</span>
                  </>
                )
                : "The curve fills in as syncs accumulate"}
            </span>
            <div className="ranges" role="group" aria-label="Chart range">
              {(Object.keys(RANGE_MS) as Range[]).map((r) => (
                <button key={r} className={range === r ? "on" : ""} onClick={() => setRange(r)}>
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="stats">
          <div className="stat">
            <div className="stat-label">Unrealized P&amp;L</div>
            <div className={`stat-value num ${tone(t.liveUnrealizedPnlUsd)}`}>
              {signedUsd(t.liveUnrealizedPnlUsd)}
            </div>
            <div className="stat-sub">
              {p.holdings.length} open position{p.holdings.length === 1 ? "" : "s"}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Exposure</div>
            <div className="stat-value num">{usd(t.liveNotionalUsd)}</div>
            <div className="stat-sub">{plainPct(gross, 0)} of net worth</div>
          </div>
          <div className="stat">
            <div className="stat-label">Cash</div>
            <div className="stat-value num">{usd(t.liveCashUsd)}</div>
            <div className="stat-sub">
              {radar ? `${usd(radar.withdrawableCashUsd)} withdrawable` : "Across live venues"}
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Leverage</div>
            <div className="stat-value num">
              {radar ? `${radar.effectiveLeverage.toFixed(2)}×` : "1.00×"}
            </div>
            <div className="stat-sub">
              {radar ? `${pct(radar.weightedCarryAprPct, 1)} funding APR` : "Spot only"}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Allocation</div>
            <h2>Where the money sits</h2>
          </div>
          <div className="muted small num">
            {plainPct(allocation.used, 0)} deployed
            {allocation.free > 0 && ` · ${plainPct(allocation.free, 0)} idle`}
          </div>
        </div>
        <div className="alloc-bar" role="img" aria-label="Allocation by holding">
          {allocation.segs.map((s, i) => (
            <span
              key={s.key}
              className={`alloc-seg s${i}`}
              style={{ width: `${(s.weight / allocation.scale) * 100}%` }}
              title={`${s.label} · ${plainPct(s.weight)}`}
            />
          ))}
          {allocation.free > 0 && (
            <span className="alloc-seg free" style={{ width: `${(allocation.free / allocation.scale) * 100}%` }} />
          )}
        </div>
        <div className="alloc-legend">
          {allocation.segs.map((s, i) => (
            <div key={s.key} className="legend-item">
              <span className={`swatch s${i}`} />
              <span className="legend-name">{s.label}</span>
              <span className="num muted">{plainPct(s.weight)}</span>
            </div>
          ))}
          {allocation.free > 0 && (
            <div className="legend-item">
              <span className="swatch free" />
              <span className="legend-name">Idle cash</span>
              <span className="num muted">{plainPct(allocation.free)}</span>
            </div>
          )}
        </div>

        <div className="lookthrough">
          {[
            { title: "By theme", rows: p.byTheme },
            { title: "By region", rows: p.byGeo },
          ].map((col) => (
            <div key={col.title}>
              <div className="sub-head">{col.title}</div>
              {col.rows.length === 0 && <div className="muted small">No exposure</div>}
              {col.rows.map((b) => (
                <div className="bar-row" key={b.key}>
                  <div className="bar-meta">
                    <span>{b.label}</span>
                    <span className="num">
                      <span className="muted">{usd(b.valueUsd)}</span>
                      <span className="bar-pct">{plainPct(b.weightPct)}</span>
                    </span>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${Math.min(100, b.weightPct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Holdings</div>
            <h2>Positions &amp; theses</h2>
          </div>
          <div className="muted small">Click a row to write or edit its thesis</div>
        </div>
        <div className="holdings">
          <div className="h-row h-head">
            <span>Asset</span>
            <span className="hide-sm">Theme · Region</span>
            <span className="r">Weight</span>
            <span className="r hide-sm">Value</span>
            <span className="r">Unrealized</span>
          </div>
          {p.holdings.length === 0 && (
            <div className="empty">No open positions{includePaper ? "" : " in live accounts"}.</div>
          )}
          {p.holdings.map((h) => {
            const perpLeg = h.legs.find((l) => l.kind === "perp");
            return (
              <div
                key={h.entityId}
                className="h-row h-item"
                role="button"
                tabIndex={0}
                onClick={() => onEditThesis(h)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onEditThesis(h);
                  }
                }}
              >
                <div className="asset">
                  <div className="asset-line">
                    <span className="asset-name">{h.name}</span>
                    <span className="ticker">{h.entityId}</span>
                    {h.kinds.includes("perp") && (
                      <span className="tag">
                        Perp{perpLeg ? ` · ${perpLeg.side === "long" ? "Long" : "Short"}` : ""}
                      </span>
                    )}
                    {h.venues.includes("alpaca_paper") && <span className="tag">Paper</span>}
                  </div>
                  {h.thesis ? (
                    <div className="thesis">
                      <Conviction level={h.thesis.conviction} />
                      <span className="thesis-text">{h.thesis.summary}</span>
                      {h.thesis.exitCondition && (
                        <span className="thesis-exit">Exit if {h.thesis.exitCondition}</span>
                      )}
                    </div>
                  ) : (
                    <div className="thesis thesis-missing">+ Write a thesis</div>
                  )}
                </div>
                <div className="muted hide-sm">
                  {themeLabel(h.theme)}
                  <span className="dot-sep">·</span>
                  {h.geo}
                </div>
                <div className="r num">{plainPct(h.weightPct)}</div>
                <div className="r num hide-sm">{usd(h.totalNotionalUsd)}</div>
                <div className={`r num ${tone(h.totalUnrealizedPnlUsd)}`}>
                  {signedUsd(h.totalUnrealizedPnlUsd)}
                  <div className="cell-sub">{pct(h.unrealizedPnlPct)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section split">
        <div>
          <div className="section-head">
            <div>
              <div className="eyebrow">Accounts</div>
              <h2>Venues</h2>
            </div>
          </div>
          <div className="list">
            {venues.map((v) => {
              const meta = VENUE_NAMES[v.venue] ?? { name: v.label, kind: "" };
              return (
                <div key={v.venue} className={`list-row ${v.isLive ? "" : "is-paper"}`}>
                  <div>
                    <div className="list-title">
                      {meta.name}
                      <span className={`status ${v.isLive ? "live" : ""}`}>
                        {v.isLive ? "Live" : "Paper"}
                      </span>
                    </div>
                    <div className="list-sub">
                      {meta.kind} · <span className="mono">{v.accountRef}</span>
                    </div>
                  </div>
                  <div className="r">
                    <div className="num list-value">{usd(v.equityUsd)}</div>
                    <div className="list-sub">
                      {v.positionCount} pos · {relativeTime(v.syncedAt)}
                    </div>
                  </div>
                </div>
              );
            })}
            {alpacaLiveMissing && (
              <div className="list-row is-pending">
                <div>
                  <div className="list-title">
                    Alpaca
                    <span className="status">Not connected</span>
                  </div>
                  <div className="list-sub">
                    Add <span className="mono">ALPACA_LIVE_KEY_ID</span> to connect live equities
                  </div>
                </div>
                <div className="r num muted">—</div>
              </div>
            )}
          </div>
        </div>

        <div>
          <div className="section-head">
            <div>
              <div className="eyebrow">Activity</div>
              <h2>Recent fills</h2>
            </div>
          </div>
          <div className="list">
            {p.recentFills.length === 0 && <div className="empty">No fills recorded yet.</div>}
            {[...p.recentFills]
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
              .slice(0, 6)
              .map((f) => (
                <div key={f.id} className="list-row">
                  <div>
                    <div className="list-title">
                      <span className={`side ${f.side}`}>{f.side === "buy" ? "Bought" : "Sold"}</span>
                      {f.quantity} {f.symbol.replace(/\/USD$/i, "")}
                    </div>
                    <div className="list-sub">
                      {shortDate(f.timestamp)} · {VENUE_NAMES[f.venue]?.name ?? f.venue} · @ {price(f.price)}
                    </div>
                  </div>
                  <div className="r num list-value">{usd(f.notionalUsd)}</div>
                </div>
              ))}
          </div>
        </div>
      </section>
    </>
  );
}
