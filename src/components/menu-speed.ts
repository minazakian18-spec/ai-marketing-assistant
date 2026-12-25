"use client";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { warm } from "@/lib/api-cache";
import { isBrowserDemo } from "@/lib/demo";
import { navigationGroups, navigationPath, systemNavigation } from "@/lib/navigation";
import { pageData } from "@/lib/page-data";

// Makes the menu answer at once:
//  1. a quiet moment after the start, the pages of the menu are fetched one by
//     one (only the empty page and its code, never customer data);
//  2. pointing at or touching a menu item fetches what that page will ask for;
//  3. a click marks the item right away, and when the page is not there within
//     a blink its loading screen takes its place (app-shell.tsx).

type Router = ReturnType<typeof useRouter>;
const FULL = { kind: "full" as PrefetchKind };
type Connection = { saveData?: boolean; effectiveType?: string };
/** Data saver or a very slow line: fetch only what is really opened. */
const sparing = () => {
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  return !!c?.saveData || /2g/.test(c?.effectiveType || "");
};

export function aim(router: Router, href: string) {
  router.prefetch(href, FULL);
  if (isBrowserDemo() || sparing()) return;
  if (navigationPath(window.location.pathname) !== href) warm(pageData(href));
}
/** Props for a link in the menu. */
export function useMenuLink(href: string) {
  const router = useRouter();
  const go = () => aim(router, href);
  return { prefetch: false as const, onPointerEnter: go, onTouchStart: go, onFocus: go, onNavigate: () => setPending(href) };
}

export function useWarmMenu(ready: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!ready || sparing()) return;
    const pages = ["/agent", ...navigationGroups.flatMap((g) => g.items.map((i) => i.href)), ...systemNavigation.map((i) => i.href)];
    let timer = 0;
    const next = () => {
      const href = pages.shift();
      if (!href) return;
      if (navigationPath(window.location.pathname) !== href) router.prefetch(href, FULL);
      timer = window.setTimeout(next, 120);
    };
    // First the page that is open now.
    timer = window.setTimeout(next, 1200);
    return () => window.clearTimeout(timer);
  }, [ready, router]);
}

// ---------- The page that was just chosen ----------
let pending: { path: string; from: string; show: boolean } | null = null;
let timers: number[] = [];
/** Pages opened before in this tab: their data is known, so they are mostly there before a loading screen could help. */
const visited = new Set<string>();
const listeners = new Set<() => void>();
function change(next: typeof pending) {
  pending = next;
  listeners.forEach((l) => l());
}
export function setPending(href: string) {
  timers.forEach((t) => window.clearTimeout(t));
  const path = navigationPath(new URL(href, window.location.href).pathname);
  const from = navigationPath(window.location.pathname);
  if (path === from) return change(null);
  change({ path, from, show: false });
  timers = [
    window.setTimeout(() => pending && change({ ...pending, show: true }), visited.has(path) ? 250 : 60),
    // Never stay on a loading screen when the page does not come.
    window.setTimeout(() => change(null), 15_000),
  ];
}
function done() {
  timers.forEach((t) => window.clearTimeout(t));
  if (pending) change(null);
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const none = () => null;

/** Where the menu stands: the page just chosen, or the page that is open. */
export function useMenuPath() {
  const path = navigationPath(usePathname());
  const p = useSyncExternalStore(subscribe, () => pending, none);
  return p && p.from === path ? p.path : path;
}
/** The page whose loading screen should be shown now, or null. */
export function useLoadingPath() {
  const path = navigationPath(usePathname());
  const p = useSyncExternalStore(subscribe, () => pending, none);
  // Arrived, or Back / Forward was used meanwhile.
  useEffect(() => {
    visited.add(path);
    done();
  }, [path]);
  useEffect(() => {
    window.addEventListener("popstate", done);
    return () => window.removeEventListener("popstate", done);
  }, []);
  return p?.show && p.from === path ? p.path : null;
}
