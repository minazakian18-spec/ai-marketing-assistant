"use client";
import { useState } from "react";
import { ChevronDown, GripVertical, Sparkles } from "lucide-react";
import { channelLabel, statusMeta, type CalendarItem } from "@/lib/calendar-data";
import { SocialIcons } from "./entry-icon";
import { GmailLogo } from "@/components/brand-logos";
import { DRAG_UNPLANNED } from "./month-grid";
import { STATUS_COLOR } from "./model";

/**
 * Content without a date (concepts, items waiting for approval, approved but
 * not yet planned). Stays reachable without a made-up date: drag an item onto
 * a day or time slot, or open it and use "Inplannen".
 */
export function UnplannedTray({ items, onOpen }: { items: CalendarItem[]; onOpen: (item: CalendarItem) => void }) {
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 6);
  return (
    <section className="cal-group cal-unplanned" aria-label="Ongeplande content">
      <button type="button" className="cal-group-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h2>
          Ongepland <span className="cal-count">{items.length}</span>
        </h2>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open &&
        (items.length ? (
          <>
            <p className="cal-note">Sleep een item naar een dag om het in te plannen.</p>
            <ul className="cal-unplanned-list">
              {shown.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_UNPLANNED, i.id);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => onOpen(i)}
                    style={{ ["--chip" as string]: STATUS_COLOR[i.status] }}
                    aria-label={`${i.title}, ${channelLabel(i)}, ${statusMeta(i.status, i.simulated).label}. Openen of slepen om in te plannen.`}
                  >
                    <GripVertical size={13} className="cal-unplanned-grip" aria-hidden="true" />
                    {i.mediaUrl ? (
                      <img src={i.mediaUrl} alt="" className="cal-unplanned-thumb" />
                    ) : (
                      <span className="cal-unplanned-thumb is-icon" aria-hidden="true">
                        {i.channel === "E-mail" ? <GmailLogo size={14} /> : <SocialIcons platforms={i.platforms} size={13} />}
                      </span>
                    )}
                    <span className="cal-unplanned-text">
                      <strong>{i.title || i.contentType}</strong>
                      <small>
                        <span className="cal-status-dot" aria-hidden="true" />
                        {statusMeta(i.status, i.simulated).label}
                        {i.automated && <Sparkles size={10} aria-hidden="true" />}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {items.length > 6 && (
              <button type="button" className="text-link cal-unplanned-more" onClick={() => setAll(!all)}>
                {all ? "Minder tonen" : `Alle ${items.length} tonen`}
              </button>
            )}
          </>
        ) : (
          <p className="cal-note">Alles is ingepland. Nieuwe concepten zonder datum verschijnen hier.</p>
        ))}
    </section>
  );
}
