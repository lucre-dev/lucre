import { useMemo, useState } from "react";
import type { ExoticMarketSummary } from "@lucre/types";
import { SearchIcon } from "../components/Brand";
import { compactUsd, marketName, marketSub, pct, price, themeLabel, tone } from "../lib/format";

type SortKey = "name" | "markPrice" | "change24hPct" | "volume24hUsd" | "openInterestUsd" | "longCarryAprPct" | "maxLeverage";

const COLUMNS: { key: SortKey; label: string; cls?: string }[] = [
  { key: "name", label: "Market" },
  { key: "markPrice", label: "Mark", cls: "r" },
  { key: "change24hPct", label: "24h", cls: "r" },
  { key: "volume24hUsd", label: "Volume", cls: "r hide-sm" },
  { key: "openInterestUsd", label: "Open interest", cls: "r hide-sm" },
  { key: "longCarryAprPct", label: "Long carry", cls: "r hide-md" },
  { key: "maxLeverage", label: "Max", cls: "r hide-md" },
];

export function Markets({
  markets,
  loading,
  held,
}: {
  markets: ExoticMarketSummary[];
  loading: boolean;
  held: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<string>("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "volume24hUsd", dir: -1 });

  const live = useMemo(() => markets.filter((m) => m.baseSymbol.toUpperCase() !== "TEST"), [markets]);

  const themes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of live) counts.set(m.theme, (counts.get(m.theme) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }, [live]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = live.filter(
      (m) =>
        (theme === "all" || m.theme === theme) &&
        (!q ||
          m.name.toLowerCase().includes(q) ||
          m.baseName.toLowerCase().includes(q) ||
          m.entityId.toLowerCase().includes(q)),
    );
    return filtered.sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (typeof av === "string" && typeof bv === "string") return av.localeCompare(bv) * sort.dir;
      return ((av as number) - (bv as number)) * sort.dir;
    });
  }, [live, query, theme, sort]);

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 }));
  }

  const up = live.filter((m) => m.change24hPct > 0).length;
  const down = live.filter((m) => m.change24hPct < 0).length;

  return (
    <>
      <section className="hero hero-compact">
        <div className="eyebrow">Markets · Exotic</div>
        <h1 className="page-title">The frontier board</h1>
        <p className="lede">
          {live.length} perpetual markets on non-US and pre-IPO AI, robotics and semiconductor names.
          {live.length > 0 && (
            <>
              {" "}
              <span className="nowrap">
                <span className="pos">{up} up</span>, <span className="neg">{down} down</span> over 24h.
              </span>
            </>
          )}
        </p>
      </section>

      <section className="section tight">
        <div className="toolbar">
          <label className="search">
            <SearchIcon />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search markets"
              aria-label="Search markets"
            />
          </label>
          <div className="chips" role="group" aria-label="Filter by theme">
            <button className={theme === "all" ? "on" : ""} onClick={() => setTheme("all")}>
              All
            </button>
            {themes.map((t) => (
              <button key={t} className={theme === t ? "on" : ""} onClick={() => setTheme(t)}>
                {themeLabel(t)}
              </button>
            ))}
          </div>
        </div>

        <div className="table">
          <div className="m-row m-head">
            {COLUMNS.map((c) => (
              <button
                key={c.key}
                className={`th ${c.cls ?? ""} ${sort.key === c.key ? "sorted" : ""}`}
                onClick={() => toggleSort(c.key)}
                aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
              >
                {c.label}
                <span className="sort-ind">{sort.key === c.key ? (sort.dir === 1 ? "↑" : "↓") : ""}</span>
              </button>
            ))}
          </div>
          {loading && live.length === 0 &&
            Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="m-row skeleton-row">
                <span className="skeleton" />
              </div>
            ))}
          {!loading && rows.length === 0 && <div className="empty">No markets match.</div>}
          {rows.map((m) => (
            <div key={m.orderbookId} className="m-row">
              <div className="asset">
                <div className="asset-line">
                  <span className="asset-name">{marketName(m.name)}</span>
                  {held.has(m.entityId) && <span className="tag held">Held</span>}
                </div>
                <div className="cell-sub">
                  {marketSub(m.baseName)} · {themeLabel(m.theme)} · {m.geo}
                </div>
              </div>
              <div className="r num">{price(m.markPrice)}</div>
              <div className={`r num ${tone(m.change24hPct)}`}>{pct(m.change24hPct)}</div>
              <div className="r num hide-sm">{compactUsd(m.volume24hUsd)}</div>
              <div className="r num hide-sm">{compactUsd(m.openInterestUsd)}</div>
              <div className={`r num hide-md ${tone(m.longCarryAprPct)}`}>{pct(m.longCarryAprPct, 1)}</div>
              <div className="r num hide-md muted">{m.maxLeverage}×</div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
