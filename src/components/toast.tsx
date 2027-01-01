"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { CheckCircle2, Info, X } from "lucide-react";
export function Toast({
  message,
  onClose,
  tone = "success",
  action,
  seconds = 4,
}: {
  message: string;
  onClose: () => void;
  tone?: "success" | "info";
  /** One thing to do about it, such as "Ongedaan maken". */
  action?: { label: string; onSelect: () => void };
  seconds?: number;
}) {
  const [paused, setPaused] = useState(false);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(
      onClose,
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160,
    );
    return () => window.clearTimeout(timer);
  }, [closing, onClose]);
  useEffect(() => {
    if (paused || closing) return;
    const timer = window.setTimeout(() => setClosing(true), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [message, paused, closing, seconds]);
  return (
    <div
      className="mafix-toast"
      data-state={closing ? "closed" : "open"}
      style={{ "--toast-time": seconds + "s" } as CSSProperties}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
    >
      {tone === "info" ? <Info size={20} aria-hidden="true" /> : <CheckCircle2 size={20} aria-hidden="true" />}
      <span role="status" aria-live="polite" aria-atomic="true">
        {message}
      </span>
      {action && (
        <button type="button" className="mafix-toast-action" onClick={action.onSelect}>
          {action.label}
        </button>
      )}
      <button type="button" aria-label="Melding sluiten" onClick={() => setClosing(true)}>
        <X size={16} />
      </button>
    </div>
  );
}
