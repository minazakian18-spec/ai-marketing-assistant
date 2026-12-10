"use client";
import { CircleDot, Inbox } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import type { Channel } from "@/lib/inbox/shared";
import { CHANNEL_ORDER } from "@/lib/inbox/channel-default";

// Left column of the Inbox: two views (everything, unread) and the channels
// with their connection state and unread counts. Sorting lives in the list's
// menu. On phones it becomes a scrollable strip above the conversation list.

export type ChannelState = { channel: Channel; state: "not_connected" | "connected" | "reconsent" | "reconnect" | "selection" | "error"; account: string };
export type SortOrder = "newest" | "oldest";

export { CHANNEL_ORDER };
export const CHANNEL_NAME: Record<Channel, string> = {
  instagram: "Instagram Direct",
  messenger: "Facebook",
  gmail: "Gmail",
};

export function stateLabel(s?: ChannelState["state"]) {
  if (!s || s === "not_connected") return "Niet verbonden";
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
    <span className="ib-rail-count" aria-label={n + " " + label}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function ChannelRail({
  channels,
  unreadByChannel,
  channel,
  all = false,
  onAll,
  unreadOnly = false,
  onUnread,
  onChannel,
  showChannels = true,
}: {
  channels: ChannelState[] | null;
  unreadByChannel: Partial<Record<Channel, number>>;
  channel: Channel | "";
  all?: boolean;
  onAll?: () => void;
  /** "Ongelezen": every channel, unread conversations only. */
  unreadOnly?: boolean;
  onUnread?: () => void;
  onChannel: (c: Channel) => void;
  /** Hidden when the Inbox is embedded in one channel (Social or E-mail). */
  showChannels?: boolean;
}) {
  const state = (c: Channel) => channels?.find((x) => x.channel === c)?.state;
  const totalUnread = Object.values(unreadByChannel).reduce((a, b) => a + (b || 0), 0);
  if (!showChannels) return null;
  return (
    <nav className="ib-rail" aria-label="Filters en kanalen">
      {onAll && (
        <div className="ib-rail-group">
          <ul className="ib-rail-list">
            <li>
              <button type="button" className="ib-rail-item is-on" aria-current={all && !unreadOnly ? "true" : undefined} onClick={onAll}>
                <span className="ib-rail-icon">
                  <Inbox size={16} aria-hidden="true" />
                </span>
                <span className="ib-rail-label">Alle berichten</span>
              </button>
            </li>
            {onUnread && (
              <li>
                <button type="button" className="ib-rail-item is-on" aria-current={all && unreadOnly ? "true" : undefined} onClick={onUnread}>
                  <span className="ib-rail-icon">
                    <CircleDot size={16} aria-hidden="true" />
                  </span>
                  <span className="ib-rail-label">Ongelezen</span>
                  <Count n={totalUnread} label="ongelezen" />
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
      <div className="ib-rail-group">
        <h3 className="ib-rail-heading">Kanalen</h3>
        <ul className="ib-rail-list">
          {CHANNEL_ORDER.map((c) => {
            const s = state(c);
            return (
              <li key={c}>
                <button
                  type="button"
                  className={"ib-rail-item is-" + tone(s)}
                  aria-current={!all && channel === c ? "true" : undefined}
                  onClick={() => onChannel(c)}
                  title={CHANNEL_NAME[c] + " · " + (c === "gmail" ? "E-mail lezen komt later; versturen werkt via E-mailmarketing" : stateLabel(s))}
                >
                  <span className="ib-rail-icon">
                    <BrandIcon brand={c} size={18} />
                    <span className={"ib-rail-dot is-" + tone(s)} aria-hidden="true" />
                  </span>
                  <span className="ib-rail-label">
                    {CHANNEL_NAME[c]}
                    <small>{c === "gmail" ? "Lezen komt later" : stateLabel(s)}</small>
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
