"use client";
import { useEffect, useLayoutEffect, type RefObject } from "react";

/**
 * The Inbox fills the window below whatever is above it (test bar, top bar,
 * page title), also when that wraps to more lines. This hook only measures;
 * inbox.css turns it into a height:
 *   --ib-top  distance from the top of the page to the Inbox
 *   --ib-vh   visible height while the on-screen keyboard is open. That
 *             keyboard does not change 100dvh, so without this the reply
 *             field would sit behind it. data-keyboard is set meanwhile.
 */
export function useInboxFrame(ref: RefObject<HTMLElement | null>) {
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    // offsetTop instead of getBoundingClientRect: not affected by the short
    // page animation or by scrolling.
    let top = 0;
    for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) top += e.offsetTop;
    const next = top + "px";
    if (el.style.getPropertyValue("--ib-top") !== next) el.style.setProperty("--ib-top", next);
  };
  // After every render: another column or notice changes what is above it.
  useLayoutEffect(measure);
  useEffect(() => {
    const el = ref.current;
    const vv = window.visualViewport;
    const keyboard = () => {
      if (!el || !vv) return;
      // Zoomed in is not a keyboard; small differences are the address bar.
      const open = Math.abs(vv.scale - 1) < 0.01 && window.innerHeight - vv.height > 120;
      const next = open ? Math.round(vv.height) + "px" : "";
      if (el.style.getPropertyValue("--ib-vh") === next) return;
      if (open) el.style.setProperty("--ib-vh", next);
      else el.style.removeProperty("--ib-vh");
      el.toggleAttribute("data-keyboard", open);
      const messages = el.querySelector(".ib-messages");
      if (messages) messages.scrollTop = messages.scrollHeight;
      // The browser may have moved the page to show the field: everything
      // fits again now, so back to the top.
      if (open) window.scrollTo(0, 0);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(document.body);
    // The test bar stands outside the app and can wrap without a new body size.
    document.querySelectorAll(".demo-banner, .page-header").forEach((e) => resize.observe(e));
    window.addEventListener("resize", measure);
    vv?.addEventListener("resize", keyboard);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
      vv?.removeEventListener("resize", keyboard);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
