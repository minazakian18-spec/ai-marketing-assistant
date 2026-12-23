"use client";
import { useState, type ReactNode } from "react";
import { Eye, PenLine } from "lucide-react";

/** Fields and their preview (.cp-two): next to each other on the computer, on a
 *  phone one at a time with a switch. The hidden half stays in the page, so
 *  text you typed is never lost. */
export function TwoPane({ first = "Bewerken", children }: { first?: string; children: ReactNode }) {
  const [preview, setPreview] = useState(false);
  return (
    <div className={"cp-two" + (preview ? " is-preview" : "")}>
      <div className="ew-switch mb-only" role="group" aria-label="Weergave">
        <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>
          <PenLine size={16} aria-hidden="true" /> {first}
        </button>
        <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>
          <Eye size={16} aria-hidden="true" /> Voorbeeld
        </button>
      </div>
      {children}
    </div>
  );
}
