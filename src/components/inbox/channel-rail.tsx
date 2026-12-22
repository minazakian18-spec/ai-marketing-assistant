"use client";
import { useEffect, useRef } from "react";
import { CircleDot, Inbox, Reply } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import type { Channel } from "@/lib/inbox/shared";
import { CHANNEL_ORDER, type Folder } from "@/lib/inbox/channel-default";

// The Inbox' own navigation: three views over all channels and the channels
// with their connection state. A column on wide screens, otherwise one row
// above the conversations (inbox.css). Sorting lives in the list.

export type ChannelState = { channel: Channel; state: "not_connected" | "connected" | "reconsent" | "reconnect" | "selection" | "error"; account: string };
export type SortOrder = "newest" | "oldest";

export const CHANNEL_NAME: Record<Channel, string> = {
  instagram: "Instagram Direct",
  messenger: "Facebook",
  gmail: "Gmail",
};

export function stateLabel(s?: ChannelState["state"]) {
  if (!s || s === "not_connected") return "Koppelen";
  if (s === "connected") return "Verbonden";
  if (s === "selection") return "Actie vereist";
  if (s === "reconnect") return "Opnieuw verbinden";
  if (s === "reconsent") return "Actie vereist";
  return "Fout";
}
const tone = (s?: ChannelState["state"]) => (!s || s === "not_connected" ? "off" : s === "connected" ? "on" : "warn");

function Count({ n, label }: { n: number; label: string }) {
  if (!n) return null;
  return (
    <span className="ib-rail-count">
      <span aria-hidden="true">{n > 99 ? "99+" : n}</span>
      <span className="sr-only">{n + " " + label}</span>
    </span>
  );
}

export function ChannelRail({
  channels,
  folder,
  replies,
  unread,
  unreadByChannel,
  onFolder,
}: {
  channels: ChannelState[] | null;
  folder: Folder | null;
  /** Conversations that wait for an answer, over all channels. */
  replies: number;
  /** Conversations with unread messages, over all channels. */
  unread: number;
  unreadByChannel: Partial<Record<Channel, number>>;
  onFolder: (f: Folder) => void;
}) {
  const nav = useRef<HTMLElement>(null);
  // As a row it can be wider than the screen: keep the chosen one in sight.
  useEffect(() => {
    const row = nav.current, item = row?.querySelector<HTMLElement>("[aria-current]");
    if (!row || !item || row.scrollWidth <= row.clientWidth) return;
    const box = row.getBoundingClientRect(), it = item.getBoundingClientRect();
    if (it.left < box.left) row.scrollLeft += it.left - box.left - 10;
    else if (it.right > box.right) row.scrollLeft += it.right - box.right + 10;
  }, [folder, channels]);
  const views = [
    { id: "all" as const, label: "Alle berichten", Icon: Inbox, count: 0, unit: "" },
    { id: "reply" as const, label: "Te beantwoorden", Icon: Reply, count: replies, unit: "te beantwoorden" },
    { id: "unread" as const, label: "Ongelezen", Icon: CircleDot, count: unread, unit: "ongelezen" },
  ];
  return (
    <nav className="ib-rail" ref={nav} aria-label="Filters en kanalen">
      <div className="ib-rail-group">
        <ul className="ib-rail-list">
          {views.map(({ id, label, Icon, count, unit }) => (
            <li key={id}>
              <button type="button" className="ib-rail-item" aria-current={folder === id ? "true" : undefined} onClick={() => onFolder(id)}>
                <span className="ib-rail-icon">
                  <Icon size={16} aria-hidden="true" />
                </span>
                <span className="ib-rail-label">{label}</span>
                <Count n={count} label={unit} />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="ib-rail-group">
        <h3 className="ib-rail-heading">Kanalen</h3>
        <ul className="ib-rail-list">
          {CHANNEL_ORDER.map((c) => {
            // Until the states are known nothing is claimed about them.
            const s = channels?.find((x) => x.channel === c)?.state;
            const known = channels !== null;
            return (
              <li key={c}>
                <button
                  type="button"
                  className={"ib-rail-item" + (known ? " is-" + tone(s) : "")}
                  aria-current={folder === c ? "true" : undefined}
                  onClick={() => onFolder(c)}
                  title={CHANNEL_NAME[c] + (known ? " · " + stateLabel(s) : "")}
                >
                  <span className="ib-rail-icon">
                    <BrandIcon brand={c} size={18} />
                    {known && <span className={"ib-rail-dot is-" + tone(s)} aria-hidden="true" />}
                  </span>
                  <span className="ib-rail-label">
                    {CHANNEL_NAME[c]}
                    {known && <small>{stateLabel(s)}</small>}
                  </span>
                  <Count n={unreadByChannel[c] || 0} label="ongelezen" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
