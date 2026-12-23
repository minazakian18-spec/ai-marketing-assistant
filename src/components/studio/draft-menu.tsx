"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Copy, MoreHorizontal, Pencil, PenLine, Trash2 } from "lucide-react";
import { MenuLayer } from "@/components/mobile/menu-layer";

// Context menu per item in Content Studio "Verder werken".
export function DraftMenu({ href, title, canDelete, onRename, onDuplicate, onDelete }: { href: string; title: string; canDelete: boolean; onRename: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const shut = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node) && !list.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  return (
    <div className="st2-menu" ref={box}>
      <button type="button" className="ui-icon-button" aria-haspopup="menu" aria-expanded={open} aria-label={"Acties voor " + title} onClick={() => setOpen((o) => !o)}>
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && (
        <MenuLayer root={box} onClose={shut}>
        <div className="st2-menu-list" role="menu" ref={list}>
          <Link role="menuitem" href={href}>
            <PenLine size={15} aria-hidden="true" /> Verder werken
          </Link>
          <button type="button" role="menuitem" onClick={pick(onRename)}>
            <Pencil size={15} aria-hidden="true" /> Naam wijzigen
          </button>
          <button type="button" role="menuitem" onClick={pick(onDuplicate)}>
            <Copy size={15} aria-hidden="true" /> Dupliceren
          </button>
          {canDelete && (
            <button type="button" role="menuitem" className="is-danger" onClick={pick(onDelete)}>
              <Trash2 size={15} aria-hidden="true" /> Verwijderen
            </button>
          )}
        </div>
        </MenuLayer>
      )}
    </div>
  );
}
