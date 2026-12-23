"use client";
import { useEffect } from "react";

// The on-screen keyboard does not change 100dvh or the bottom of the window,
// so it covers whatever is fixed there. While it is open <html> carries
// data-keyboard and --keyboard (its height); mobile.css moves panels up.
export function useKeyboard() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const measure = () => {
      // Pinch zoom also shrinks the visible part: that is not a keyboard.
      const hidden = vv.scale > 1.05 ? 0 : Math.round(window.innerHeight - vv.height - vv.offsetTop);
      const covered = vv.scale > 1.05 ? 0 : window.innerHeight - vv.height;
      const open = covered > 120;
      root.toggleAttribute("data-keyboard", open);
      if (open) root.style.setProperty("--keyboard", Math.max(0, hidden) + "px");
      else root.style.removeProperty("--keyboard");
    };
    measure();
    vv.addEventListener("resize", measure);
    vv.addEventListener("scroll", measure);
    return () => {
      vv.removeEventListener("resize", measure);
      vv.removeEventListener("scroll", measure);
      root.removeAttribute("data-keyboard");
      root.style.removeProperty("--keyboard");
    };
  }, []);
}
