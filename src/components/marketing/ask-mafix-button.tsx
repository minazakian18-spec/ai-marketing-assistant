"use client";

// Opens the "Vraag Mafix" chat in the navigation (nav.tsx listens for this event).
export const OPEN_AGENT_EVENT = "mafix:open-agent";

export function AskMafixButton({ label = "Vraag Mafix" }: { label?: string }) {
  return (
    <button type="button" className="mkt-btn mkt-btn-primary fq-ask" aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event(OPEN_AGENT_EVENT))}>
      {label}
    </button>
  );
}
