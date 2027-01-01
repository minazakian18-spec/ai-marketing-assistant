"use client";
import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowUp } from "lucide-react";
import {
  blockInfo, blocksIn, moveBlockTo, moveKpiTo, moveSection, sectionInfo, sectionsOf, shownKpis, spans, stepBlock, stepKpi, toggleBlock, toggleKpi,
  type DashboardBlock, type DashboardLayout, type DashboardSection, type KpiCard,
} from "@/lib/dashboard-layout";
import { AbsentWidget, KpiValue, Widget, useAbsent, useKpis, type Absent } from "./widgets";
import { EditItem, SizePicker, kpiLabel, type Drag } from "./customize";

type Edit = { onChange: (next: DashboardLayout, said: string) => void };
type Shown = Exclude<DashboardBlock, "overview">;

/** The key figures: one row. */
function Figures({ layout, edit, drag, onDrag }: { layout: DashboardLayout; edit?: Edit; drag: Drag; onDrag: (d: Drag) => void }) {
  const kpis = useKpis();
  const order = shownKpis(layout);
  if (!order.length) return edit ? <p className="dash-none">Geen kerncijfers gekozen. Voeg ze toe via Toevoegen.</p> : null;
  return (
    <ul className="dv-kpis" aria-label="Kerncijfers" style={{ "--n": order.length } as CSSProperties}>
      {order.map((id, i) => {
        const label = kpiLabel(id);
        const value = <KpiValue kpi={kpis[id]} label={label} />;
        const place = (next: DashboardLayout) => edit!.onChange(next, `${label}, plek ${shownKpis(next).indexOf(id) + 1} van ${order.length}.`);
        return (
          <li key={id} className="dv-kpi" data-kpi={id}>
            {edit ? (
              <EditItem group="kpi" id={id} label={label} index={i} count={order.length} drag={drag} onDrag={onDrag} onStep={(dir) => place(stepKpi(layout, id, dir))} onDropHere={(from) => edit.onChange(moveKpiTo(layout, from as KpiCard, id), `${kpiLabel(from as KpiCard)} verplaatst.`)} onHide={() => edit.onChange(toggleKpi(layout, id), `${label} verborgen.`)}>
                {value}
              </EditItem>
            ) : value}
          </li>
        );
      })}
    </ul>
  );
}

function Grid({ layout, ids, absent, edit, drag, onDrag }: { layout: DashboardLayout; ids: Shown[]; absent: Partial<Record<DashboardBlock, Absent>>; edit?: Edit; drag: Drag; onDrag: (d: Drag) => void }) {
  const wide = spans(layout, ids, 3), narrow = spans(layout, ids, 2);
  return (
    <div className="dv-grid">
      {ids.map((id, i) => {
        const label = blockInfo(id).label;
        const missing = absent[id];
        const content = missing ? <AbsentWidget id={id} absent={missing} /> : <Widget id={id} />;
        const cell = { "data-widget": id, "data-wide": String(wide[i]), "data-narrow": String(narrow[i]) };
        if (!edit) return <div key={id} className="dv-cell" {...cell}>{content}</div>;
        const place = (next: DashboardLayout) => edit.onChange(next, `${label}, plek ${blocksIn(next, blockInfo(id).section).indexOf(id) + 1} van ${ids.length}.`);
        return (
          <EditItem
            key={id}
            {...cell}
            className="dv-cell"
            group={blockInfo(id).section}
            id={id}
            label={label}
            index={i}
            count={ids.length}
            drag={drag}
            onDrag={onDrag}
            onStep={(dir) => place(stepBlock(layout, id, dir))}
            onDropHere={(from) => edit.onChange(moveBlockTo(layout, from as DashboardBlock, id), `${blockInfo(from as DashboardBlock).label} verplaatst.`)}
            onHide={() => edit.onChange(toggleBlock(layout, id), `${label} verborgen.`)}
            tools={<SizePicker id={id} layout={layout} onChange={(next) => edit.onChange(next, `Breedte van ${label} aangepast.`)} />}
          >
            {content}
          </EditItem>
        );
      })}
    </div>
  );
}

const list = (names: string[]) => (names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " en " + names.at(-1));

/** Results that cannot be shown, in as few lines as possible. */
function Notes({ ids, absent, demo }: { ids: DashboardBlock[]; absent: Partial<Record<DashboardBlock, Absent>>; demo: boolean }) {
  const off = ids.filter((id) => absent[id]);
  if (!off.length) return null;
  const name = (id: DashboardBlock) => blockInfo(id).label;
  if (demo) return <p className="dv-notes">In de testmodus zijn er geen gemeten resultaten. Met een echt account zie je hier {list(off.map(name))}.</p>;
  const connect = off.filter((id) => absent[id]!.connect);
  // The same problem for several blocks is one line.
  const rest = new Map<string, DashboardBlock[]>();
  for (const id of off) if (!absent[id]!.connect) rest.set(absent[id]!.text, [...(rest.get(absent[id]!.text) || []), id]);
  const lines: { key: string; warn: boolean; text: ReactNode; href: string; cta: string }[] = [
    ...(connect.length ? [{ key: "connect", warn: false, text: `Nog niet gekoppeld: ${list(connect.map(name))}.`, href: "/account/integraties", cta: "Koppelen" }] : []),
    ...[...rest].map(([text, who]) => ({ key: text, warn: true, text: <><strong>{list(who.map(name))}:</strong> {text}</>, href: absent[who[0]]!.href, cta: absent[who[0]]!.cta })),
  ];
  return (
    <ul className="dv-notes">
      {lines.map((l) => (
        <li key={l.key}>
          {l.warn && <AlertTriangle size={15} aria-hidden="true" />}
          <span>{l.text} <Link href={l.href}>{l.cta}</Link></span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The dashboard in sections: key figures, Vandaag, Resultaten and Mafix.
 * A section without blocks has no heading. On a phone "Aandacht nodig" always
 * comes first. With `edit` every block gets its tools (customize.tsx).
 */
export function Sections({ layout, edit, mobile, demo }: { layout: DashboardLayout; edit?: Edit; mobile: boolean; demo: boolean }) {
  const absent = useAbsent();
  const [drag, setDrag] = useState<Drag>(null);
  const shared = { layout, edit, drag, onDrag: setDrag };
  const first = mobile && !edit && blocksIn(layout, "today").includes("todos");
  const sections = sectionsOf(layout).filter((s) => blocksIn(layout, s).length || (edit && s === "figures"));
  function content(section: DashboardSection) {
    const all = blocksIn(layout, section);
    if (section === "figures") return all.length || edit ? <Figures {...shared} layout={all.length ? layout : { ...layout, kpis: [] }} /> : null;
    const ids = all.filter((id): id is Shown => id !== "overview" && !(first && id === "todos") && (!!edit || !absent[id]));
    const off = edit ? [] : all.filter((id) => absent[id]);
    if (!ids.length && !off.length) return null;
    return (
      <>
        <Notes ids={off} absent={absent} demo={demo} />
        {ids.length > 0 && <Grid {...shared} ids={ids} absent={absent} />}
      </>
    );
  }
  return (
    <div className="dash-sections" data-first={first || undefined}>
      {first && <div className="dv-cell" data-widget="todos"><Widget id="todos" /></div>}
      {sections.map((s, i) => {
        const inside = content(s);
        const label = sectionInfo(s).label;
        if (!inside) return null;
        return (
          <section key={s} className="dash-section" aria-label={label} data-section={s}>
            {(s !== "figures" || edit) && (
              <header className="dash-section-head">
                <h2>{label}</h2>
                {edit && (
                  <>
                    <button type="button" className="dash-tool" aria-label={`Sectie ${label} omhoog`} title="Sectie omhoog" disabled={i === 0} onClick={() => edit.onChange(moveSection(layout, s, -1), `Sectie ${label} omhoog verplaatst.`)}><ArrowUp size={16} aria-hidden="true" /></button>
                    <button type="button" className="dash-tool" aria-label={`Sectie ${label} omlaag`} title="Sectie omlaag" disabled={i === sections.length - 1} onClick={() => edit.onChange(moveSection(layout, s, 1), `Sectie ${label} omlaag verplaatst.`)}><ArrowDown size={16} aria-hidden="true" /></button>
                  </>
                )}
              </header>
            )}
            {inside}
          </section>
        );
      })}
    </div>
  );
}
