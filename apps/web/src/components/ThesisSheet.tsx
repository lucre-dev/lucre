import { useEffect, useRef, useState } from "react";
import type { Conviction, HoldingRow } from "@lucre/types";
import { signedUsd, themeLabel, tone, usd } from "../lib/format";

const LEVELS: Conviction[] = ["high", "medium", "low"];

export function ThesisSheet({
  row,
  onClose,
  onSave,
  onRemove,
}: {
  row: HoldingRow;
  onClose: () => void;
  onSave: (v: { summary: string; exitCondition?: string; conviction: Conviction }) => Promise<boolean>;
  onRemove: () => Promise<boolean>;
}) {
  const [summary, setSummary] = useState(row.thesis?.summary ?? "");
  const [exit, setExit] = useState(row.thesis?.exitCondition ?? "");
  const [conviction, setConviction] = useState<Conviction>(row.thesis?.conviction ?? "high");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!summary.trim()) return;
    setBusy(true);
    setError(null);
    const ok = await onSave({
      summary: summary.trim(),
      exitCondition: exit.trim() || undefined,
      conviction,
    });
    setBusy(false);
    if (!ok) setError("Could not write to the ledger. Try again.");
  }

  async function remove() {
    setBusy(true);
    setError(null);
    const ok = await onRemove();
    setBusy(false);
    if (!ok) setError("Could not remove the thesis.");
  }

  return (
    <div className="overlay" onMouseDown={onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="thesis-title"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="sheet-head">
          <div className="eyebrow">Thesis</div>
          <h2 id="thesis-title">{row.name}</h2>
          <div className="sheet-meta num">
            <span className="ticker">{row.entityId}</span>
            <span>{themeLabel(row.theme)} · {row.geo}</span>
            <span>{usd(row.totalNotionalUsd)}</span>
            <span className={tone(row.totalUnrealizedPnlUsd)}>{signedUsd(row.totalUnrealizedPnlUsd)}</span>
          </div>
        </div>

        <label className="field">
          <span>Why you own it</span>
          <textarea
            ref={first}
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Low-cost humanoid and quadruped leader with a real manufacturing moat."
            required
          />
        </label>
        <label className="field">
          <span>What would break it</span>
          <input
            value={exit}
            onChange={(e) => setExit(e.target.value)}
            placeholder="Margin collapse, or valuation above 30× revenue"
          />
        </label>
        <div className="field">
          <span>Conviction</span>
          <div className="seg seg-wide" role="radiogroup" aria-label="Conviction">
            {LEVELS.map((l) => (
              <button
                type="button"
                key={l}
                role="radio"
                aria-checked={conviction === l}
                className={conviction === l ? "on" : ""}
                onClick={() => setConviction(l)}
              >
                {l[0]!.toUpperCase() + l.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="sheet-foot">
          {row.thesis ? (
            <button type="button" className="btn btn-quiet danger" disabled={busy} onClick={remove}>
              Remove thesis
            </button>
          ) : (
            <span className="muted small">Appended to the hash-chained ledger.</span>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-dark" disabled={busy || !summary.trim()}>
              {busy ? "Saving…" : "Save thesis"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
