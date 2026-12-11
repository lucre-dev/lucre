import React, { useEffect, useState } from "react";
import { registerPasskey, signInWithPasskey } from "./lib/auth";
import { FingerprintIcon, LucreMark, Spinner } from "./components/Brand";

function errMessage(
  error: { message?: string; statusText?: string; code?: string } | null | undefined,
  fallback: string,
): string {
  return error?.message || error?.statusText || error?.code || fallback;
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
    <main className="auth">
      <div className="auth-col">
        <header className="auth-brand">
          <LucreMark size={26} />
          <span className="wordmark">Lucre</span>
        </header>

        <section className="auth-main" aria-label={mode === "signin" ? "Sign in" : "Register passkey"}>
          <div className="eyebrow">Private ledger</div>
          <h1 className="auth-title">
            Every position.
            <br />
            One ledger.
          </h1>
          <p className="auth-lede">
            US equities, frontier perpetuals and private holdings, reconciled into a single
            hash-chained record.
          </p>

          {error && (
            <div className="auth-note error" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="auth-note" role="status">
              {notice}
            </div>
          )}

          {mode === "signin" ? (
            <form onSubmit={handleSignIn} className="auth-form">
              <button type="submit" className="btn btn-dark btn-lg" disabled={loading}>
                {loading ? <Spinner /> : <FingerprintIcon />}
                Sign in with passkey
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="auth-form">
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@domain.com"
                />
              </label>
              <label className="field">
                <span>Setup code</span>
                <input
                  type="text"
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value)}
                  autoComplete="off"
                  placeholder={hasSetupLink ? "From your invite link" : "From your invite"}
                />
              </label>
              <button
                type="submit"
                className="btn btn-dark btn-lg"
                disabled={loading || !email.trim() || !setupCode.trim()}
              >
                {loading ? <Spinner /> : <FingerprintIcon />}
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
            className="auth-toggle"
          >
            {mode === "signin" ? "First time here? Register with a setup code" : "Already registered? Sign in"}
          </button>
        </section>

        <footer className="auth-foot">
          <span>Passkey only · SHA-256 chained</span>
          <span>© {year} Lucre</span>
        </footer>
      </div>
    </main>
  );
}
