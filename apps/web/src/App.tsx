import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Conviction, ExoticMarketSummary, HoldingRow, PortfolioView } from "@lucre/types";
import { AuthScreen } from "./AuthScreen";
import { LucreMark, SyncIcon } from "./components/Brand";
import { ThesisSheet } from "./components/ThesisSheet";
import { signOut } from "./lib/auth";
import { relativeTime } from "./lib/format";
import { Markets } from "./views/Markets";
import { Overview } from "./views/Overview";
import { Perps } from "./views/Perps";

type Tab = "overview" | "perps" | "markets";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "perps", label: "Perps" },
  { id: "markets", label: "Markets" },
];

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

function tabFromHash(): Tab {
  const h = window.location.hash.replace("#", "");
  return h === "perps" || h === "markets" ? h : "overview";
}

export function App() {
  const [authState, setAuthState] = useState<"checking" | "unauthenticated" | "cloud" | "local">("checking");
  const [user, setUser] = useState<SessionUser | null>(null);

  const [tab, setTabState] = useState<Tab>(tabFromHash);
  const [includePaper, setIncludePaper] = useState(false);
  const [portfolio, setPortfolio] = useState<PortfolioView | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [markets, setMarkets] = useState<ExoticMarketSummary[]>([]);
  const [marketsLoading, setMarketsLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ text: string; kind: "ok" | "error" } | null>(null);
  const [editing, setEditing] = useState<HoldingRow | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [, setNow] = useState(Date.now());
  const lastLoad = useRef(0);

  const apiBase = authState === "local" ? "/api" : "/v1";
  const authed = authState === "cloud" || authState === "local";

  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    window.history.replaceState(null, "", t === "overview" ? window.location.pathname : `#${t}`);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onHash = () => setTabState(tabFromHash());
    const onScroll = () => setScrolled(window.scrollY > 4);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("scroll", onScroll, { passive: true });
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("scroll", onScroll);
      clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.kind === "error" ? 6000 : 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const checkSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch("/v1/session", { credentials: "include" });
      if (res.ok) {
        const body = (await res.json()) as { data: { user: SessionUser } | null };
        if (body.data?.user) {
          setUser(body.data.user);
          setAuthState("cloud");
          return true;
        }
        setUser(null);
        setAuthState("unauthenticated");
        return false;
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

  const loadPortfolio = useCallback(async (paper: boolean, base: string) => {
    try {
      const res = await fetch(`${base}/portfolio?paper=${paper ? "1" : "0"}`, { credentials: "include" });
      if (res.status === 401) {
        setUser(null);
        setAuthState("unauthenticated");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPortfolio((await res.json()) as PortfolioView);
      setLoadFailed(false);
      lastLoad.current = Date.now();
    } catch {
      setLoadFailed(true);
      setToast({ text: "Couldn’t load the ledger.", kind: "error" });
    }
  }, []);

  useEffect(() => {
    if (authed) void loadPortfolio(includePaper, apiBase);
  }, [authed, includePaper, apiBase, loadPortfolio]);

  // Server syncs on a schedule; pick up fresh snapshots when the tab regains focus.
  useEffect(() => {
    if (!authed) return;
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current > 120_000) {
        void loadPortfolio(includePaper, apiBase);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [authed, includePaper, apiBase, loadPortfolio]);

  useEffect(() => {
    if (!authed || tab !== "markets" || markets.length > 0) return;
    setMarketsLoading(true);
    fetch(`${apiBase}/markets`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { markets?: ExoticMarketSummary[] } | null) => {
        if (d?.markets) setMarkets(d.markets);
      })
      .catch(() => setToast({ text: "Couldn’t load Exotic markets.", kind: "error" }))
      .finally(() => setMarketsLoading(false));
  }, [authed, apiBase, tab, markets.length]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [menuOpen]);

  async function handleSync() {
    setSyncing(true);
    try {
      const res = await fetch(`${apiBase}/sync`, { method: "POST", credentials: "include" });
      if (res.status === 401) {
        setUser(null);
        setAuthState("unauthenticated");
        return;
      }
      if (!res.ok) throw new Error(`Sync failed (${res.status})`);
      const data = (await res.json()) as { portfolio: PortfolioView };
      if (includePaper) await loadPortfolio(true, apiBase);
      else setPortfolio(data.portfolio);
      lastLoad.current = Date.now();
      setToast({ text: "Venues synced", kind: "ok" });
    } catch (err) {
      setToast({ text: err instanceof Error ? err.message : "Sync failed", kind: "error" });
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

  const closeSheet = useCallback(() => setEditing(null), []);

  async function saveThesis(v: { summary: string; exitCondition?: string; conviction: Conviction }) {
    if (!editing) return false;
    const res = await fetch(`${apiBase}/thesis`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entityId: editing.entityId, ...v }),
    }).catch(() => null);
    if (!res?.ok) return false;
    await loadPortfolio(includePaper, apiBase);
    setEditing(null);
    setToast({ text: "Thesis saved to ledger", kind: "ok" });
    return true;
  }

  async function removeThesis() {
    if (!editing) return false;
    const res = await fetch(`${apiBase}/thesis/${encodeURIComponent(editing.entityId)}`, {
      method: "DELETE",
      credentials: "include",
    }).catch(() => null);
    if (!res?.ok) return false;
    await loadPortfolio(includePaper, apiBase);
    setEditing(null);
    setToast({ text: "Thesis removed", kind: "ok" });
    return true;
  }

  const held = useMemo(() => new Set(portfolio?.holdings.map((h) => h.entityId) ?? []), [portfolio]);
  const lastSync = useMemo(
    () =>
      portfolio?.venues.reduce<string | null>((acc, v) => (!acc || v.syncedAt > acc ? v.syncedAt : acc), null) ??
      null,
    [portfolio],
  );
  const stale = lastSync ? Date.now() - Date.parse(lastSync) > 6 * 3_600_000 : true;

  if (authState === "checking") {
    return (
      <div className="boot" aria-label="Loading">
        <LucreMark size={32} />
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return <AuthScreen onAuthenticated={checkSession} />;
  }

  const p = portfolio;
  const initials = (user?.name || user?.email || "L")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");

  return (
    <div className="app">
      <header className={`topbar ${scrolled ? "scrolled" : ""}`}>
        <div className="wrap topbar-inner">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setTab("overview");
            }}
          >
            <LucreMark size={24} />
            <span className="wordmark">Lucre</span>
          </a>

          <nav className="nav" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                className={tab === t.id ? "on" : ""}
                aria-current={tab === t.id ? "page" : undefined}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="topbar-right">
            <span className={`sync-state ${stale ? "stale" : ""}`} title={lastSync ?? undefined}>
              <i />
              <span className="hide-sm">{lastSync ? `Synced ${relativeTime(lastSync)}` : "Not synced"}</span>
            </span>
            <button className="btn btn-ghost btn-sm" disabled={syncing} onClick={handleSync}>
              <SyncIcon spinning={syncing} />
              <span className="hide-sm">{syncing ? "Syncing" : "Sync"}</span>
            </button>
            {authState === "cloud" ? (
              <div className="menu-wrap">
                <button
                  className="avatar"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen((v) => !v);
                  }}
                  title={user?.email}
                >
                  {initials}
                </button>
                {menuOpen && (
                  <div className="menu" role="menu" onClick={(e) => e.stopPropagation()}>
                    <div className="menu-id">
                      <div>{user?.name || "Signed in"}</div>
                      <div className="muted small">{user?.email}</div>
                    </div>
                    <button role="menuitem" onClick={handleSignOut}>
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <span className="local-badge">Local</span>
            )}
          </div>
        </div>
      </header>

      <main className="wrap page">
        {!p ? (
          loadFailed ? (
            <section className="hero">
              <div className="eyebrow">Ledger</div>
              <h1 className="page-title">No ledger data yet</h1>
              <p className="lede">
                Run a sync to pull balances from Exotic and Alpaca. Locally, use{" "}
                <code>pnpm lucre sync</code>.
              </p>
              <button className="btn btn-dark" onClick={handleSync} disabled={syncing}>
                <SyncIcon spinning={syncing} /> Sync venues
              </button>
            </section>
          ) : (
            <section className="hero" aria-busy="true">
              <div className="skeleton sk-eyebrow" />
              <div className="skeleton sk-hero" />
              <div className="skeleton sk-chart" />
            </section>
          )
        ) : tab === "overview" ? (
          <Overview p={p} includePaper={includePaper} onTogglePaper={setIncludePaper} onEditThesis={setEditing} />
        ) : tab === "perps" ? (
          <Perps radar={p.perpRadar} />
        ) : (
          <Markets markets={markets} loading={marketsLoading} held={held} />
        )}

        {p && (
          <footer className="foot">
            <span className="mono">
              {p.eventCount} events · head {p.chainHead?.slice(0, 12) ?? "—"}
            </span>
            <span>SHA-256 hash-chained ledger</span>
          </footer>
        )}
      </main>

      {editing && <ThesisSheet row={editing} onClose={closeSheet} onSave={saveThesis} onRemove={removeThesis} />}

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
