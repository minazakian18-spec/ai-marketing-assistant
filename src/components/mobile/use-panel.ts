"use client";
import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useMobile } from "./use-mobile";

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
// and Back skips it, so nobody notices.
type Panel = { close: () => unknown };
const panels: Panel[] = [];
const height = () => Number((window.history.state as { mafixPanel?: number } | null)?.mafixPanel) || 0;

/**
 * Height of the entry the browser was on before Back or Forward. Written a
 * moment later: Next may already draw the page before our listener runs.
 */
let before = 0;
const remember = () => window.setTimeout(() => (before = height()));
let skipping = false;

function takeStep() {
  for (let h = height() + 1; h <= panels.length; h++) window.history.pushState({ mafixPanel: h }, "");
  remember();
}

function onPopState() {
  const from = before;
  const now = (before = height());
  if (skipping) {
    skipping = false;
    return;
  }
  const top = panels.at(-1);
  if (top && from) {
    // false: this panel may not close now (still sending, or typed text that
    // should stay). "leave": on to the page before.
    const answer = top.close();
    if (answer === false) return takeStep();
    const at = panels.indexOf(top);
    if (at >= 0) panels.splice(at, 1);
    if (answer === "leave") window.history.go(-now - 1);
    else if (now > panels.length) skip(now - panels.length);
    return;
  }
  // From an entry that no panel uses any more: go on to the page before.
  if (from) return window.history.go(-now - 1);
  // Back from another page, or Forward: never stop at a left-over entry.
  if (now > panels.length) skip(now - panels.length);
}

function skip(steps: number) {
  skipping = true;
  window.history.go(-steps);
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

const ASK = "Je wijzigingen zijn nog niet opgeslagen. Wil je ze weggooien?";

/** A panel with a form: Back asks first when something was typed or changed. */
export function useFormPanel(open: boolean, onClose: () => unknown, busy = false, ask = true) {
  const changed = useRef(false);
  usePanel(open, () => {
    if (busy || (ask && changed.current && !window.confirm(ASK))) return false;
    onClose();
  });
  useEffect(() => {
    if (!open) return;
    changed.current = false;
    const note = () => {
      changed.current = true;
    };
    document.addEventListener("input", note);
    return () => document.removeEventListener("input", note);
  }, [open]);
}

/** A form on the page itself: Back asks first while there are unsaved changes. */
export function useUnsaved(dirty: boolean) {
  usePanel(dirty, () => (window.confirm(ASK) ? "leave" : false), false);
}
