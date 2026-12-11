import type { PerpRadarView } from "@lucre/types";
import { pct, price, signedUsd, tone, usd, usdParts } from "../lib/format";

const LEV_MAX = 5;

export function Perps({ radar }: { radar: PerpRadarView | null }) {
  if (!radar) {
    return (
      <section className="hero">
        <div className="eyebrow">Perpetuals · Exotic</div>
        <h1 className="page-title">No perpetual positions yet</h1>
        <p className="muted">Sync Exotic to pull margin, funding and liquidation data.</p>
      </section>
    );
  }

  const lev = radar.effectiveLeverage;
  const levPct = Math.min(100, (lev / LEV_MAX) * 100);
  const levTone = lev >= 3 ? "neg" : lev >= 2 ? "warn" : "";
  const [whole, cents] = usdParts(radar.accountEquityUsd);
  const positions = [...radar.positions].sort((a, b) => b.notionalUsd - a.notionalUsd);

  return (
    <>
      <section className="hero">
        <div className="eyebrow">Perpetuals · Exotic</div>
        <div className="perp-hero">
          <div>
            <div className="stat-label">Account equity</div>
            <div className="hero-value num">
              {whole}
              <span className="cents">{cents}</span>
            </div>
            <div className="hero-delta">
              <span className="muted">
                {usd(radar.totalNotionalUsd)} notional across {radar.positions.length} market
                {radar.positions.length === 1 ? "" : "s"}
              </span>
            </div>
          </div>
          <div className="lev">
            <div className="lev-head">
              <span className="stat-label">Effective leverage</span>
              <span className={`lev-value num ${levTone}`}>{lev.toFixed(2)}×</span>
            </div>
            <div className="lev-track">
              <div className={`lev-fill ${levTone}`} style={{ width: `${levPct}%` }} />
              {Array.from({ length: LEV_MAX - 1 }, (_, i) => (
                <span key={i} className="lev-tick" style={{ left: `${((i + 1) / LEV_MAX) * 100}%` }} />
              ))}
            </div>
            <div className="lev-scale num">
              {Array.from({ length: LEV_MAX + 1 }, (_, i) => (
                <span key={i}>{i}×</span>
              ))}
            </div>
          </div>
        </div>

        <div className="stats">
          <div className="stat">
            <div className="stat-label">Withdrawable</div>
            <div className="stat-value num">{usd(radar.withdrawableCashUsd)}</div>
            <div className="stat-sub">of {usd(radar.cashUsd)} cash</div>
          </div>
          <div className="stat">
            <div className="stat-label">Funding carry</div>
            <div className={`stat-value num ${tone(radar.weightedCarryAprPct)}`}>
              {pct(radar.weightedCarryAprPct, 1)}
            </div>
            <div className="stat-sub">{signedUsd(radar.estDailyCarryUsd, 3)} per day, est.</div>
          </div>
          <div className="stat">
            <div className="stat-label">Funding settled</div>
            <div className={`stat-value num ${tone(radar.netFundingUsd)}`}>
              {signedUsd(radar.netFundingUsd, 4)}
            </div>
            <div className="stat-sub">Net, all positions</div>
          </div>
          <div className="stat">
            <div className="stat-label">Net deposits</div>
            <div className="stat-value num">
              {radar.netDepositsUsd !== null ? usd(radar.netDepositsUsd) : "—"}
            </div>
            <div className="stat-sub">
              {radar.netDepositsUsd !== null
                ? `${signedUsd(radar.accountEquityUsd - radar.netDepositsUsd)} vs equity`
                : "Not reported"}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <div className="eyebrow">Positions</div>
            <h2>Risk by market</h2>
          </div>
        </div>
        <div className="perp-list">
          {positions.map((pos) => {
            const posLev = pos.marginUsd > 0 ? pos.notionalUsd / pos.marginUsd : 0;
            const hasLiq = pos.liquidationPrice > 0;
            const dist = pos.liqDistancePct ?? null;
            const runway = dist !== null ? Math.max(0, Math.min(100, dist)) : 100;
            return (
              <article key={pos.symbol} className="perp">
                <header className="perp-top">
                  <div className="asset-line">
                    <span className="asset-name">{pos.name}</span>
                    <span className="ticker">{pos.entityId}</span>
                    <span className={`tag ${pos.side}`}>
                      {pos.side === "long" ? "Long" : "Short"} {pos.quantity}
                    </span>
                  </div>
                  <div className={`num perp-pnl ${tone(pos.unrealizedPnlUsd)}`}>
                    {signedUsd(pos.unrealizedPnlUsd)}
                    <div className="cell-sub">{pct(pos.unrealizedPnlPct)}</div>
                  </div>
                </header>
                <dl className="perp-grid">
                  <div>
                    <dt>Entry → Mark</dt>
                    <dd className="num">
                      {price(pos.entryPrice)} <span className="muted">→</span> {price(pos.markPrice)}
                    </dd>
                  </div>
                  <div>
                    <dt>Notional</dt>
                    <dd className="num">{usd(pos.notionalUsd)}</dd>
                  </div>
                  <div>
                    <dt>Margin</dt>
                    <dd className="num">
                      {usd(pos.marginUsd)} <span className="muted">· {posLev.toFixed(1)}×</span>
                    </dd>
                  </div>
                  <div>
                    <dt>Funding APR</dt>
                    <dd className={`num ${tone(pos.fundingCarryAprPct)}`}>{pct(pos.fundingCarryAprPct, 1)}</dd>
                  </div>
                  <div>
                    <dt>Funding settled</dt>
                    <dd className={`num ${tone(pos.netFundingUsd)}`}>{signedUsd(pos.netFundingUsd, 4)}</dd>
                  </div>
                </dl>
                <div className="runway">
                  <div className="runway-head">
                    <span className="stat-label">Liquidation runway</span>
                    <span className="num small">
                      {hasLiq ? (
                        <>
                          {price(pos.liquidationPrice)}
                          {dist !== null && <span className="muted"> · {dist.toFixed(1)}% away</span>}
                        </>
                      ) : (
                        <span className="pos">No liquidation price · fully collateralized</span>
                      )}
                    </span>
                  </div>
                  <div className="runway-track">
                    <div
                      className={`runway-fill ${hasLiq && runway < 15 ? "neg" : hasLiq && runway < 35 ? "warn" : ""}`}
                      style={{ width: `${hasLiq ? runway : 100}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
