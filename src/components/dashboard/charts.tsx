"use client";
// Small, dependency-free SVG charts for the dashboard. Every chart has an
// accessible text summary (aria-label or a visually hidden table) so the
// numbers are never only visible as shapes.
import { useId, useState, type PointerEvent } from "react";
import { MOBILE } from "@/components/mobile/use-mobile";

const PALETTE = ["#6d28d9", "#0ea5e9", "#f59e0b", "#10b981", "#ef4444", "#a78bfa", "#64748b", "#ec4899"];
export const chartColor = (i: number) => PALETTE[i % PALETTE.length];

function path(values: number[], w: number, h: number, pad = 2) {
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  return values.map((v, i) => [i * step, h - pad - (v / max) * (h - pad * 2)] as const);
}

export function Sparkline({ values, tone = "neutral" }: { values: number[]; tone?: "good" | "bad" | "neutral" }) {
  if (values.length < 2) return null;
  const pts = path(values, 100, 28);
  return (
    <svg className={"dv-spark is-" + tone} viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** On a phone a tap on a chart shows the numbers of that point below it. */
function useTap(count: number) {
  const [at, setAt] = useState<number | null>(null);
  const onPointerUp = (e: PointerEvent<Element>) => {
    if (e.pointerType === "mouse" || !window.matchMedia(MOBILE).matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.min(count - 1, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * (count - 1))));
    setAt((old) => (old === i ? null : i));
  };
  return [at !== null && at < count ? at : null, onPointerUp] as const;
}

/** Area/line chart with a few x labels and y gridlines. */
export function AreaChart({ series, labels, height = 180, format = (n: number) => String(n), name }: {
  series: { label: string; values: number[]; color?: string }[];
  labels: string[];
  height?: number;
  format?: (n: number) => string;
  name: string;
}) {
  const gid = useId().replace(/:/g, "");
  const w = 600;
  const h = height;
  const all = series.flatMap((s) => s.values);
  const max = Math.max(1, ...all);
  const nice = niceMax(max);
  const len = Math.max(...series.map((s) => s.values.length));
  const [tapped, onPointerUp] = useTap(len);
  if (len < 2) return null;
  const x = (i: number) => (i / (len - 1)) * w;
  const y = (v: number) => h - 20 - (v / nice) * (h - 32);
  const ticks = [0, nice / 2, nice];
  const every = Math.max(1, Math.ceil(len / 6));
  return (
    <figure className="dv-area">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={name} onPointerUp={onPointerUp}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={gid + i} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={s.color || chartColor(i)} stopOpacity=".18" />
              <stop offset="1" stopColor={s.color || chartColor(i)} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t) => (
          <line key={t} x1="0" x2={w} y1={y(t)} y2={y(t)} className="dv-grid" vectorEffect="non-scaling-stroke" />
        ))}
        {series.map((s, i) => {
          const pts = s.values.map((v, j) => `${x(j).toFixed(1)},${y(v).toFixed(1)}`);
          return (
            <g key={s.label}>
              {i === 0 && <polygon points={`0,${y(0)} ${pts.join(" ")} ${x(s.values.length - 1)},${y(0)}`} fill={`url(#${gid + i})`} />}
              <polyline points={pts.join(" ")} fill="none" stroke={s.color || chartColor(i)} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          );
        })}
        {tapped !== null && <line x1={x(tapped)} x2={x(tapped)} y1={y(nice)} y2={y(0)} className="dv-tapped" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="dv-area-y" aria-hidden="true">
        {[...ticks].reverse().map((t) => <span key={t}>{format(t)}</span>)}
      </div>
      <div className="dv-area-x" aria-hidden="true">
        {labels.map((l, i) => (i % every === 0 || i === labels.length - 1 ? <span key={i} style={{ left: `${(i / (len - 1)) * 100}%` }}>{l}</span> : null))}
      </div>
      {tapped !== null && (
        <p className="dv-readout" role="status">
          <strong>{labels[tapped]}</strong>
          {series.map((s) => <span key={s.label}>{s.label} {format(s.values[tapped] ?? 0)}</span>)}
        </p>
      )}
      {series.length > 1 && (
        <figcaption className="dv-legend">
          {series.map((s, i) => <span key={s.label}><i style={{ background: s.color || chartColor(i) }} />{s.label}</span>)}
        </figcaption>
      )}
    </figure>
  );
}

function niceMax(n: number) {
  const p = Math.pow(10, Math.floor(Math.log10(n)));
  const m = n / p;
  // Fine steps keep the line in the upper part of the chart (no half-empty axis).
  return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => m <= s) ?? 10) * p;
}

/** Donut with a legend (share per item). */
export function Donut({ items, format = (n: number) => String(n), center, name }: { items: { label: string; value: number }[]; format?: (n: number) => string; center?: string; name: string }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return null;
  const r = 15.915;
  const offsets = items.reduce<number[]>((acc, it) => [...acc, acc[acc.length - 1] - (it.value / total) * 100], [25]);
  return (
    <div className="dv-donut">
      <svg viewBox="0 0 42 42" role="img" aria-label={name + ": " + items.map((i) => `${i.label} ${Math.round((i.value / total) * 100)}%`).join(", ")}>
        <circle cx="21" cy="21" r={r} fill="none" className="dv-donut-track" strokeWidth="5" />
        {items.map((it, i) => {
          const part = (it.value / total) * 100;
          const el = <circle key={it.label} cx="21" cy="21" r={r} fill="none" stroke={chartColor(i)} strokeWidth="5" strokeDasharray={`${part} ${100 - part}`} strokeDashoffset={offsets[i]} />;
          return el;
        })}
        {center && <text x="21" y="22.5" textAnchor="middle" className="dv-donut-center">{center}</text>}
      </svg>
      <ul className="dv-legend-list">
        {items.map((it, i) => (
          <li key={it.label}>
            <i style={{ background: chartColor(i) }} />
            <span>{it.label}</span>
            <strong>{format(it.value)}</strong>
            <em>{Math.round((it.value / total) * 100)}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars for comparisons in one unit. */
export function HBars({ items, format = (n: number) => String(n) }: { items: { label: string; value: number; hint?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="dv-hbars">
      {items.map((it, i) => (
        <li key={it.label + i}>
          <span className="dv-hbar-label" title={it.hint || it.label}>{it.label}</span>
          <span className="dv-hbar-track"><span style={{ width: `${(it.value / max) * 100}%` }} /></span>
          <strong>{format(it.value)}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars (activity per day). */
export function Bars({ values, labels, name }: { values: number[]; labels: string[]; name: string }) {
  const max = Math.max(1, ...values);
  const [tapped, onPointerUp] = useTap(values.length);
  return (
    <>
    <div className="dv-bars" role="img" aria-label={name + ": " + values.reduce((a, b) => a + b, 0) + " in totaal"} onPointerUp={onPointerUp}>
      {values.map((v, i) => (
        <span key={i} className="dv-bar" title={`${labels[i]}: ${v}`}>
          <span style={{ height: `${Math.max(v ? 6 : 2, (v / max) * 100)}%` }} className={v ? "" : "is-zero"} />
        </span>
      ))}
    </div>
    {tapped !== null && (
      <p className="dv-readout" role="status">
        <strong>{labels[tapped]}</strong>
        <span>{values[tapped]}</span>
      </p>
    )}
    </>
  );
}

