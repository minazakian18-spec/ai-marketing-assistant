"use client";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, EyeOff, GripVertical, Plus, X } from "lucide-react";
import { apiFetch, keepAnswer, lastAnswer } from "@/lib/api-cache";
import { isBrowserDemo } from "@/lib/demo";
import { useMobile } from "@/components/mobile/use-mobile";
import {
  DASHBOARD_LAYOUT_KEY, DEFAULT_LAYOUT, KPI_CARDS, blockInfo, blockOffered, isDefaultLayout, kpiOffered, normalizeLayout, resizeBlock,
  sectionInfo, sectionOf, sectionsOf, shownKpis, sizeOf, toggleBlock, toggleKpi,
  type DashboardBlock, type DashboardLayout, type KpiCard, type WidgetSize,
} from "@/lib/dashboard-layout";

const PREFERENCES = "/api/dashboard/preferences";

/**
 * The saved layout and a way to save a new one. Signed-in users keep it on
 * their account; the browser keeps a copy (also for older, local-only
 * layouts). `save` answers whether it really was saved.
 */
export function useDashboardLayout() {
  const [layout, setLayout] = useState<DashboardLayout>(() => {
    const known = lastAnswer<{ layout?: unknown }>(PREFERENCES)?.layout;
    return known ? normalizeLayout(known) : DEFAULT_LAYOUT;
  });
  const changed = useRef(false);
  async function toAccount(next: DashboardLayout) {
    try {
      const r = await fetch(PREFERENCES, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ layout: next }) });
      return r.ok;
    } catch {
      return false;
    }
  }
  useEffect(() => {
    let local = DEFAULT_LAYOUT;
    try {
      const raw = localStorage.getItem(DASHBOARD_LAYOUT_KEY);
      if (raw) { local = normalizeLayout(JSON.parse(raw)); if (!lastAnswer(PREFERENCES)) setLayout(local); }
    } catch {
      // Unreadable or blocked storage: the default layout.
    }
    if (isBrowserDemo()) return;
    const controller = new AbortController();
    apiFetch(PREFERENCES)
      .then((r) => r.ok ? r.json() : null)
      .then((result) => {
        if (!result || changed.current || controller.signal.aborted) return;
        if (result.layout) setLayout(normalizeLayout(result.layout));
        else if (!isDefaultLayout(local)) void toAccount(local);
      })
      .catch(() => { /* Keep the browser copy if offline. */ });
    return () => controller.abort();
  }, []);
  async function save(next: DashboardLayout) {
    if (!isBrowserDemo()) {
      if (!(await toAccount(next))) return false;
      keepAnswer(PREFERENCES, { layout: next });
    }
    changed.current = true;
    setLayout(next);
    try {
      if (isDefaultLayout(next)) localStorage.removeItem(DASHBOARD_LAYOUT_KEY);
      else localStorage.setItem(DASHBOARD_LAYOUT_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the account (or this page) still knows it.
    }
    return true;
  }
  return [layout, save] as const;
}

const SIZE_LABEL: Record<WidgetSize, string> = { s: "Smal", m: "Middel", l: "Breed" };
export const kpiLabel = (id: KpiCard) => KPI_CARDS.find((k) => k.id === id)!.label;

/** What is being dragged; `index` decides on which side of a block it lands. */
export type Drag = { group: string; id: string; index: number } | null;

/**
 * A block or key figure while customising: drag it anywhere, or use the grip
 * with the arrow keys. A line shows where it lands. On a phone the grip is
 * replaced by two arrows.
 */
export function EditItem({ group, id, label, index, count, drag, onDrag, onDropHere, onStep, onHide, tools, className = "", children, ...rest }: {
  group: string;
  id: string;
  label: string;
  index: number;
  count: number;
  drag: Drag;
  onDrag: (d: Drag) => void;
  onDropHere: (from: string) => void;
  onStep: (dir: -1 | 1) => void;
  onHide: () => void;
  tools?: ReactNode;
  className?: string;
  children: ReactNode;
} & Record<`data-${string}`, string | undefined>) {
  const [over, setOver] = useState(false);
  const mobile = useMobile();
  const accepts = !!drag && drag.group === group && drag.id !== id;
  const step = (dir: -1 | 1) => {
    if (index + dir >= 0 && index + dir < count) onStep(dir);
  };
  return (
    <div
      {...rest}
      className={"dash-edit " + className + (drag?.id === id && drag.group === group ? " is-dragging" : "") + (over && accepts ? (drag.index < index ? " is-after" : " is-before") : "")}
      draggable={!mobile}
      onDragStart={(e: DragEvent) => {
        e.stopPropagation();
        e.dataTransfer.setData("text/plain", label);
        e.dataTransfer.effectAllowed = "move";
        onDrag({ group, id, index });
      }}
      onDragEnd={() => onDrag(null)}
      onDragOver={(e) => {
        if (!accepts) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        if (!accepts) return;
        e.preventDefault();
        setOver(false);
        onDropHere(drag.id);
      }}
    >
      <div className="dash-tools">
        <button
          type="button"
          className="dash-tool dash-grip"
          data-grip={id}
          aria-label={`${label} verplaatsen, plek ${index + 1} van ${count}. Gebruik de pijltjestoetsen.`}
          title="Sleep, of gebruik de pijltjestoetsen"
          onKeyDown={(e) => {
            const dir = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
            if (!dir) return;
            e.preventDefault();
            step(dir);
          }}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
        <span className="dash-tools-name">{label}</span>
        {tools}
        <span className="dash-steps">
          <button type="button" className="dash-tool" aria-label={label + " omhoog"} disabled={index === 0} onClick={() => step(-1)}><ArrowUp size={16} aria-hidden="true" /></button>
          <button type="button" className="dash-tool" aria-label={label + " omlaag"} disabled={index === count - 1} onClick={() => step(1)}><ArrowDown size={16} aria-hidden="true" /></button>
        </span>
        <button type="button" className="dash-tool" aria-label={label + " verbergen"} title="Verbergen" onClick={onHide}>
          <EyeOff size={16} aria-hidden="true" />
        </button>
      </div>
      {/* Only to look at while customising: links in it do nothing. */}
      <div className="dash-edit-view" inert>{children}</div>
    </div>
  );
}

/** Width of a block, only when there is a choice. */
export function SizePicker({ id, layout, onChange }: { id: DashboardBlock; layout: DashboardLayout; onChange: (l: DashboardLayout) => void }) {
  const sizes = blockInfo(id).sizes as readonly WidgetSize[];
  if (sizes.length < 2) return null;
  return (
    <span className="dash-sizes" role="group" aria-label={"Breedte van " + blockInfo(id).label}>
      {sizes.map((s) => (
        <button key={s} type="button" aria-label={SIZE_LABEL[s]} title={SIZE_LABEL[s]} aria-pressed={sizeOf(layout, id) === s} onClick={() => onChange(resizeBlock(layout, id, s))}>{s.toUpperCase()}</button>
      ))}
    </span>
  );
}

/** "Toevoegen": everything that is not on the dashboard, with one line about it. */
export function AddPanel({ layout, onAdd, onClose }: { layout: DashboardLayout; onAdd: (next: DashboardLayout, id: string, label: string) => void; onClose: () => void }) {
  const figuresOff = layout.hidden.includes("overview");
  const withFigures = figuresOff ? toggleBlock(layout, "overview") : layout;
  const kpis = KPI_CARDS.filter((k) => kpiOffered(k.id) && (figuresOff || !shownKpis(layout).includes(k.id)));
  const groups = [
    {
      id: "figures", label: "Kerncijfers",
      items: kpis.map((k) => ({ id: k.id as string, label: k.label as string, about: k.about as string, next: shownKpis(layout).includes(k.id) ? withFigures : toggleKpi(withFigures, k.id) })),
    },
    ...sectionsOf(layout).filter((s) => s !== "figures").map((s) => ({
      id: s as string, label: sectionInfo(s).label as string,
      items: layout.order.filter((id) => layout.hidden.includes(id) && sectionOf(id) === s && blockOffered(id)).map((id) => ({ id: id as string, label: blockInfo(id).label as string, about: blockInfo(id).about as string, next: toggleBlock(layout, id) })),
    })),
  ].filter((g) => g.items.length);
  return (
    <aside className="dash-add" aria-labelledby="dash-add-title">
      <header>
        <h2 id="dash-add-title" tabIndex={-1}>Toevoegen</h2>
        <button type="button" className="dash-tool dash-add-close" aria-label="Toevoegen sluiten" onClick={onClose}><X size={16} aria-hidden="true" /></button>
      </header>
      {!groups.length && <p className="dv-muted">Alles staat al op je dashboard.</p>}
      {groups.map((g) => (
        <section key={g.id} aria-label={g.label}>
          <h3>{g.label}</h3>
          <ul>
            {g.items.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => onAdd(i.next, i.id, i.label)} aria-label={i.label + " toevoegen"} aria-describedby={"dash-about-" + g.id + i.id}>
                  <span>
                    <strong>{i.label}</strong>
                    <small id={"dash-about-" + g.id + i.id}>{i.about}</small>
                  </span>
                  <Plus size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </aside>
  );
}
