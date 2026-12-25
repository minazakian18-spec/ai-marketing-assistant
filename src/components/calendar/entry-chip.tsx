"use client";
import type { DragEvent } from "react";
import { Sparkles } from "lucide-react";
import { statusMeta } from "@/lib/calendar-data";
import { EntryIcon } from "./entry-icon";
import type { Entry } from "./model";

/**
 * One compact calendar item: channel icon, time, short title, and the status
 * as colour (left bar + soft tint) and in the accessible name. Mafix content
 * made by autopilot/Agent gets a small sparkle; own content no extra icon.
 */
export function EntryChip({
  entry,
  time,
  draggable,
  onDragStart,
  onClick,
}: {
  entry: Entry;
  time?: string;
  draggable?: boolean;
  onDragStart?: (e: DragEvent<HTMLButtonElement>) => void;
  onClick: () => void;
}) {
  const status = entry.item ? statusMeta(entry.item.status, entry.item.simulated).label : "";
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={onDragStart}
      className={"cal-chip" + (entry.allDay ? " is-allday" : "") + (entry.kind === "mafix" ? " is-mafix" : "")}
      data-status={entry.status}
      style={{ ["--chip" as string]: entry.color }}
      onClick={onClick}
      title={[entry.title, status].filter(Boolean).join(" · ")}
      aria-label={[[time, entry.title].filter(Boolean).join(" "), status].filter(Boolean).join(", ")}
    >
      <EntryIcon entry={entry} />
      {time && <time>{time}</time>}{" "}
      <span>{entry.title}</span>
      {entry.item?.automated && <Sparkles size={11} className="cal-chip-ai" aria-hidden="true" />}
    </button>
  );
}
