"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * A normal table on a computer. On a phone every row becomes a card: the row
 * title on top and below it each value with the name of its column. The names
 * come from the head of the table, so there is nothing to write twice.
 */
export function CardTable({ className = "", children }: { className?: string; children: ReactNode }) {
  const table = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const el = table.current;
    if (!el) return;
    const names = [...el.querySelectorAll<HTMLElement>("thead th")].map((th) => (th.textContent || "").trim());
    for (const row of el.tBodies[0]?.rows ?? [])
      for (const [i, cell] of [...row.cells].entries()) {
        if (cell.tagName === "TD" && cell.colSpan === 1 && names[i]) cell.dataset.label = names[i];
        else delete cell.dataset.label;
      }
  });
  return (
    <table ref={table} className={(className + " mb-cards").trim()}>
      {children}
    </table>
  );
}
