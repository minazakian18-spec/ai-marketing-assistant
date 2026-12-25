"use client";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

/**
 * "Opnieuw proberen" inside an error message. Computer only: `mb-hide` keeps the
 * phone as it is, and desktop.css gives every message with this button one look.
 */
export function Retry({ onRetry }: { onRetry: () => unknown }) {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await onRetry();
    } catch {
      // The screen shows its own message.
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" className="button secondary err-retry mb-hide" onClick={() => void run()} disabled={busy}>
      <RefreshCw size={14} aria-hidden="true" />
      {busy ? "Bezig…" : "Opnieuw proberen"}
    </button>
  );
}

/** A status word that does not say "Laden…" for ever once loading failed. */
export function Loading({ failed, phone = "Laden…" }: { failed: boolean; phone?: string }) {
  if (!failed) return "Laden…";
  return (
    <>
      <span className="mb-keep">{phone}</span>
      <span className="mb-hide">Niet geladen</span>
    </>
  );
}
