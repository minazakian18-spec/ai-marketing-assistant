"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isBrowserDemo } from "@/lib/demo";
import { ArrowDown, ArrowUp, EyeOff, GripVertical, Plus, RotateCcw } from "lucide-react";
import {
  KPI_CARDS,
  blockInfo,
  blockOffered,
  kpiOffered,
  shownKpis,
  visibleBlocks,
  moveKpiTo,
  resizeBlock,
  sizeOf,
  toggleKpi,
  type WidgetSize,
  DASHBOARD_LAYOUT_KEY,
  DEFAULT_LAYOUT,
  isDefaultLayout,
  moveBlockTo,
  normalizeLayout,
  toggleBlock,
  type DashboardBlock,
  type DashboardLayout,
} from "@/lib/dashboard-layout";

/** Local fallback and migration for older layouts; signed-in choices sync to the account. */
export function useDashboardLayout() {
  const [layout, setLayout] = useState<DashboardLayout>(() => {
    const known = lastAnswer<{ layout?: unknown }>("/api/dashboard/preferences")?.layout;
    return known ? normalizeLayout(known) : DEFAULT_LAYOUT;
  });
  const changed = useRef(false);
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  function saveLayout(next: DashboardLayout) {
    pending.current = pending.current.catch(() => undefined).then(() => fetch("/api/dashboard/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layout: next }),
    }));
    return pending.current;
  }
  useEffect(() => {
    let local = DEFAULT_LAYOUT;
    try {
      const raw = localStorage.getItem(DASHBOARD_LAYOUT_KEY);
      if (raw) { local = normalizeLayout(JSON.parse(raw)); if (!lastAnswer("/api/dashboard/preferences")) setLayout(local); }
    } catch {
      // Unreadable or blocked storage: the default layout.
    }
    if (isBrowserDemo()) return;
    const controller = new AbortController();
    apiFetch("/api/dashboard/preferences")
      .then((r) => r.ok ? r.json() : null)
      .then((result) => {
        if (!result || changed.current || controller.signal.aborted) return;
        if (result.layout) setLayout(normalizeLayout(result.layout));
        else if (!isDefaultLayout(local)) void saveLayout(local);
      })
      .catch(() => { /* Keep the browser copy if offline. */ });
    return () => controller.abort();
  }, []);
  function update(next: DashboardLayout) {
    changed.current = true;
    setLayout(next);
    try {
      if (isDefaultLayout(next)) localStorage.removeItem(DASHBOARD_LAYOUT_KEY);
      else localStorage.setItem(DASHBOARD_LAYOUT_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the choice holds until the page is reloaded.
    }
    if (!isBrowserDemo()) void saveLayout(next);
  }
  return [layout, update] as const;
}

const label = (id: DashboardBlock) => blockInfo(id).label;
const SIZE_LABEL: Record<WidgetSize, string> = { s: "Smal", m: "Middel", l: "Breed" };

export function DashboardCustomizer({ layout, onChange, onClose }: { layout: DashboardLayout; onChange: (l: DashboardLayout) => void; onClose: () => void }) {
  const shown = visibleBlocks(layout);
  const hidden = layout.order.filter((id) => layout.hidden.includes(id) && blockOffered(id));
  const kpis = shownKpis(layout);
  const offKpis = KPI_CARDS.filter((k) => !kpis.includes(k.id) && kpiOffered(k.id));
  return (
    <section className="dash-custom" aria-labelledby="dash-custom-title">
      <div className="dash-custom-head">
        <div>
          <h2 id="dash-custom-title">Dashboard aanpassen</h2>
          <p><span className="mb-hide">Sleep widgets op het dashboard of gebruik de pijltjes.</span><span className="mb-only">Gebruik de pijltjes om een blok te verplaatsen.</span> Je keuze wordt bij je account bewaard.</p>
        </div>
        <div className="dash-custom-actions">
          {!isDefaultLayout(layout) && (
            <button type="button" className="button secondary small" onClick={() => onChange(DEFAULT_LAYOUT)}>
              <RotateCcw size={13} aria-hidden="true" /> Standaard
            </button>
          )}
          <button type="button" className="button primary small" onClick={onClose}>
            Klaar
          </button>
        </div>
      </div>
      <div className="dash-custom-cols">
        <div>
          <h3>Widgets</h3>
          <ol className="dash-custom-list">
            {shown.map((id, i) => {
              const sizes = blockInfo(id).sizes as readonly WidgetSize[];
              return (
                <li key={id}>
                  <span className="dash-custom-name">{label(id)}</span>
                  {sizes.length > 1 && (
                    <select className="dash-custom-size" aria-label={"Breedte van " + label(id)} value={sizeOf(layout, id)} onChange={(e) => onChange(resizeBlock(layout, id, e.target.value as WidgetSize))}>
                      {sizes.map((sz) => <option key={sz} value={sz}>{SIZE_LABEL[sz]}</option>)}
                    </select>
                  )}
                  <button type="button" className="dash-custom-btn is-icon" aria-label={label(id) + " omhoog"} disabled={i === 0} onClick={() => onChange(moveBlockTo(layout, id, shown[i - 1]))}>
                    <ArrowUp size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="dash-custom-btn is-icon" aria-label={label(id) + " omlaag"} disabled={i === shown.length - 1} onClick={() => onChange(moveBlockTo(layout, id, shown[i + 1]))}>
                    <ArrowDown size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="dash-custom-btn is-icon" aria-label={"Verberg " + label(id)} onClick={() => onChange(toggleBlock(layout, id))}>
                    <EyeOff size={15} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
          {hidden.length > 0 && (
            <>
              <h3>Toevoegen</h3>
              <ul className="dash-custom-add">
                {hidden.map((id) => (
                  <li key={id}>
                    <button type="button" className="dash-custom-chip" onClick={() => onChange(toggleBlock(layout, id))} aria-label={"Voeg " + label(id) + " toe"}>
                      <Plus size={13} aria-hidden="true" /> {label(id)}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div>
          <h3>Kerncijfers</h3>
          <ol className="dash-custom-list">
            {kpis.map((id, i) => {
              const name = KPI_CARDS.find((k) => k.id === id)!.label;
              return (
                <li key={id}>
                  <span className="dash-custom-name">{name}</span>
                  <button type="button" className="dash-custom-btn is-icon" aria-label={name + " naar links"} disabled={i === 0} onClick={() => onChange(moveKpiTo(layout, id, kpis[i - 1]))}>
                    <ArrowUp size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="dash-custom-btn is-icon" aria-label={name + " naar rechts"} disabled={i === kpis.length - 1} onClick={() => onChange(moveKpiTo(layout, id, kpis[i + 1]))}>
                    <ArrowDown size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="dash-custom-btn is-icon" aria-label={"Verberg " + name} onClick={() => onChange(toggleKpi(layout, id))}>
                    <EyeOff size={15} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
          {offKpis.length > 0 && (
            <ul className="dash-custom-add">
              {offKpis.map((k) => (
                <li key={k.id}>
                  <button type="button" className="dash-custom-chip" onClick={() => onChange(toggleKpi(layout, k.id))} aria-label={"Voeg kerncijfer " + k.label + " toe"}>
                    <Plus size={13} aria-hidden="true" /> {k.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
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
      className={"dash-block dv-cell" + (dragging ? " is-dragging" : "") + (over ? " is-over" : "")}
      data-size={sizeOf(layout, id)}
      data-widget={id}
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
