"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, RotateCcw } from "lucide-react";
import {
  DASHBOARD_BLOCKS,
  DASHBOARD_LAYOUT_KEY,
  DEFAULT_LAYOUT,
  isDefaultLayout,
  moveBlock,
  moveBlockTo,
  normalizeLayout,
  toggleBlock,
  type DashboardBlock,
  type DashboardLayout,
} from "@/lib/dashboard-layout";

/** The saved layout of this browser; read after mount so server and client render the same first. */
export function useDashboardLayout() {
  const [layout, setLayout] = useState<DashboardLayout>(DEFAULT_LAYOUT);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DASHBOARD_LAYOUT_KEY);
      if (raw) setLayout(normalizeLayout(JSON.parse(raw)));
    } catch {
      // Unreadable or blocked storage: the default layout.
    }
  }, []);
  function update(next: DashboardLayout) {
    setLayout(next);
    try {
      if (isDefaultLayout(next)) localStorage.removeItem(DASHBOARD_LAYOUT_KEY);
      else localStorage.setItem(DASHBOARD_LAYOUT_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the choice holds until the page is reloaded.
    }
  }
  return [layout, update] as const;
}

const label = (id: DashboardBlock) => DASHBOARD_BLOCKS.find((b) => b.id === id)!.label;

export function DashboardCustomizer({ layout, onChange, onClose }: { layout: DashboardLayout; onChange: (l: DashboardLayout) => void; onClose: () => void }) {
  return (
    <section className="dash-custom" aria-labelledby="dash-custom-title">
      <div className="dash-custom-head">
        <div>
          <h2 id="dash-custom-title">Dashboard aanpassen</h2>
          <p>Kies welke blokken je ziet en in welke volgorde. Dit geldt voor deze browser.</p>
        </div>
        <button type="button" className="button primary small" onClick={onClose}>
          Klaar
        </button>
      </div>
      <ol className="dash-custom-list">
        {layout.order.map((id, i) => {
          const shown = !layout.hidden.includes(id);
          return (
            <li key={id} className={shown ? "" : "is-hidden"}>
              <span className="dash-custom-name">{label(id)}</span>
              <button type="button" className="dash-custom-btn" aria-pressed={shown} aria-label={(shown ? "Verberg " : "Toon ") + label(id)} onClick={() => onChange(toggleBlock(layout, id))}>
                {shown ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
                <span>{shown ? "Zichtbaar" : "Verborgen"}</span>
              </button>
              <button type="button" className="dash-custom-btn is-icon" aria-label={label(id) + " omhoog"} disabled={i === 0} onClick={() => onChange(moveBlock(layout, id, -1))}>
                <ArrowUp size={15} aria-hidden="true" />
              </button>
              <button type="button" className="dash-custom-btn is-icon" aria-label={label(id) + " omlaag"} disabled={i === layout.order.length - 1} onClick={() => onChange(moveBlock(layout, id, 1))}>
                <ArrowDown size={15} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
      {!isDefaultLayout(layout) && (
        <button type="button" className="text-link dash-custom-reset" onClick={() => onChange(DEFAULT_LAYOUT)}>
          <RotateCcw size={13} aria-hidden="true" /> Standaard herstellen
        </button>
      )}
    </section>
  );
}

const DRAG_TYPE = "application/x-mafix-block";

/** A dashboard block that can be dragged by its grip to a new place. The
 *  arrows in "Aanpassen" stay the keyboard way to reorder. */
export function DraggableBlock({ id, layout, onChange, children }: { id: DashboardBlock; layout: DashboardLayout; onChange: (l: DashboardLayout) => void; children: ReactNode }) {
  const [armed, setArmed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState(false);
  return (
    <div
      className={"dash-block" + (dragging ? " is-dragging" : "") + (over ? " is-over" : "")}
      draggable={armed}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, id);
        e.dataTransfer.effectAllowed = "move";
        setDragging(true);
      }}
      onDragEnd={() => {
        setDragging(false);
        setArmed(false);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const from = e.dataTransfer.getData(DRAG_TYPE) as DashboardBlock;
        if (from && from !== id) onChange(moveBlockTo(layout, from, id));
      }}
    >
      <span
        className="dash-block-grip"
        title={"Sleep om " + label(id) + " te verplaatsen"}
        aria-hidden="true"
        onPointerDown={() => setArmed(true)}
        onPointerUp={() => setArmed(false)}
      >
        <GripVertical size={16} />
      </span>
      {children}
    </div>
  );
}
