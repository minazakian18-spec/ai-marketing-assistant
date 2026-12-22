"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowDownUp, Clock, Lock, Search } from "lucide-react";
import { Menu, type MenuItem } from "@/components/menu";
import { BrandIcon } from "@/components/brand-icon";
import { replyDeadline, type Channel, type ConversationView } from "@/lib/inbox/shared";
import { isChannelFolder, type Folder } from "@/lib/inbox/channel-default";
import type { SortOrder } from "./channel-rail";
import { initials, listTime } from "./format";

// Contact avatar with the channel's logo as a small badge.
export function ContactAvatar({ name, channel, size = 38 }: { name: string; channel: Channel; size?: number }) {
  return (
    <span className="ib-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }} aria-hidden="true">
      {initials(name)}
      <span className="ib-avatar-badge">
        <BrandIcon brand={channel} size={Math.max(11, Math.round(size * 0.32))} />
      </span>
    </span>
  );
}

/** Unanswered with little or no time left: icon and words, not colour alone. */
function Deadline({ c, now }: { c: ConversationView; now: number }) {
  const d = replyDeadline(c, now);
  if (!d) return null;
  const Icon = d.state === "soon" ? Clock : Lock;
  return (
    <span className={"ib-deadline is-" + d.state} title={d.title}>
      <Icon size={11} aria-hidden="true" />
      <span aria-hidden="true">{d.label}</span>
      <span className="sr-only">{d.title}</span>
    </span>
  );
}

export function ConversationList({
  conversations,
  folder,
  title,
  selectedId,
  query,
  loading,
  hasMore,
  unread,
  sort,
  onSort,
  onQuery,
  onSelect,
  onMore,
  empty,
}: {
  conversations: ConversationView[];
  /** The chosen view; null while the saved choice is being read. */
  folder: Folder | null;
  title: string;
  selectedId: string | null;
  query: string;
  loading: boolean;
  hasMore: boolean;
  unread: number;
  sort: SortOrder;
  onSort: (s: SortOrder) => void;
  onQuery: (q: string) => void;
  onSelect: (id: string) => void;
  onMore: () => void;
  /** The one message for an empty list. */
  empty: ReactNode;
}) {
  // The time left to answer runs on while the list is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const items: MenuItem[] = [
    { type: "heading", label: "Sorteren" },
    { label: "Nieuwste eerst", checked: sort === "newest", onSelect: () => onSort("newest") },
    { label: "Oudste eerst", checked: sort === "oldest", onSelect: () => onSort("oldest") },
  ];
  return (
    <aside className="ib-list" aria-label="Gesprekken">
      <div className="ib-list-head">
        <div className="ib-list-title">
          <h2>
            {isChannelFolder(folder) && <BrandIcon brand={folder} size={18} />}
            {title}
          </h2>
          {unread > 0 && <span className="ib-count">{unread} ongelezen</span>}
        </div>
        <div className="ib-search-row">
          <label className="ib-search">
            <Search size={15} aria-hidden="true" />
            <span className="sr-only">Zoek in gesprekken</span>
            <input type="search" placeholder="Zoeken" value={query} maxLength={100} onChange={(e) => onQuery(e.target.value)} />
          </label>
          <Menu label={"Sorteren: " + (sort === "newest" ? "nieuwste eerst" : "oudste eerst")} className={"ib-sort-menu" + (sort !== "newest" ? " is-active" : "")} trigger={<ArrowDownUp size={16} />} items={items} />
        </div>
      </div>
      <ul className="ib-items" key={folder + "|" + sort} tabIndex={-1}>
        {conversations.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={"ib-item" + (c.unread > 0 ? " is-unread" : "")}
              aria-current={selectedId === c.id ? "true" : undefined}
              onClick={() => onSelect(c.id)}
            >
              <ContactAvatar name={c.contact.name} channel={c.channel} />
              <span className="ib-item-main">
                <span className="ib-item-top">
                  <strong title={c.contact.name}>{c.contact.name}</strong>
                  <time dateTime={c.lastMessageAt}>{listTime(c.lastMessageAt)}</time>
                </span>
                <span className="ib-item-bottom">
                  <span className="ib-item-preview">
                    {c.lastDirection === "outbound" && <span className="ib-you">Jij: </span>}
                    {c.subject && c.channel === "gmail" ? c.subject + " — " : ""}
                    {c.preview || "—"}
                  </span>
                  <Deadline c={c} now={now} />
                  {c.unread > 0 && (
                    <span className="ib-unread" aria-label={c.unread + " ongelezen"}>
                      {c.unread > 9 ? "9+" : c.unread}
                    </span>
                  )}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!loading && !conversations.length && empty}
      {loading && !conversations.length && <p className="ib-list-empty">Gesprekken laden…</p>}
      {hasMore && (
        <button type="button" className="button secondary ib-more" onClick={onMore} disabled={loading}>
          {loading ? "Laden…" : "Meer laden"}
        </button>
      )}
    </aside>
  );
}
