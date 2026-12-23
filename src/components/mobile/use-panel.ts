"use client";
import { useEffect, useRef } from "react";

// Panels, dialogs and menus on a phone (below 1024px):
//  - the phone's Back button closes the open panel first and only then goes
//    to the previous page;
//  - the page behind a panel does not scroll along.
// On a computer this hook does nothing.
export const MOBILE = "(max-width: 1023px)";

type Panel = { close: () => void; href: string; step: boolean };
const panels: Panel[] = [];
// Every open panel owns one step in the history. Closing gives the step back,
// but going back takes the browser a moment. So a step that comes free is
// first offered to a panel that opens at the same time (a menu that opens a
// dialog), and a new step waits until the browser is done going back.
let free = 0;
let goingBack = false;
let listening = false;

// Runs before Next's own popstate listener (capture phase). The address and
// the page are the same before and after, so the router must not react.
function onPopState(e: PopStateEvent) {
  if (goingBack) {
    goingBack = false;
    e.stopImmediatePropagation();
    panels.forEach(takeStep);
    return;
  }
  const top = panels.pop();
  if (!top) return;
  if (location.href === top.href) e.stopImmediatePropagation();
  top.close();
}

function takeStep(panel: Panel) {
  if (panel.step || goingBack) return;
  panel.step = true;
  if (free > 0) free--;
  else window.history.pushState(null, "");
}

function giveBack(href: string) {
  free++;
  window.setTimeout(() => {
    // Taken by another panel, or the panel led to another page.
    if (!free) return;
    const steps = free;
    free = 0;
    if (location.href !== href) return;
    goingBack = true;
    window.history.go(-steps);
  });
}

let locks = 0;
function lockPage(on: boolean) {
  locks += on ? 1 : -1;
  document.documentElement.toggleAttribute("data-panel-open", locks > 0);
}

/**
 * open: is the panel visible now; components that only exist while open pass
 * true. lock: false for small menus, where the page may keep scrolling.
 */
export function usePanel(open: boolean, onClose: () => void, lock = true) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open || !window.matchMedia(MOBILE).matches) return;
    if (!listening) {
      listening = true;
      window.addEventListener("popstate", onPopState, true);
    }
    const panel: Panel = { close: () => close.current(), href: location.href, step: false };
    panels.push(panel);
    takeStep(panel);
    if (lock) lockPage(true);
    return () => {
      if (lock) lockPage(false);
      const at = panels.indexOf(panel);
      if (at < 0) return; // closed with the Back button
      panels.splice(at, 1);
      if (panel.step) giveBack(panel.href);
    };
  }, [open, lock]);
}
