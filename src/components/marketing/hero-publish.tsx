"use client";
import { useRef, useState } from "react";
import { Send } from "lucide-react";
import { confettiBurst } from "@/components/motion";

// The "Publiceren" button in the hero illustration: click it to see what
// publishing in Mafix feels like (icon swap, drawn success check, confetti).
// Nothing is sent.
export function HeroPublishButton() {
  const ref = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  function go() {
    if (state !== "idle") return;
    setState("busy");
    window.setTimeout(() => {
      setState("done");
      confettiBurst(ref.current);
      window.setTimeout(() => setState("idle"), 2600);
    }, 650);
  }
  return (
    <button ref={ref} type="button" className={"hp-btn is-primary hp-publish is-" + state} onClick={go} tabIndex={-1}>
      <span className="fx-iconswap" aria-hidden="true">
        <Send size={11} className="fx-icon-a" />
        <svg className="fx-icon-b fx-check" width="12" height="12" viewBox="0 0 24 24">
          <path d="M4 12.5l5 5L20 6.5" />
        </svg>
      </span>
      {state === "idle" ? "Publiceren" : state === "busy" ? "Publiceren…" : "Gepubliceerd"}
    </button>
  );
}
