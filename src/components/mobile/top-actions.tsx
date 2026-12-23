"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Puts buttons of a page in the top bar on a phone (class "mb-top-button"). */
export function TopActions({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [slot, setSlot] = useState<Element | null>(null);
  useEffect(() => setSlot(document.getElementById("mb-top-actions")), [path]);
  return slot ? createPortal(children, slot) : null;
}

/** A side link of a page: a button in the header, on a phone an icon in the top bar. */
export function HeaderLink({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <>
      <Link className="button secondary mb-hide" href={href}>
        {icon}
        {label}
      </Link>
      <TopActions>
        <Link className="mb-top-button" href={href} aria-label={label}>
          {icon}
        </Link>
      </TopActions>
    </>
  );
}
