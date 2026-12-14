"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// Small, dependency-free motion helpers for the homepage and the app.
// Every effect is skipped under prefers-reduced-motion, and the server HTML
// always holds the final text (numbers, words) for crawlers and no-JS.

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- 3D tilt: follows the pointer on devices with a fine pointer ---------- */
const TILT_OFF: boolean = true;
export function Tilt({ children, className = "", max = 6 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    // Uitgezet op verzoek: blokken bewegen niet meer mee met de muis.
    if (TILT_OFF || !el || reduced() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let frame = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--tilt-x", (-y * max).toFixed(2) + "deg");
        el.style.setProperty("--tilt-y", (x * max).toFixed(2) + "deg");
        el.style.setProperty("--glare-x", ((x + 0.5) * 100).toFixed(0) + "%");
        el.style.setProperty("--glare-y", ((y + 0.5) * 100).toFixed(0) + "%");
        el.classList.add("is-tilting");
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      el.style.setProperty("--tilt-x", "0deg");
      el.style.setProperty("--tilt-y", "0deg");
      el.classList.remove("is-tilting");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [max]);
  return (
    <div ref={ref} className={"fx-tilt " + className}>
      {children}
    </div>
  );
}

/* ---------- Number pop-in: counts up once when scrolled into view ---------- */
export function CountUp({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  duration = 1100,
  currency = false,
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  /** Format as euro amount (nl-NL), like euro() in plans.ts. */
  currency?: boolean;
}) {
  const fmt = (n: number) =>
    prefix +
    (currency
      ? new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)
      : new Intl.NumberFormat("nl-NL", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n)) +
    suffix;
  const ref = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState(fmt(value));
  const [popped, setPopped] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    let frame = 0;
    const run = () => {
      const start = performance.now();
      const step = (t: number) => {
        const p = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setText(fmt(value * eased));
        if (p < 1) frame = requestAnimationFrame(step);
        else setPopped(true);
      };
      frame = requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setText(fmt(0));
        run();
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
    // fmt depends only on the props below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals, prefix, suffix, duration, currency]);
  return (
    <span ref={ref} className={"fx-count" + (popped ? " is-popped" : "")}>
      {text}
    </span>
  );
}

/* ---------- Text state swap: cycles through words with a roll animation ---------- */
export function WordSwap({ words, interval = 2400, className = "" }: { words: string[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced() || words.length < 2) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % words.length), interval);
    return () => window.clearInterval(id);
  }, [words.length, interval]);
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), "");
  return (
    <span className={"fx-swap " + className} data-longest={longest}>
      <span key={i} className="fx-swap-word">
        {words[i]}
      </span>
    </span>
  );
}

/* ---------- Confetti burst from an element (or the screen centre) ---------- */
const COLORS = ["#5b3fd6", "#8b5cf6", "#f59e0b", "#10b981", "#ec4899", "#3b82f6"];
export function confettiBurst(from?: Element | null, count = 70) {
  if (typeof document === "undefined" || reduced()) return;
  const r = from?.getBoundingClientRect();
  const ox = r ? r.left + r.width / 2 : window.innerWidth / 2;
  const oy = r ? r.top + r.height / 2 : window.innerHeight / 2;
  const layer = document.createElement("div");
  layer.className = "fx-confetti";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  for (let n = 0; n < count; n++) {
    const p = document.createElement("i");
    const angle = Math.random() * Math.PI * 2;
    const dist = 80 + Math.random() * 180;
    const style: CSSProperties & Record<string, string> = {
      left: ox + "px",
      top: oy + "px",
      background: COLORS[n % COLORS.length],
      "--dx": Math.cos(angle) * dist + "px",
      "--dy": Math.sin(angle) * dist - 120 + "px",
      "--rot": Math.round(Math.random() * 720 - 360) + "deg",
      animationDelay: Math.random() * 80 + "ms",
    };
    Object.assign(p.style, style);
    for (const k of ["--dx", "--dy", "--rot"]) p.style.setProperty(k, style[k]);
    if (n % 3 === 0) p.style.borderRadius = "50%";
    layer.appendChild(p);
  }
  window.setTimeout(() => layer.remove(), 1600);
}

/* ---------- Success rate ring: fills up once when scrolled into view ---------- */
export function SuccessRing({ value, label, size = 64 }: { value: number; label: string; size?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) return setOn(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setOn(true), io.disconnect()), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const c = 2 * Math.PI * 26;
  return (
    <span className="fx-ring">
      <svg ref={ref} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`${label}: ${value}%`}>
        <circle cx="32" cy="32" r="26" className="fx-ring-track" />
        <circle cx="32" cy="32" r="26" className="fx-ring-bar" strokeDasharray={c} strokeDashoffset={on ? c * (1 - value / 100) : c} />
      </svg>
      <span className="fx-ring-num">
        <CountUp value={value} suffix="%" />
      </span>
    </span>
  );
}
