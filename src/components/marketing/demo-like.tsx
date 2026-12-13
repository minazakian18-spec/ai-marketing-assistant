"use client";
import { useState } from "react";
import { Heart } from "lucide-react";

// Like button in the Instagram example post: a heart that pops and bursts.
export function DemoLike() {
  const [on, setOn] = useState(false);
  return (
    <button type="button" className={"fx-like" + (on ? " is-on" : "")} aria-pressed={on} aria-label={on ? "Niet meer leuk vinden (voorbeeld)" : "Leuk vinden (voorbeeld)"} onClick={() => setOn(!on)}>
      <Heart size={19} fill={on ? "currentColor" : "none"} aria-hidden="true" />
      <span className="fx-like-burst" aria-hidden="true" />
    </button>
  );
}
