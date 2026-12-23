"use client";
import { useEffect, useSyncExternalStore } from "react";

// The page header tells the top bar on a phone which title and which way
// back to show. Pages without a header fall back to their name in the menu.
export type PageTitle = { title: string; back?: { href: string; label: string } };
let current: PageTitle | null = null;
const listeners = new Set<() => void>();
function set(next: PageTitle | null) {
  current = next;
  listeners.forEach((l) => l());
}

export function useSetPageTitle(title: string, back?: { href: string; label: string }) {
  const href = back?.href;
  const label = back?.label;
  useEffect(() => {
    const mine: PageTitle = { title, back: href && label ? { href, label } : undefined };
    set(mine);
    return () => {
      if (current === mine) set(null);
    };
  }, [title, href, label]);
}

export function usePageTitle() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );
}
