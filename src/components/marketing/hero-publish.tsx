"use client";
import { useRef, useState } from "react";
import { confettiBurst } from "@/components/motion";

// The "Publiceren" button in the hero illustration: click it to see what
// publishing in Mafix feels like (state swap + confetti). Nothing is sent.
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
    <button ref={ref} type="button" className={"hp-btn is-primary hp-publish" + (state === "done" ? " is-done" : "")} onClick={go} tabIndex={-1}>
      {state === "idle" ? "Publiceren" : state === "busy" ? "Publiceren…" : "Gepubliceerd ✓"}
    </button>
  );
}
