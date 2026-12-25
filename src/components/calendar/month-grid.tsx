"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { addDaysLocal, dayKey, formatTime, fromKey, onDay, sortEntries, startOfWeek, type Entry } from "./model";
import { EntryChip } from "./entry-chip";

const MAX = 3;
const WEEKDAYS = ["ma", "di", "wo", "do", "vr", "za", "zo"];
/** Drag payloads: an entry already on the calendar, or unplanned content from the tray. */
export const DRAG_ENTRY = "text/mafix-entry";
export const DRAG_UNPLANNED = "text/mafix-unplanned";

export function MonthGrid({
  anchor,
  entries,
  now,
  onSelect,
  onCreate,
  onMoveDay,
  onShowDay,
  onDropUnplanned,
}: {
  anchor: Date;
  entries: Entry[];
  now: Date;
  onSelect: (e: Entry) => void;
  onCreate: (day: Date) => void;
  onMoveDay: (e: Entry, day: Date) => void;
  onShowDay: (day: Date) => void;
  onDropUnplanned?: (itemId: string, day: Date) => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const start = startOfWeek(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  const days = Array.from({ length: 42 }, (_, i) => addDaysLocal(start, i));
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const today = dayKey(now);

  return (
    <div className="mg" role="grid" aria-label="Maandoverzicht">
      <div className="mg-weekdays" role="row">
        {WEEKDAYS.map((d) => (
          <div key={d} role="columnheader">
            {d}
          </div>
        ))}
      </div>
      <div className="mg-cells">
        {/* One row per week, for screen readers; the layout does not see it. */}
        {[0, 7, 14, 21, 28, 35].map((from) => (
          <div key={from} role="row" className="mg-row">
            {days.slice(from, from + 7).map((day) => {
              const key = dayKey(day);
              const list = onDay(entries, day).sort(sortEntries);
              const outside = day.getMonth() !== anchor.getMonth();
              const label = day.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
              return (
                <div
                  key={key}
                  role="gridcell"
                  className={"mg-cell" + (outside ? " is-outside" : "") + (key === today ? " is-today" : "") + (over === key ? " is-over" : "")}
                  onClick={(e) => {
                    if (e.target === e.currentTarget) onCreate(day);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (over !== key) setOver(key);
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === key ? null : o));
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setOver(null);
                    const unplanned = e.dataTransfer.getData(DRAG_UNPLANNED);
                    if (unplanned) return onDropUnplanned?.(unplanned, fromKey(key));
                    const entry = byKey.get(e.dataTransfer.getData(DRAG_ENTRY));
                    if (entry) onMoveDay(entry, fromKey(key));
                  }}
                >
                  <div className="mg-cell-head">
                    <button type="button" className="mg-date" onClick={() => onShowDay(day)} aria-label={label + ", dagweergave openen"}>
                      {day.getDate()}
                    </button>
                    <button type="button" className="mg-add" onClick={() => onCreate(day)} aria-label={"Plannen op " + label}>
                      <Plus size={13} aria-hidden="true" />
                    </button>
                  </div>
                  {list.slice(0, MAX).map((x) => (
                    <EntryChip
                      key={x.key}
                      entry={x}
                      time={x.allDay ? undefined : formatTime(x.start)}
                      draggable={x.editable}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_ENTRY, x.key);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={() => onSelect(x)}
                    />
                  ))}
                  {list.length > MAX && (
                    <button type="button" className="mg-more" onClick={() => onShowDay(day)}>
                      +{list.length - MAX} meer
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
