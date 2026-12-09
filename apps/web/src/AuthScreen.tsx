import React, { useEffect, useRef, useState } from "react";
import { registerPasskey, signInWithPasskey } from "./lib/auth";

function errMessage(
  error: { message?: string; statusText?: string; code?: string } | null | undefined,
  fallback: string,
): string {
  return error?.message || error?.statusText || error?.code || fallback;
}

function FingerprintIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
      <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
      <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
      <path d="M2 12a10 10 0 0 1 18-6" />
      <path d="M2 16h.01" />
      <path d="M21.8 16c.2-2 .131-5.354 0-6" />
      <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
      <path d="M8.65 22c.21-.66.45-1.32.57-2" />
      <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className="rm-spin"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

function LucreMark() {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 44 44"
      fill="none"
      className="rm-auth-logo"
      aria-hidden="true"
    >
      <rect width="44" height="44" rx="9" fill="#111111" />
      <path
        d="M14 12V32H30"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="square"
      />
      <circle cx="29" cy="15" r="3" fill="#D4B886" />
    </svg>
  );
}

function LedgerStage() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let W = 0;
    let H = 0;
    let raf = 0;
    let disposed = false;
    let t = 0;

    const white = (a: number) => `rgba(255,255,255,${a})`;
    const gold = (a: number) => `rgba(212,184,134,${a})`;

    function resize() {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();

    const venues = [
      { label: "EXOTIC · PERPS", phase: 0.0, amp: 0.12, color: gold(0.88) },
      { label: "ALPACA · SPOT", phase: 1.9, amp: 0.08, color: white(0.75) },
      { label: "LEDGER · NAV", phase: 3.4, amp: 0.06, color: white(0.32) },
    ];

    function frame(dt: number) {
      t += dt;
      ctx!.clearRect(0, 0, W, H);

      const padX = Math.max(40, W * 0.09);
      const padY = Math.max(64, H * 0.16);
      const plotW = Math.max(100, W - padX * 2);
      const plotH = Math.max(100, H - padY * 2);

      // Subtle coordinate grid
      ctx!.strokeStyle = white(0.08);
      ctx!.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = Math.round(padY + (plotH * i) / 4) + 0.5;
        ctx!.beginPath();
        ctx!.moveTo(padX, y);
        ctx!.lineTo(padX + plotW, y);
        ctx!.stroke();
      }
      for (let i = 0; i <= 6; i++) {
        const x = Math.round(padX + (plotW * i) / 6) + 0.5;
        ctx!.beginPath();
        ctx!.moveTo(x, padY);
        ctx!.lineTo(x, padY + plotH);
        ctx!.stroke();
      }

      // Animated look-through exposure curves
      venues.forEach((v, idx) => {
        ctx!.strokeStyle = v.color;
        ctx!.lineWidth = idx === 0 ? 1.5 : 1.1;
        ctx!.beginPath();
        const steps = 96;
        let lastX = padX;
        let lastY = padY + plotH * 0.5;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = padX + u * plotW;
          const drift = -0.18 * (u - 0.5);
          const wave =
            Math.sin(u * 6.5 + t * 0.55 + v.phase) * v.amp +
            Math.cos(u * 13.0 - t * 0.35 + v.phase * 1.4) * (v.amp * 0.35);
          const y = padY + plotH * (0.48 + idx * 0.08 + drift + wave);
          if (s === 0) ctx!.moveTo(x, y);
          else ctx!.lineTo(x, y);
          lastX = x;
          lastY = y;
        }
        ctx!.stroke();

        // Live beacon dot at head
        ctx!.fillStyle = v.color;
        ctx!.beginPath();
        ctx!.arc(lastX, lastY, idx === 0 ? 3 : 2.2, 0, Math.PI * 2);
        ctx!.fill();
      });

      // Moving vertical scanline cursor
      const scanU = (t * 0.09) % 1;
      const scanX = padX + scanU * plotW;
      ctx!.setLineDash([4, 4]);
      ctx!.strokeStyle = white(0.24);
      ctx!.lineWidth = 1;
      ctx!.beginPath();
      ctx!.moveTo(scanX, padY);
      ctx!.lineTo(scanX, padY + plotH);
      ctx!.stroke();
      ctx!.setLineDash([]);

      // Corner brackets + telemetry stamps (Robomart stage grammar)
      const inset = 16;
      const arm = 20;
      ctx!.strokeStyle = white(0.28);
      ctx!.lineWidth = 1;
      const cnr = (x: number, y: number, dx: number, dy: number) => {
        ctx!.beginPath();
        ctx!.moveTo(x + dx * arm, y);
        ctx!.lineTo(x, y);
        ctx!.lineTo(x, y + dy * arm);
        ctx!.stroke();
      };
      cnr(inset, inset, 1, 1);
      cnr(W - inset, inset, -1, 1);
      cnr(inset, H - inset, 1, -1);
      cnr(W - inset, H - inset, -1, -1);

      ctx!.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx!.fillStyle = white(0.42);
      ctx!.textAlign = "left";
      ctx!.fillText("LUCRE   UNIFIED PERSONAL LEDGER", inset + 12, H - inset - 8);
      ctx!.textAlign = "right";
      ctx!.fillStyle = gold(0.65);
      ctx!.fillText("ALPACA + EXOTIC · SHA-256 CHAIN", W - inset - 12, H - inset - 8);
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      t = 1.4;
      frame(0);
      return;
    }

    let last = performance.now();
    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      frame(dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onResize = () => resize();
    window.addEventListener("resize", onResize);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 220,
        background: "#0a0a0a",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={ref}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
    </div>
  );
}

export function AuthScreen({
  onAuthenticated,
}: {
  onAuthenticated: () => Promise<boolean> | boolean;
}) {
  const params = new URLSearchParams(window.location.search);
  const initialEmail = params.get("email") ?? "";
  const initialSetup = params.get("setup") ?? "";
  const hasSetupLink = Boolean(initialEmail && initialSetup);

  const [email, setEmail] = useState(initialEmail);
  const [setupCode, setSetupCode] = useState(initialSetup);
  const [mode, setMode] = useState<"signin" | "register">(
    hasSetupLink ? "register" : "signin",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error: authErr } = await signInWithPasskey();
      if (authErr) throw authErr;
      if (window.location.search) {
        window.history.replaceState({}, "", "/");
      }
      const ok = await onAuthenticated();
      if (!ok) {
        setError("Passkey verified, but this account is not authorized.");
        setLoading(false);
      }
    } catch (err) {
      setError(
        errMessage(err as { message?: string }, "Passkey sign-in failed"),
      );
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim() || !setupCode.trim()) {
      setError("Email and setup code are required");
      return;
    }
    setLoading(true);
    try {
      const { error: regErr } = await registerPasskey(
        email.trim(),
        setupCode.trim(),
      );
      if (regErr) throw regErr;
      setNotice("Passkey registered. Sign in with your passkey now.");
      setSetupCode("");
      setMode("signin");
      if (window.location.search) {
        window.history.replaceState({}, "", "/");
      }
    } catch (err) {
      setError(
        errMessage(err as { message?: string }, "Passkey registration failed"),
      );
    } finally {
      setLoading(false);
    }
  }

  const year = new Date().getFullYear();

  return (
    <main className="rm-auth-shell">
      <style>{AUTH_SHELL_CSS}</style>
      <section className="rm-auth-form" aria-label="Sign in">
        <div className="rm-auth-form-main">
          <LucreMark />
          <div className="rm-auth-kicker">Private Ledger</div>
          <h1 className="rm-auth-title">Lucre</h1>
          <p className="rm-auth-sub">
            Personal investment cockpit across US equities and frontier perpetuals.
          </p>

          {error && <div className="rm-auth-pill">{error}</div>}
          {notice && <div className="rm-auth-pill">{notice}</div>}

          {mode === "signin" ? (
            <form onSubmit={handleSignIn} className="rm-auth-stack">
              <button
                type="submit"
                className="rm-auth-btn"
                disabled={loading}
              >
                {loading ? <SpinnerIcon /> : <FingerprintIcon />}
                Sign in with passkey
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="rm-auth-stack">
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rm-auth-input"
                autoComplete="email"
              />
              <input
                type="text"
                placeholder={hasSetupLink ? "Setup code from link" : "Setup code"}
                value={setupCode}
                onChange={(e) => setSetupCode(e.target.value)}
                className="rm-auth-input"
                autoComplete="off"
              />
              <button
                type="submit"
                className="rm-auth-btn"
                disabled={loading || !email.trim() || !setupCode.trim()}
              >
                {loading ? <SpinnerIcon /> : <FingerprintIcon />}
                Register passkey
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
              setMode((m) => (m === "signin" ? "register" : "signin"));
            }}
            className="rm-auth-toggle"
          >
            {mode === "signin"
              ? "First time? Register with a setup code"
              : "Already registered? Sign in"}
          </button>
        </div>

        <footer className="rm-auth-form-foot">
          <span>Private · © {year} Lucre</span>
          <a href="https://lucre.dev" target="_blank" rel="noopener noreferrer">
            lucre.dev
          </a>
        </footer>
      </section>

      <aside className="rm-auth-stage">
        <LedgerStage />
      </aside>
    </main>
  );
}

const AUTH_SHELL_CSS = `
  .rm-auth-shell {
    position: fixed;
    inset: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    background: #ffffff;
    color: #111111;
    font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif;
  }
  .rm-auth-logo {
    display: block;
    width: 44px;
    height: 44px;
    margin: 0 0 12px 0;
  }
  .rm-auth-kicker {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #6b6b6b;
  }
  .rm-auth-title {
    margin: 4px 0 6px;
    font-size: 28px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #111111;
    line-height: 1.15;
  }
  .rm-auth-sub {
    margin: 0 0 22px;
    max-width: 360px;
    font-size: 14px;
    line-height: 1.5;
    color: #6b6b6b;
  }
  .rm-auth-form {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
    box-sizing: border-box;
    padding: 48px 56px 28px;
  }
  .rm-auth-form-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    max-width: 400px;
    width: 100%;
    margin: 0 auto;
    box-sizing: border-box;
  }
  .rm-auth-stack {
    width: 100%;
    max-width: 360px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .rm-auth-input {
    height: 40px;
    width: 100%;
    max-width: 310px;
    border-radius: 8px;
    border: 1.5px solid #111111;
    background: #ffffff;
    padding: 0 12px;
    font-size: 13px;
    color: #111111;
    outline: none;
    font-family: inherit;
  }
  .rm-auth-input::placeholder {
    color: #6b6b6b;
  }
  .rm-auth-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 40px;
    width: 100%;
    max-width: 310px;
    padding: 0 18px;
    border-radius: 8px;
    border: 1.5px solid #111111;
    background: #111111;
    color: #ffffff;
    font-size: 13px;
    font-weight: 500;
    font-family: inherit;
    cursor: pointer;
    transition: opacity 0.15s ease;
  }
  .rm-auth-btn:hover:not(:disabled) {
    opacity: 0.9;
  }
  .rm-auth-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .rm-auth-pill {
    margin-bottom: 12px;
    max-width: 310px;
    width: 100%;
    border-radius: 8px;
    background: #efefef;
    padding: 8px 10px;
    font-size: 12px;
    color: #111111;
  }
  .rm-auth-toggle {
    margin-top: 16px;
    background: none;
    border: none;
    padding: 0;
    font-size: 12px;
    color: #6b6b6b;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
    font-family: inherit;
  }
  .rm-auth-toggle:hover {
    color: #111111;
  }
  .rm-auth-form-foot {
    flex-shrink: 0;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 16px;
    max-width: 400px;
    width: 100%;
    margin: 0 auto;
    padding-top: 24px;
    font-size: 11px;
    letter-spacing: 0.04em;
    color: #a3a3a3;
  }
  .rm-auth-form-foot a {
    color: #a3a3a3;
    text-decoration: none;
  }
  .rm-auth-form-foot a:hover {
    color: #111111;
  }
  .rm-auth-stage {
    position: relative;
    min-height: 0;
    height: 100%;
  }
  .rm-spin {
    animation: rmSpin 0.9s linear infinite;
  }
  @keyframes rmSpin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  @media (max-width: 860px) {
    .rm-auth-shell {
      grid-template-columns: 1fr;
      grid-template-rows: minmax(200px, 32vh) 1fr;
      overflow: auto;
    }
    .rm-auth-stage {
      order: -1;
      min-height: 200px;
    }
    .rm-auth-form {
      padding: 28px 24px 24px;
      height: auto;
    }
    .rm-auth-form-main {
      flex: none;
      justify-content: flex-start;
      max-width: 440px;
    }
    .rm-auth-form-foot {
      max-width: 440px;
    }
  }
`;
