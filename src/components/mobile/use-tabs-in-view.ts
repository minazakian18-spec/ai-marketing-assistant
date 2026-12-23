"use client";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { MOBILE } from "./use-panel";

const ROWS = ".ws-tabs, .seo-tabs, .st-nav, .bh-steps";
const CURRENT = '[aria-current="page"], [aria-current="step"], [aria-selected="true"]';

function show(row: Element) {
  const tab = row.querySelector<HTMLElement>(CURRENT);
  if (!tab || row.scrollWidth <= row.clientWidth) return;
  const r = row.getBoundingClientRect();
  const t = tab.getBoundingClientRect();
  // The current tab in the middle: the ones before and after stay in reach.
  row.scrollLeft += t.left - r.left - (r.width - t.width) / 2;
}

/** Tab rows scroll sideways on a phone: keep the current tab on the screen. */
export function useTabsInView() {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    if (!window.matchMedia(MOBILE).matches) return;
    const all = () => document.querySelectorAll(ROWS).forEach(show);
    const click = (e: Event) => {
      const row = (e.target as Element).closest?.(ROWS);
      if (row) window.setTimeout(() => show(row), 60);
    };
    // Again later: some pages show their tabs only after loading.
    const timers = [0, 400, 1500].map((ms) => window.setTimeout(all, ms));
    document.addEventListener("click", click);
    return () => {
      timers.forEach(window.clearTimeout);
      document.removeEventListener("click", click);
    };
  }, [path, search]);
}
