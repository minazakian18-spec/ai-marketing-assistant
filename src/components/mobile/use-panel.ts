"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MOBILE, useMobile } from "./use-mobile";

export { MOBILE } from "./use-mobile";

// Panels, dialogs and menus on a phone (below 1024px):
//  - the phone's Back button closes the open panel first and only then goes
//    to the previous page;
//  - the page behind a panel does not scroll along.
// On a computer nothing here does anything.
// Every open panel owns one extra entry in the history of this page, marked
// with its height in the pile: { mafixPanel: 1 }, { mafixPanel: 2 }, …
// Closing a panel with a button leaves its entry where it is. Going back at
// that moment would cancel a page that is just being opened from the panel
// (a menu item, a link). A left-over entry is used again by the next panel,
// and Back skips it, so nobody notices. All entries of one page visit share
// { mafixPage }, so they are not mistaken for those of the page before.
type Panel = { close: () => unknown };
const panels: Panel[] = [];
type Mark = { path: string; page?: string; height: number };
function mark(): Mark {
  const s = window.history.state as { mafixPanel?: number; mafixPage?: string } | null;
  return { path: window.location.pathname, page: s?.mafixPage, height: Number(s?.mafixPanel) || 0 };
}
/** The marks of this entry, to keep them when only the address changes. */
export function panelMarks() {
  const { page, height } = mark();
  return page ? { mafixPage: page, mafixPanel: height } : null;
}

/**
 * The entry the browser was on before Back or Forward. Written a moment
 * later: Next may already draw the page before our listener runs.
 */
let before: Mark = { path: "", height: 0 };
/** What our own history.go() is doing, so its popstate is not seen as a tap on Back. */
let moving: "" | "skip" | "leave" | "forward" = "";
let afterSkip: (() => void) | undefined;
const remember = () =>
  window.setTimeout(() => {
    before = mark();
    if (moving !== "skip") moving = "";
  });

function takeStep() {
  const now = mark();
  if (now.height < panels.length) {
    const mafixPage = now.page || Math.random().toString(36).slice(2);
    if (!now.page) window.history.replaceState({ ...window.history.state, mafixPage }, "");
    for (let h = now.height + 1; h <= panels.length; h++) window.history.pushState({ mafixPage, mafixPanel: h }, "");
  }
  remember();
}

/** To a lower entry of this same page. */
function skip(steps: number, then?: () => void) {
  moving = "skip";
  afterSkip = then;
  window.history.go(-steps);
}
/** On to the page before this one. */
function leavePage(now: Mark) {
  moving = "leave";
  window.history.go(-now.height - 1);
}

function onPopState() {
  const from = before;
  const now = (before = mark());
  const move = moving;
  moving = "";
  if (move === "skip") {
    const then = afterSkip;
    afterSkip = undefined;
    if (then) window.setTimeout(then);
    return;
  }
  const samePage = !!from.page && from.page === now.page;
  const back = from.path === now.path && now.height < from.height && (samePage || !from.page || !now.page);
  if (move === "forward" && !(samePage && back)) return;
  if (move !== "leave") {
    if (back) return stepBack(now);
    // Forward: on past the entries that no panel uses any more.
    if (samePage && now.height > from.height) {
      if (now.height > panels.length) {
        moving = "forward";
        window.history.go(1);
      }
      return;
    }
  }
  // On another page: never stop at one of its left-over entries.
  if (now.height) skip(now.height);
}

function stepBack(now: Mark) {
  // Only left-over entries here: on to the page before.
  if (!panels.length) return leavePage(now);
  // At least one panel closes; more when Back went several entries at once.
  const keep = Math.min(now.height, panels.length - 1);
  while (panels.length > keep) {
    const top = panels.at(-1)!;
    // false: this panel may not close now (still sending, or typed text that
    // should stay). "leave": on to the page before.
    const answer = top.close();
    if (answer === false) return takeStep();
    const at = panels.indexOf(top);
    if (at >= 0) panels.splice(at, 1);
    if (answer === "leave") return leavePage(now);
  }
  if (now.height > keep) skip(now.height - keep);
}

/** First back to the start of this page, then do this. For a wizard that starts over. */
export function fromPageStart(then: () => void) {
  const { height } = mark();
  if (height) skip(height, then);
  else then();
}

let carry: { url: string; marks: object } | undefined;
/** Like router.replace, for a new address of the page you are already on. */
export function useReplaceHere() {
  const router = useRouter();
  return useCallback(
    (url: string) => {
      const marks = panelMarks();
      carry = marks ? { url, marks } : undefined;
      router.replace(url, { scroll: false });
    },
    [router],
  );
}

/** In the app shell: listens to Back, and after every new page remembers which entry we are on. */
export function PanelHistory() {
  const path = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    if (carry && new URL(carry.url, window.location.href).href === window.location.href) window.history.replaceState({ ...window.history.state, ...carry.marks }, "");
    carry = undefined;
    remember();
  }, [path, search]);
  return null;
}

let locks = 0;
function lockPage(on: boolean) {
  locks += on ? 1 : -1;
  document.documentElement.toggleAttribute("data-panel-open", locks > 0);
}

/**
 * open: is the panel visible now; components that only exist while open pass
 * true. A number counts steps that Back undoes one by one (a wizard).
 * onClose may return false to stay open.
 * lock: false for small menus, where the page may keep scrolling.
 */
export function usePanel(open: boolean | number, onClose: () => unknown, lock = true) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  const count = Number(useMobile() && open);
  const own = useRef<Panel[]>([]);
  useEffect(() => {
    // Closed with Back: already gone from the pile.
    own.current = own.current.filter((p) => panels.includes(p));
    while (own.current.length > count) panels.splice(panels.indexOf(own.current.pop()!), 1);
    if (own.current.length < count) {
      while (own.current.length < count) {
        const panel = { close: () => close.current() };
        own.current.push(panel);
        panels.push(panel);
      }
      takeStep();
    }
  }, [count]);
  useEffect(
    () => () => {
      for (const p of own.current) if (panels.includes(p)) panels.splice(panels.indexOf(p), 1);
      own.current = [];
    },
    [],
  );
  const locked = lock && count > 0;
  useEffect(() => {
    if (!locked) return;
    lockPage(true);
    return () => lockPage(false);
  }, [locked]);
}

/**
 * A wizard: Back goes one step back, down to the step where it was opened.
 * From there Back leaves the page.
 */
export function useSteps(step: number, onBack: (step: number) => unknown, active = true) {
  const [first, setFirst] = useState(step);
  if (step < first) setFirst(step);
  usePanel(active ? Math.max(0, step - first) : 0, () => onBack(step - 1), false);
}

const ASK = "Je wijzigingen zijn nog niet opgeslagen. Wil je ze weggooien?";

/**
 * A panel with a form: Back asks first when something was typed or changed.
 * Returns the same careful way to close; false means it stays open.
 */
export function useFormPanel(open: boolean, onClose: () => unknown, busy = false, ask = true) {
  const changed = useRef(false);
  const close = () => {
    if (busy || (ask && changed.current && !window.confirm(ASK))) return false;
    onClose();
  };
  usePanel(open, close);
  useEffect(() => {
    if (!open) return;
    changed.current = false;
    const note = (e: Event) => {
      if ((e.target as HTMLInputElement).type !== "radio") changed.current = true;
    };
    document.addEventListener("input", note);
    return () => document.removeEventListener("input", note);
  }, [open]);
  return close;
}

/**
 * On a computer: a link to another page, or closing the tab, asks first while
 * there are unsaved changes. (On a phone Back already asks, see below.)
 */
export function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty || window.matchMedia(MOBILE).matches) return;
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      // Another website closes the page: beforeunload asks then.
      if (to.origin !== window.location.origin || to.pathname === window.location.pathname) return;
      if (window.confirm(ASK)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("click", click, true);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("click", click, true);
      window.removeEventListener("beforeunload", unload);
    };
  }, [dirty]);
}

/** A form on the page itself: leaving asks first while there are unsaved changes. */
export function useUnsaved(dirty: boolean) {
  useLeaveGuard(dirty);
  usePanel(dirty, () => (window.confirm(ASK) ? "leave" : false), false);
}
