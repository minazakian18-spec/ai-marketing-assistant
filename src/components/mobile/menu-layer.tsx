"use client";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { MOBILE, usePanel } from "./use-panel";

/**
 * Holds the list of an open menu. On a computer it stays where it is, next to
 * its button. On a phone it moves to the edge of the app (or of the dialog
 * the menu is in) and gets a backdrop, so it can lie at the bottom of the
 * screen whatever box the button is in. Mount it only while the menu is open.
 */
export function MenuLayer({ root, onClose, children }: { root: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode }) {
  const [target] = useState<Element | null>(() => (window.matchMedia(MOBILE).matches ? (root.current?.closest("dialog[open]") ?? document.querySelector(".app-shell")) : null));
  usePanel(true, onClose);
  // Turning the phone or making the window wide: start over at the button.
  useEffect(() => {
    const media = window.matchMedia(MOBILE);
    media.addEventListener("change", onClose);
    return () => media.removeEventListener("change", onClose);
  }, [onClose]);
  if (!target) return children;
  return createPortal(
    <>
      <div className="mb-scrim is-menu" onClick={onClose} aria-hidden="true" />
      {children}
    </>,
    target,
  );
}
