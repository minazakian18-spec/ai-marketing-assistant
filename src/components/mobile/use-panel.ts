"use client";
import { useEffect, useRef } from "react";

// Panels, dialogs and menus on a phone (below 1024px):
//  - the phone's Back button closes the open panel first and only then goes
//    to the previous page;
//  - the page behind a panel does not scroll along.
// On a computer this hook does nothing.
export const MOBILE = "(max-width: 1023px)";

type Panel = { close: () => void; href: string };
const panels: Panel[] = [];
let ownBack = 0;
let listening = false;

// Runs before Next's own popstate listener (capture phase). The address and
// the page are the same before and after, so the router must not react.
function onPopState(e: PopStateEvent) {
  if (ownBack > 0) {
    ownBack--;
    e.stopImmediatePropagation();
    return;
  }
  const top = panels.pop();
  if (!top) return;
  if (location.href === top.href) e.stopImmediatePropagation();
  top.close();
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
    const panel: Panel = { close: () => close.current(), href: location.href };
    panels.push(panel);
    window.history.pushState(null, "");
    if (lock) lockPage(true);
    return () => {
      if (lock) lockPage(false);
      const at = panels.indexOf(panel);
      if (at < 0) return; // closed with the Back button
      panels.splice(at, 1);
      // Closed another way: take our own step out of the history again,
      // unless the panel led to another page.
      if (location.href === panel.href) {
        ownBack++;
        window.history.back();
      }
    };
  }, [open, lock]);
}
