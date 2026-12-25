"use client";
import { useEffect, useRef, useState } from "react";
import { useMobile } from "@/components/mobile/use-mobile";

// One-series column chart over time (Google Ads history and the overview
// trend). Thin columns from one baseline with a 4px rounded top, hairline
// grid, clean y-ticks, a hover/focus tooltip per column and a table view
// elsewhere on the page (values never live in the tooltip alone).

export type Point = { key: string; label: string; value: number };

function niceMax(max: number) {
  if (max <= 0) return 1;
  const step = Math.pow(10, Math.floor(Math.log10(max / 4)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step * 4 >= max) return m * step * 4;
  return step * 40;
}

const column = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

export function ColumnChart({ points, format, axisFormat, height = 240, label }: { points: Point[]; format: (v: number) => string; axisFormat?: (v: number) => string; height?: number; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  // Measured first (0 until then), so the chart never widens its container.
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const mobile = useMobile();
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    setWidth(Math.max(240, el.clientWidth));
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const left = 56;
  const right = 8;
  const top = 12;
  const bottom = 28;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const band = plotW / Math.max(1, points.length);
  const barW = Math.max(2, Math.min(24, band - 2));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const fmtAxis = axisFormat || format;
  // A few x labels: first, middle, last (never one per column).
  const labelAt = new Set(points.length <= 6 ? points.map((_, i) => i) : [0, Math.floor((points.length - 1) / 2), points.length - 1]);
  // On a phone only the first and last label, so they never lie on each other.
  const few = points.length > 2 && width < (mobile ? 420 : 560);
  if (few) for (let i = 1; i < points.length - 1; i++) labelAt.delete(i);
  const atEdge = few || points.length > 6;
  const a = active !== null ? points[active] : null;

  if (!width) return <div className="adc" ref={box} style={{ height }} />;
  return (
    <div className="adc" ref={box}>
      <svg width={width} height={height} role="img" aria-label={label} onPointerLeave={(e) => (!mobile || e.pointerType === "mouse") && setActive(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} className="adc-grid" />
            <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="adc-tick">
              {fmtAxis(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const h = Math.max(p.value > 0 ? 2 : 0, (p.value / max) * plotH);
          const cx = left + band * i + band / 2;
          return (
            <g key={p.key}>
              {/* Hit target: the whole band, taller than the column. */}
              <rect
                x={left + band * i}
                y={top}
                width={band}
                height={plotH}
                className="adc-hit"
                tabIndex={0}
                role="graphics-symbol"
                aria-label={`${p.label}: ${format(p.value)}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
              {h > 0 && <path d={column(cx - barW / 2, top + plotH - h, barW, h)} className={"adc-bar" + (active === i ? " is-active" : "")} />}
              {labelAt.has(i) && (
                <text x={cx} y={height - 8} textAnchor={i === 0 && atEdge ? "start" : i === points.length - 1 && atEdge ? "end" : "middle"} className="adc-tick">
                  {few ? p.label.replace(/^Week van /, "").replace(/ \d{4}$/, "") : p.label}
                </text>
              )}
            </g>
          );
        })}
        <line x1={left} x2={width - right} y1={top + plotH} y2={top + plotH} className="adc-axis" />
      </svg>
      {a && active !== null && (
        <div className="adc-tip" style={{ left: Math.min(width - 150, Math.max(0, left + band * active + band / 2 - 70)), top: Math.max(0, y(a.value) - 56) }} aria-hidden="true">
          <strong>{format(a.value)}</strong>
          <span>{a.label}</span>
        </div>
      )}
    </div>
  );
}
