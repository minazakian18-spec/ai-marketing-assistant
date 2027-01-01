"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Check, ListFilter, PenLine, Search, X } from "lucide-react";
import { Menu, type MenuItem } from "@/components/menu";
import { BrandIcon } from "@/components/brand-icon";
import { IconButton } from "@/components/ui";
import { capabilities, replyDeadline, type Channel, type ConversationView } from "@/lib/inbox/shared";
import { CHANNEL_ORDER, type InboxTab } from "@/lib/inbox/channel-default";
import { CHANNEL_NAME, PROBLEM, stateLabel, type ChannelState, type SortOrder } from "./channels";
import { ChannelIcon } from "./channel-icon";
import { listTime } from "./format";

const TABS: [InboxTab, string][] = [
  ["all", "Alle"],
  ["reply", "Te beantwoorden"],
  ["unread", "Ongelezen"],
];
const many = (n: number) => Array.from({ length: n }, (_, i) => i);

function Row({ c, now, open, onSelect }: { c: ConversationView; now: number; open: boolean; onSelect: () => void }) {
  const deadline = replyDeadline(c, now);
  return (
    <button type="button" className={"ib-item" + (c.unread > 0 ? " is-unread" : "")} aria-current={open ? "true" : undefined} onClick={onSelect}>
      <span className="ib-item-top">
        <strong title={c.contact.name}>{c.contact.name}</strong>
        {c.unread > 0 && <span className="sr-only">{c.unread} ongelezen</span>}
        {c.status === "resolved" && (
          <span className="ib-item-done" title="Afgehandeld">
            <Check size={13} aria-hidden="true" />
            <span className="sr-only">Afgehandeld</span>
          </span>
        )}
        <time dateTime={c.lastMessageAt}>{listTime(c.lastMessageAt)}</time>
      </span>
      <span className="ib-item-bottom">
        <span className="ib-item-preview">
          {c.lastDirection === "outbound" && "Jij: "}
          {c.subject && c.channel === "gmail" ? c.subject + " — " : ""}
          {c.preview || "—"}
        </span>
        {/* Words, no colour alone: little or no time left to answer. */}
        {deadline && (
          <span className={"ib-deadline is-" + deadline.state} title={deadline.title}>
            <span aria-hidden="true">{deadline.label}</span>
            <span className="sr-only">{deadline.title}</span>
          </span>
        )}
        <ChannelIcon channel={c.channel} size={14} />
      </span>
    </button>
  );
}

export function ConversationList({
  conversations,
  tab,
  channel,
  counts,
  channels,
  selectedId,
  query,
  loading,
  hasMore,
  sort,
  bare,
  onTab,
  onChannel,
  onSort,
  onClear,
  onQuery,
  onSelect,
  onMore,
  onNewMail,
  empty,
}: {
  conversations: ConversationView[];
  tab: InboxTab;
  /** Only this channel; null is every channel. */
  channel: Channel | null;
  /** Numbers behind the tabs; unknown numbers are left out. */
  counts: Partial<Record<InboxTab, number>>;
  channels: ChannelState[] | null;
  selectedId: string | null;
  query: string;
  loading: boolean;
  hasMore: boolean;
  sort: SortOrder;
  /** Nothing to search or filter: only the title and the message. */
  bare: boolean;
  onTab: (t: InboxTab) => void;
  onChannel: (c: Channel | null) => void;
  onSort: (s: SortOrder) => void;
  /** Every channel, newest first, also what is not handled. */
  onClear: () => void;
  onQuery: (q: string) => void;
  onSelect: (id: string) => void;
  onMore: () => void;
  /** Only when this account can send e-mail. */
  onNewMail?: () => void;
  /** The one message for an empty list. */
  empty: ReactNode;
}) {
  // The time left to answer runs on while the list is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const filters = [channel && CHANNEL_NAME[channel], tab === "resolved" && "Afgehandeld", sort === "oldest" && "Oudste eerst"].filter(Boolean);
  const items: MenuItem[] = [
    { type: "heading", label: "Kanaal" },
    { label: "Alle kanalen", checked: !channel, onSelect: () => onChannel(null) },
    ...CHANNEL_ORDER.map((c) => ({
      label: CHANNEL_NAME[c],
      icon: <BrandIcon brand={c} size={15} />,
      // Until the states are known nothing is claimed about them.
      hint: channels ? stateLabel(channels.find((x) => x.channel === c)?.state) : undefined,
      checked: channel === c,
      onSelect: () => onChannel(c),
    })),
    { type: "separator" },
    { type: "heading", label: "Sorteren" },
    { label: "Nieuwste eerst", checked: sort === "newest", onSelect: () => onSort("newest") },
    { label: "Oudste eerst", checked: sort === "oldest", onSelect: () => onSort("oldest") },
    { type: "separator" },
    { label: "Alleen afgehandeld", checked: tab === "resolved", onSelect: () => onTab(tab === "resolved" ? "all" : "resolved") },
  ];
  const problems = (channels || []).filter((c) => PROBLEM[c.state]);
  return (
    <aside className="ib-list" aria-label="Gesprekken">
      <div className="ib-list-head">
        <div className="ib-list-title">
          <h1>Inbox</h1>
          {onNewMail && (
            <IconButton label="Nieuwe e-mail" className="ib-new-mail mb-hide" onClick={onNewMail}>
              <PenLine size={16} />
            </IconButton>
          )}
        </div>
        {!bare && (
          <>
            <div className="ib-search-row">
              <label className="ib-search">
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Zoek in gesprekken</span>
                <input type="search" placeholder="Zoeken" value={query} maxLength={100} onChange={(e) => onQuery(e.target.value)} />
              </label>
              <Menu label={"Filter en sortering" + (filters.length ? ": " + filters.join(", ") : "")} className={"ib-filter" + (filters.length ? " is-active" : "")} trigger={<ListFilter size={17} />} items={items} />
            </div>
            <div className="ib-tabs" role="group" aria-label="Gesprekken tonen">
              {TABS.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTab(id)}>
                  {label}
                  {!!counts[id] && <span className="ib-tab-count">{counts[id]}</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      {problems.map((p) => (
        <p key={p.channel} className="ib-problem" role="status">
          <span>{`${capabilities[p.channel].label} ${PROBLEM[p.state]}.`}</span>
          <Link href="/account/integraties">Oplossen</Link>
        </p>
      ))}
      {!bare && filters.length > 0 && (
        <p className="ib-filtered">
          <span>{filters.join(" · ")}</span>
          <button
            type="button"
            onClick={onClear}
          >
            <X size={13} aria-hidden="true" /> Wissen
          </button>
        </p>
      )}
      <ul className="ib-items" key={tab + "|" + channel + "|" + sort} tabIndex={-1}>
        {conversations.map((c) => (
          <li key={c.id}>
            <Row c={c} now={now} open={selectedId === c.id} onSelect={() => onSelect(c.id)} />
          </li>
        ))}
        {hasMore && (
          <li className="ib-more">
            <button type="button" className="button secondary" onClick={onMore} disabled={loading}>
              {loading ? "Laden…" : "Meer laden"}
            </button>
          </li>
        )}
      </ul>
      {!loading && !conversations.length && empty}
      {loading && !conversations.length && (
        <div className="ib-loading" role="status">
          <span className="sr-only">Gesprekken laden…</span>
          {many(8).map((i) => (
            <div key={i} aria-hidden="true">
              <span className="ui-skeleton" />
              <span className="ui-skeleton" />
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
