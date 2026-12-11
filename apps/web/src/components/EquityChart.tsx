import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { shortDate } from "../lib/format";

export interface SeriesPoint {
  t: number;
  v: number;
}

const PAD_T = 14;
const PAD_B = 14;

/** Keeps the path light on long histories: at most ~1 point per 2px. */
function downsample(points: SeriesPoint[], width: number): SeriesPoint[] {
  const max = Math.max(2, Math.floor(width / 2));
  if (points.length <= max) return points;
  const stride = points.length / max;
  const out: SeriesPoint[] = [];
  for (let i = 0; i < max; i++) out.push(points[Math.floor(i * stride)]!);
  out[out.length - 1] = points[points.length - 1]!;
  return out;
}

export function EquityChart({
  points,
  height = 200,
  onHover,
}: {
  points: SeriesPoint[];
  height?: number;
  onHover?: (p: SeriesPoint | null) => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    if (width <= 0 || points.length === 0) return null;
    const pts = downsample(points, width);
    const n = pts.length;
    let lo = Math.min(...pts.map((p) => p.v));
    let hi = Math.max(...pts.map((p) => p.v));
    const flat = hi - lo < Math.max(Math.abs(hi) * 0.002, 0.01);
    if (flat) {
      // No movement yet: sit the line low and quiet instead of mid-plot over a slab of fill.
      const c = (hi + lo) / 2;
      const d = Math.max(Math.abs(c) * 0.02, 1);
      lo = c - d * 0.5;
      hi = c + d * 1.5;
    } else {
      const pad = (hi - lo) * 0.14;
      lo -= pad;
      hi += pad;
    }
    const t0 = pts[0]!.t;
    const t1 = pts[n - 1]!.t;
    const span = t1 - t0;
    const innerH = height - PAD_T - PAD_B;
    const x = (t: number) => (n === 1 || span <= 0 ? width : ((t - t0) / span) * width);
    const y = (v: number) => PAD_T + (1 - (v - lo) / (hi - lo)) * innerH;

    const coords =
      n === 1 || span <= 0
        ? [
            [0, y(pts[n - 1]!.v)],
            [width, y(pts[n - 1]!.v)],
          ]
        : pts.map((p) => [x(p.t), y(p.v)]);
    const line = coords.map(([cx, cy], i) => `${i ? "L" : "M"}${cx!.toFixed(1)} ${cy!.toFixed(1)}`).join(" ");
    const area = `${line} L${width} ${height} L0 ${height} Z`;
    const baseY = y(pts[0]!.v);
    return { pts, x, y, line, area, baseY, flat, single: n === 1 || span <= 0 };
  }, [points, width, height]);

  function pick(clientX: number) {
    if (!geo || geo.single || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const px = clientX - rect.left;
    let best = 0;
    let bestD = Infinity;
    geo.pts.forEach((p, i) => {
      const d = Math.abs(geo.x(p.t) - px);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    setHover(best);
    onHover?.(geo.pts[best]!);
  }

  function clear() {
    setHover(null);
    onHover?.(null);
  }

  const hp = geo && hover !== null ? geo.pts[hover] : null;
  const last = geo ? geo.pts[geo.pts.length - 1]! : null;
  const lastX = geo && last ? (geo.single ? width : geo.x(last.t)) : 0;

  return (
    <div className="chart">
      <div
        ref={wrapRef}
        className="chart-plot"
        style={{ height }}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={clear}
      >
        {geo && (
          <svg width={width} height={height} aria-hidden="true">
            {!geo.flat && (
              <>
                <line x1={0} x2={width} y1={geo.baseY} y2={geo.baseY} className="chart-base" />
                <path d={geo.area} className="chart-area" />
              </>
            )}
            <path d={geo.line} className="chart-line" />
            {hp ? (
              <>
                <line
                  x1={geo.x(hp.t)}
                  x2={geo.x(hp.t)}
                  y1={0}
                  y2={height}
                  className="chart-cursor"
                />
                <circle cx={geo.x(hp.t)} cy={geo.y(hp.v)} r={4} className="chart-dot" />
              </>
            ) : (
              last && (
                <circle
                  cx={Math.min(lastX, width - 4)}
                  cy={geo.y(last.v)}
                  r={3.5}
                  className="chart-dot"
                />
              )
            )}
          </svg>
        )}
      </div>
      {points.length > 1 && points[points.length - 1]!.t - points[0]!.t > 864e5 && (
        <div className="chart-axis">
          <span>{shortDate(new Date(points[0]!.t).toISOString())}</span>
          <span>{shortDate(new Date(points[points.length - 1]!.t).toISOString())}</span>
        </div>
      )}
    </div>
  );
}
