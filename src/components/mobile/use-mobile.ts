"use client";
import { useSyncExternalStore } from "react";
import { MOBILE } from "./use-panel";

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(MOBILE);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};

/** True below 1024px. For a different order or start view; looks belong in CSS. */
export function useMobile() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(MOBILE).matches, () => false);
}

/** On a phone a result or a next step can open outside the screen: go there. */
export function showOnPhone(el: Element | null) {
  if (el && window.matchMedia(MOBILE).matches) el.scrollIntoView({ block: "start" });
}
