"use client";
import { useId, useState, type ReactNode } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

/**
 * Filters next to each other on a computer; on a phone one button that opens
 * them. active: how many differ from their default, so nobody overlooks a
 * filter that is on. On a computer the wrappers do not exist for the layout
 * (display: contents).
 */
export function FilterBar({ active, label = "Filters", children }: { active: number; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={"mb-filters" + (open ? " is-open" : "")}>
      <button type="button" className="mb-filters-button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <SlidersHorizontal size={18} aria-hidden="true" />
        {label}
        {active > 0 && (
          <span className="mb-filters-count">
            {active}
            <span className="sr-only"> actief</span>
          </span>
        )}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div className="mb-filters-body" id={id}>
        {children}
      </div>
    </div>
  );
}
