"use client";
import { apiFetch, keepAnswer, lastAnswer } from "@/lib/api-cache";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MessagesSquare, PenLine, Plug } from "lucide-react";
import { TopActions } from "@/components/mobile/top-actions";
import { usePanel } from "@/components/mobile/use-panel";
import { NewEmailDialog } from "@/components/inbox/new-email";

import { BrandIcon } from "@/components/brand-icon";
import { isBrowserDemo } from "@/lib/demo";
import { INBOX_UNREAD_EVENT } from "@/lib/use-inbox-unread";
import { capabilities, needsReply, type Channel, type ConversationView, type MessageView } from "@/lib/inbox/shared";
import { ConversationList } from "@/components/inbox/conversation-list";
import { CHANNEL_NAME, ChannelRail, type ChannelState, type SortOrder } from "@/components/inbox/channel-rail";
import { Thread, type ConversationPatch, type Detail, type RewriteStyle, type SendPayload, type Template } from "@/components/inbox/thread";
import { ContextPanel } from "@/components/inbox/context-panel";
import { useInboxFrame } from "@/components/inbox/use-inbox-frame";
import { DEMO_MEMBERS, demoDetail, demoText, demoThreads } from "@/lib/inbox/demo";
import { availableFolder, CHANNEL_ORDER, folderToRemember, INBOX_VIEW_KEY, isChannelFolder, listUrl, startFolder, type Folder } from "@/lib/inbox/channel-default";
import { PageLayout } from "@/components/page-layout";
import "@/app/inbox.css";

const PROBLEM: Partial<Record<ChannelState["state"], string>> = {
  reconsent: "heeft nieuwe toestemming nodig",
  reconnect: "moet opnieuw worden verbonden",
  selection: "wacht op een paginakeuze",
  error: "geeft een fout",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = init ? await fetch(url, init.body ? { ...init, headers: { "Content-Type": "application/json", ...init.headers } } : init) : await apiFetch(url);
  const d = await r.json().catch(() => ({}));
  if (!r.ok && !(d && d.status === "failed")) throw new Error(d.error || "Er ging iets mis. Probeer het opnieuw.");
  return d as T;
}
const DRAFTS = "inbox:drafts";
const uuid = () => crypto.randomUUID();
const CONNECT_TEXT: Partial<Record<Channel, string>> = {
  instagram: "Koppel je professionele Instagram-account om Direct-berichten hier te ontvangen en te beantwoorden.",
  messenger: "Koppel Instagram via Facebook om ook berichten van je Facebook-pagina hier te ontvangen en te beantwoorden.",
};
const byNewest = (a: ConversationView, b: ConversationView) => b.lastMessageAt.localeCompare(a.lastMessageAt) || b.id.localeCompare(a.id);
const byOldest = (a: ConversationView, b: ConversationView) => -byNewest(a, b);

const FOLDER_TITLE: Partial<Record<Folder, string>> = { all: "Alle berichten", reply: "Te beantwoorden", unread: "Ongelezen" };
const EMPTY_TEXT: Partial<Record<Folder, [string, string]>> = {
  all: ["Geen berichten", "Nieuwe berichten uit je gekoppelde kanalen verschijnen hier automatisch."],
  reply: ["Alles beantwoord", "Er wachten geen klanten op je antwoord."],
  unread: ["Alles gelezen", "Er wachten geen ongelezen berichten op je."],
};

type ListAnswer = {
  conversations: ConversationView[];
  nextCursor: string | null;
  channels: ChannelState[];
  unread: number;
  unreadByChannel: Record<Channel, number>;
  needsReply: number;
  userId: string;
};

type Outgoing = { conversationId: string; payload: SendPayload; message: MessageView };

/**
 * Customer conversations. Opens on "Alle berichten" or on the channel chosen
 * last time (lib/inbox/channel-default.ts). How many columns fit is decided in
 * inbox.css, from the width of the Inbox itself.
 */
export function InboxView() {
  const [demo] = useState(isBrowserDemo);
  // Opens on the channel chosen last time.
  const [folder, setFolder] = useState<Folder | null>(() => {
    try {
      return startFolder(window.localStorage.getItem(INBOX_VIEW_KEY));
    } catch {
      return startFolder(null); // storage unavailable
    }
  });
  // What this tab already knows is on screen at once; loadList asks again.
  const [known] = useState(() => (folder ? lastAnswer<ListAnswer>(listUrl(folder, "newest")) : undefined));
  const [sort, setSort] = useState<SortOrder>("newest");
  const [replies, setReplies] = useState(known?.needsReply || 0);
  const [unreadByChannel, setUnreadByChannel] = useState<Partial<Record<Channel, number>>>(known?.unreadByChannel || {});
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [conversations, setConversations] = useState<ConversationView[]>(known?.conversations || []);
  const [cursor, setCursor] = useState<string | null>(known?.nextCursor || null);
  const [loading, setLoading] = useState(!known);
  const [channels, setChannels] = useState<ChannelState[] | null>(known?.channels.filter((c) => c.channel !== "gmail") || null);
  const [gmailChannel, setGmailChannel] = useState<ChannelState | undefined>(known?.channels.find((c) => c.channel === "gmail"));
  const [userId, setUserId] = useState(known?.userId || "");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  // Narrow Inbox: which single column is shown.
  const [view, setView] = useState<"list" | "thread">("list");
  const [error, setError] = useState("");
  const [listFailed, setListFailed] = useState(false);
  // Typed answers stay while someone looks at another page (memory of this tab only).
  const [drafts, setDrafts] = useState<Record<string, string>>(() => lastAnswer(DRAFTS) ?? {});
  useEffect(() => keepAnswer(DRAFTS, drafts), [drafts]);
  const [outbox, setOutbox] = useState<Record<string, Outgoing>>({});
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const root = useRef<HTMLDivElement>(null);
  // The list that is on screen or on its way; late answers to an older
  // question (another channel or search) are ignored.
  const listKey = useRef("");
  // The user picked a view in this visit (then also a channel that still
  // has to be connected may be opened, to show how).
  const picked = useRef(false);
  const selectedRef = useRef<string | null>(null);
  const listScroll = useRef(0);
  // Test mode only: labelled example threads, changed locally, never sent.
  const [demoData, setDemoData] = useState<ReturnType<typeof demoThreads>>([]);
  // Closed at first; the contact panel opens from the conversation.
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(known?.unread || 0);
  const [composing, setComposing] = useState(false);
  const [notice, setNotice] = useState("");
  useInboxFrame(root);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const loadList = useCallback(
    async (more = false, silent = false) => {
      if (demo || !folder) return;
      const key = [folder, debounced, sort].join("|");
      if (!silent) {
        setLoading(more || !lastAnswer(listUrl(folder, sort, debounced)));
        listKey.current = key;
      }
      let moved = false;
      try {
        const d = await api<ListAnswer>(listUrl(folder, sort, debounced, more ? cursor : null));
        if (listKey.current !== key) return;
        // Gmail is not read into the Inbox (only gmail.send is requested); its
        // status is kept apart for "Nieuwe e-mail" (sending via Gmail).
        setGmailChannel(d.channels.find((c) => c.channel === "gmail"));
        setChannels(d.channels.filter((c) => c.channel !== "gmail"));
        // The remembered channel is no longer connected: open everything.
        if (!picked.current && availableFolder(folder, d.channels) !== folder) {
          moved = true;
          return setFolder("all");
        }
        setUserId(d.userId);
        setUnreadTotal(d.unread);
        setUnreadByChannel(d.unreadByChannel || {});
        setReplies(d.needsReply || 0);
        window.dispatchEvent(new CustomEvent(INBOX_UNREAD_EVENT, { detail: d.unread }));
        setConversations((prev) => {
          if (more) return [...prev, ...d.conversations.filter((c) => !prev.some((p) => p.id === c.id))];
          if (!silent) return d.conversations;
          const fresh = new Map(d.conversations.map((c) => [c.id, c]));
          const oldest = d.conversations[d.conversations.length - 1]?.lastMessageAt || "";
          // Later pages stay; on the first page the server's answer counts.
          const rest = prev.filter((p) => !fresh.has(p.id) && d.nextCursor && (sort === "oldest" ? p.lastMessageAt > oldest : p.lastMessageAt < oldest));
          return [...d.conversations, ...rest].sort(sort === "oldest" ? byOldest : byNewest);
        });
        if (more || !silent || !cursor) setCursor(d.nextCursor);
        setError("");
        setListFailed(false);
      } catch (e) {
        if (!silent && listKey.current === key) {
          setError(e instanceof Error ? e.message : "De inbox kon niet worden geladen.");
          setListFailed(true);
        }
      } finally {
        if (!silent && !moved && listKey.current === key) setLoading(false);
      }
    },
    [demo, folder, debounced, cursor, sort],
  );

  const loadDetail = useCallback(async (id: string, silent = false) => {
    if (isBrowserDemo()) {
      setDemoData((all) => {
        const next = all.map((t) => (t.conversation.id === id ? { ...t, conversation: { ...t.conversation, unread: 0 } } : t));
        const t = next.find((x) => x.conversation.id === id);
        if (t) setDetail(demoDetail(t));
        return next;
      });
      return;
    }
    try {
      const d = await api<Detail>("/api/inbox/" + id);
      if (selectedRef.current !== id) return;
      setDetail((prev) => {
        if (!silent || !prev || prev.conversation.id !== id) return d;
        const first = d.messages[0]?.createdAt || "";
        const older = prev.messages.filter((m) => m.createdAt < first && !d.messages.some((x) => x.id === m.id));
        return { ...d, messages: [...older, ...d.messages], hasMore: older.length ? prev.hasMore : d.hasMore };
      });
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
      setOutbox((prev) => {
        const next = { ...prev };
        for (const [k, o] of Object.entries(prev))
          if (o.conversationId === id && d.messages.some((m) => m.clientId === k && m.status !== "pending")) delete next[k];
        return next;
      });
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : "Het gesprek kon niet worden geladen.");
    }
  }, []);

  useEffect(() => {
    if (!folder) return;
    if (demo) {
      setDemoData((d) => (d.length ? d : demoThreads()));
      setChannels((["instagram", "messenger"] as Channel[]).map((c) => ({ channel: c, state: "connected", account: "Voorbeeld" })));
      setUserId(DEMO_MEMBERS[0].userId);
      setLoading(false);
      return;
    }
    void loadList(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, folder, debounced, sort]);

  // Live updates: refresh every 15 s while visible (messages arrive via
  // webhooks; e-mail is not read).
  useEffect(() => {
    if (!folder || demo) return;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      void loadList(false, true);
      if (selected) void loadDetail(selected, true);
    };
    const timer = window.setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [folder, demo, loadList, loadDetail, selected]);
  function chooseFolder(f: Folder) {
    picked.current = true;
    try {
      window.localStorage.setItem(INBOX_VIEW_KEY, folderToRemember(f));
    } catch {
      /* storage unavailable */
    }
    close();
    if (f === folder) return;
    setFolder(f);
    // Never the previous view's conversations under the new title: what this
    // tab knows of the new view, or nothing yet.
    if (!demo) {
      const next = lastAnswer<ListAnswer>(listUrl(f, sort, debounced));
      setConversations(next?.conversations || []);
      setCursor(next?.nextCursor || null);
      setLoading(!next);
    }
  }

  function close() {
    selectedRef.current = null;
    setSelected(null);
    setDetail(null);
    setView("list");
  }

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const find = <T extends HTMLElement>(css: string) => root.current?.querySelector<T>(css) ?? null;
  /** The contact panel lies over the conversation (no column of its own). */
  const detailsOverlay = () => {
    const panel = find(".ib-context");
    return !!panel && getComputedStyle(panel).position === "absolute";
  };

  function select(id: string) {
    if (view === "list") listScroll.current = find(".ib-items")?.scrollTop ?? 0;
    if (detailsOpen && detailsOverlay()) setDetailsOpen(false);
    selectedRef.current = id;
    setSelected(id);
    setView("thread");
    setTemplates(null);
    if (detail?.conversation.id !== id) setDetail((!demo && lastAnswer<Detail>("/api/inbox/" + id)) || null);
    void loadDetail(id);
  }

  function toggleDetails(open = !detailsOpen) {
    setDetailsOpen(open);
    // As a panel over the conversation it takes the keyboard focus, and gives
    // it back when it closes.
    window.requestAnimationFrame(() => {
      if (open) {
        if (detailsOverlay()) find(".ib-context-close")?.focus();
      } else find(".ib-details-btn")?.focus();
    });
  }

  // One column at a time: going back returns to the same place in the list.
  const shownView = useRef(view);
  useLayoutEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    const thread = root.current?.querySelector(".ib-thread");
    if (view === "list" && thread && getComputedStyle(thread).display === "none") {
      const items = root.current?.querySelector<HTMLElement>(".ib-items");
      if (items) items.scrollTop = listScroll.current;
      (root.current?.querySelector<HTMLElement>(".ib-item[aria-current]") ?? items)?.focus({ preventScroll: true });
    }
  }, [view]);

  // On a phone the open conversation takes the whole screen (mobile-pages.css)
  // and the phone's Back button returns to the list.
  const [full, setFull] = useState(false);
  useLayoutEffect(() => {
    const check = () => {
      const items = root.current?.querySelector(".ib-list");
      setFull(view === "thread" && !!selected && !!items && getComputedStyle(items).display === "none");
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [view, selected]);
  usePanel(full, () => setView("list"), false);
  usePanel(full && detailsOpen, () => setDetailsOpen(false), false);

  // The row that opened the conversation is hidden then: the keyboard focus
  // moves to the back button.
  const openId = detail?.conversation.id;
  useEffect(() => {
    const items = root.current?.querySelector(".ib-list");
    if (openId && items && getComputedStyle(items).display === "none") root.current?.querySelector<HTMLElement>(".ib-back")?.focus({ preventScroll: true });
  }, [openId]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || composing || e.defaultPrevented || (e.target as HTMLElement)?.closest?.("select,[role=menu]")) return;
      if (detailsOpen && detail) toggleDetails(false);
      else setView("list");
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  // Change one conversation in the list; the count follows the same rule.
  function patchListed(id: string, patch: Partial<ConversationView>) {
    const before = conversations.find((c) => c.id === id) ?? (detail?.conversation.id === id ? detail.conversation : undefined);
    if (before) setReplies((n) => Math.max(0, n + Number(needsReply({ ...before, ...patch })) - Number(needsReply(before))));
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)).sort(sort === "oldest" ? byOldest : byNewest));
  }

  async function deliver(clientId: string, o: Outgoing) {
    setOutbox((prev) => ({ ...prev, [clientId]: { ...o, message: { ...o.message, status: "pending", error: null } } }));
    try {
      const r = await api<{ status: string; error?: string }>(`/api/inbox/${o.conversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ clientId, ...o.payload }),
      });
      if (r.status === "failed") throw new Error(r.error || "Versturen is niet gelukt.");
      setOutbox((prev) => (prev[clientId] ? { ...prev, [clientId]: { ...prev[clientId], message: { ...prev[clientId].message, status: "sent" } } } : prev));
      // Answered: right away out of "Te beantwoorden", also when this
      // conversation is not on the first page that is refreshed below.
      patchListed(o.conversationId, { lastDirection: "outbound", lastMessageAt: new Date().toISOString(), preview: o.message.body.slice(0, 140) });
    } catch (e) {
      setOutbox((prev) => ({
        ...prev,
        [clientId]: { ...o, message: { ...o.message, status: "failed", error: e instanceof Error ? e.message : "Versturen is niet gelukt." } },
      }));
    }
    await loadDetail(o.conversationId, true);
    void loadList(false, true);
  }

  // Test mode: apply a change to the local example thread and its detail.
  function demoApply(id: string, fn: (t: ReturnType<typeof demoThreads>[number]) => ReturnType<typeof demoThreads>[number]) {
    setDemoData((all) => {
      const next = all.map((t) => (t.conversation.id === id ? fn(t) : t));
      const t = next.find((x) => x.conversation.id === id);
      if (t) setDetail(demoDetail(t));
      return next;
    });
  }
  function demoMessage(direction: "outbound" | "note", body: string): MessageView {
    return { id: "demo-" + uuid(), direction, author: "Jij", body, attachments: [], status: "sent", error: null, createdAt: new Date().toISOString() };
  }

  function send(payload: SendPayload) {
    if (!detail) return;
    if (demo) {
      const m = demoMessage("outbound", payload.template ? "Template: " + payload.template.name : payload.body);
      return demoApply(detail.conversation.id, (t) => ({
        messages: [...t.messages, m],
        conversation: { ...t.conversation, lastMessageAt: m.createdAt, preview: m.body.slice(0, 140), lastDirection: "outbound" },
      }));
    }
    const clientId = uuid();
    void deliver(clientId, {
      conversationId: detail.conversation.id,
      payload,
      message: {
        id: "tmp-" + clientId,
        clientId,
        direction: "outbound",
        author: "Jij",
        body: payload.template ? "Template: " + payload.template.name : payload.body,
        attachments: (payload.attachments || []).map((a) => ({ kind: "file", name: a.name, mimeType: a.mimeType })),
        status: "pending",
        error: null,
        createdAt: new Date().toISOString(),
      },
    });
  }

  async function note(body: string) {
    if (!detail) return;
    if (demo) return demoApply(detail.conversation.id, (t) => ({ ...t, messages: [...t.messages, demoMessage("note", body)] }));
    try {
      await api(`/api/inbox/${detail.conversation.id}/notes`, { method: "POST", body: JSON.stringify({ clientId: uuid(), body }) });
      await loadDetail(detail.conversation.id, true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "De notitie kon niet worden opgeslagen.");
    }
  }

  async function update(patch: ConversationPatch) {
    if (!detail) return;
    if (demo) {
      demoApply(detail.conversation.id, (t) => ({
        ...t,
        conversation: {
          ...t.conversation,
          ...(patch.status ? { status: patch.status } : {}),
          ...(patch.labels ? { labels: patch.labels } : {}),
          ...(patch.assignedUserId !== undefined ? { assignedUserId: patch.assignedUserId } : {}),
          ...(patch.unread ? { unread: 1 } : {}),
        },
      }));
      if (patch.unread || patch.status === "resolved") close();
      return;
    }
    const id = detail.conversation.id;
    const before = detail;
    setDetail({
      ...detail,
      conversation: {
        ...detail.conversation,
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.labels ? { labels: patch.labels } : {}),
        ...(patch.assignedUserId !== undefined ? { assignedUserId: patch.assignedUserId } : {}),
      },
    });
    try {
      await api("/api/inbox/" + id, { method: "PATCH", body: JSON.stringify(patch) });
      if (patch.status) patchListed(id, { status: patch.status });
      if (patch.unread || patch.status === "resolved") close();
      void loadList(false, true);
    } catch (e) {
      setDetail(before);
      setError(e instanceof Error ? e.message : "De wijziging kon niet worden opgeslagen.");
    }
  }

  async function ai(action: "reply" | "summary") {
    if (!detail) return null;
    // Test mode: a fixed example text, no AI call and no costs.
    if (demo) return demoText(detail.conversation.id, action);
    const d = await api<{ text: string }>(`/api/inbox/${detail.conversation.id}/ai`, { method: "POST", body: JSON.stringify({ action }) });
    return d.text;
  }

  async function rewrite(draft: string, style: RewriteStyle) {
    if (!detail || demo) return null;
    const d = await api<{ text: string }>(`/api/inbox/${detail.conversation.id}/ai`, { method: "POST", body: JSON.stringify({ action: "rewrite", draft, style }) });
    return d.text;
  }

  async function older() {
    if (!detail || !detail.messages.length) return;
    try {
      const d = await api<Detail>(`/api/inbox/${detail.conversation.id}?before=${encodeURIComponent(detail.messages[0].createdAt)}`);
      setDetail((prev) => (prev ? { ...prev, messages: [...d.messages.filter((m) => !prev.messages.some((p) => p.id === m.id)), ...prev.messages], hasMore: d.hasMore } : prev));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Oudere berichten konden niet worden geladen.");
    }
  }

  // No channel uses message templates.
  const loadTemplates = useCallback(() => {
    setTemplates([]);
  }, []);

  const shown: Detail | null = useMemo(() => {
    if (!detail) return null;
    const pending = Object.entries(outbox)
      .filter(([k, o]) => o.conversationId === detail.conversation.id && !detail.messages.some((m) => m.clientId === k && m.status !== "pending"))
      .map(([, o]) => o.message);
    const merged = detail.messages.filter((m) => !pending.some((p) => p.clientId && p.clientId === m.clientId));
    return { ...detail, messages: [...merged, ...pending] };
  }, [detail, outbox]);

  // In test mode the list is derived locally from the example threads.
  const demoList = useMemo(() => {
    const q = debounced.toLowerCase();
    // Like the server: contact, subject and message texts, not the notes.
    const text = (t: (typeof demoData)[number]) => [t.conversation.contact.name, t.conversation.contact.handle, t.conversation.subject, ...t.messages.filter((m) => m.direction !== "note").map((m) => m.body)].join(" ").toLowerCase();
    return demoData
      .filter((t) => !q || text(t).includes(q))
      .map((t) => t.conversation)
      .filter((c) => (isChannelFolder(folder) ? c.channel === folder : folder === "reply" ? needsReply(c) : folder === "unread" ? c.unread > 0 : true))
      .sort(sort === "oldest" ? byOldest : byNewest);
  }, [demoData, folder, debounced, sort]);
  const demoUnread = useMemo(() => {
    const out: Partial<Record<Channel, number>> = {};
    for (const t of demoData) if (t.conversation.unread > 0) out[t.conversation.channel] = (out[t.conversation.channel] || 0) + 1;
    return out;
  }, [demoData]);
  const list = demo ? demoList : folder === "reply" ? conversations.filter(needsReply) : conversations;
  const channelUnread = demo ? demoUnread : unreadByChannel;
  const unread = demo ? demoData.filter((t) => t.conversation.unread > 0).length : unreadTotal;
  const replyTotal = demo ? demoData.filter((t) => needsReply(t.conversation)).length : replies;

  const linked = (channels || []).filter((c) => c.state !== "not_connected");
  const problems = linked.filter((c) => PROBLEM[c.state]);
  const nothingLinked = !demo && channels !== null && linked.length === 0;
  const gmailConnected = gmailChannel?.state === "connected";
  // One message for an empty list: what is missing and what to do about it.
  const channel = isChannelFolder(folder) ? folder : null;
  const current = channel ? channels?.find((c) => c.channel === channel) : undefined;
  const [emptyTitle, emptyText] = (folder && EMPTY_TEXT[folder]) || ["Geen berichten", `Nieuwe berichten via ${channel ? CHANNEL_NAME[channel] : ""} verschijnen hier automatisch.`];
  const integrations = (label: string) => (
    <Link className="button primary" href="/account/integraties">
      <Plug size={15} aria-hidden="true" />
      {label}
    </Link>
  );
  const listEmpty = (
    <div className="ib-list-connect" role="status">
      {listFailed ? (
        <>
          <p className="ib-empty-title">Gesprekken niet geladen</p>
          <button type="button" className="button secondary" onClick={() => void loadList(false)}>
            Opnieuw proberen
          </button>
        </>
      ) : debounced ? (
        <p>Geen gesprekken gevonden.</p>
      ) : channel && (!current || current.state === "not_connected") ? (
        <>
          <BrandIcon brand={channel} size={22} />
          <p>{CONNECT_TEXT[channel]}</p>
          {integrations("Koppel " + CHANNEL_NAME[channel])}
        </>
      ) : channel && current && current.state !== "connected" ? (
        <>
          <BrandIcon brand={channel} size={22} />
          <p>{`${CHANNEL_NAME[channel]} ${PROBLEM[current.state]}.`}</p>
          {integrations(current.state === "selection" ? "Keuze maken" : "Opnieuw verbinden")}
        </>
      ) : nothingLinked ? (
        <>
          <div className="ib-empty-brands" aria-hidden="true">
            {CHANNEL_ORDER.map((c) => (
              <BrandIcon key={c} brand={c} size={20} />
            ))}
          </div>
          <p className="ib-empty-title">Koppel een kanaal</p>
          <p>Verbind Instagram of je Facebook-pagina. Daarna beantwoord je hier alle klantberichten.</p>
          {integrations("Kanaal koppelen")}
        </>
      ) : (
        <>
          <p className="ib-empty-title">{emptyTitle}</p>
          <p>{emptyText}</p>
        </>
      )}
    </div>
  );
  const newMail = !demo && gmailConnected && (
    <>
      <button type="button" className="button primary ib-new-mail mb-hide" onClick={() => setComposing(true)}>
        <PenLine size={15} aria-hidden="true" />
        Nieuwe e-mail
      </button>
      <TopActions>
        <button type="button" className="mb-top-button" aria-label="Nieuwe e-mail" onClick={() => setComposing(true)}>
          <PenLine aria-hidden="true" />
        </button>
      </TopActions>
    </>
  );
  // Nothing to choose from: the message gets the room of list and conversation.
  const nothingToShow = !loading && !list.length && !debounced && !selected;
  const content = (
    <div className="ib" ref={root} data-view={selected ? view : "list"} data-full={full || undefined} data-details={detailsOpen ? "open" : "closed"} data-empty={nothingToShow ? "yes" : "no"}>
      {problems.map((p) => (
        <p key={p.channel} className="ib-problem" role="status">
          <BrandIcon brand={p.channel} size={14} />
          {`${capabilities[p.channel].label} ${PROBLEM[p.state]}.`}
          <Link href="/account/integraties">Oplossen</Link>
        </p>
      ))}
      {notice && (
        <p className="ib-notice" role="status">
          {notice}
          <button type="button" onClick={() => setNotice("")} aria-label="Melding sluiten">
            ×
          </button>
        </p>
      )}
      {error && (
        <p className="ib-error ib-page-error" role="alert">
          {error}
        </p>
      )}

      <div className="ib-layout ui-card">
        <ChannelRail channels={channels} folder={folder} replies={replyTotal} unread={unread} unreadByChannel={channelUnread} onFolder={chooseFolder} />
        <ConversationList
          conversations={list}
          folder={folder}
          title={channel ? CHANNEL_NAME[channel] : (folder && FOLDER_TITLE[folder]) || "Alle berichten"}
          unread={folder === "all" ? unread : channel ? channelUnread[channel] || 0 : 0}
          selectedId={selected}
          sort={sort}
          query={query}
          loading={loading}
          hasMore={!demo && !!cursor}
          onSort={setSort}
          onQuery={setQuery}
          onSelect={select}
          onMore={() => void loadList(true)}
          empty={listEmpty}
        />
        {shown ? (
          <Thread
            key={shown.conversation.id}
            detail={shown}
            demo={demo}
            userId={userId}
            draft={drafts[shown.conversation.id] || ""}
            onDraft={(v) => setDrafts((d) => ({ ...d, [shown.conversation.id]: v }))}
            onSend={send}
            onNote={(b) => void note(b)}
            onRetry={(clientId) => outbox[clientId] && void deliver(clientId, outbox[clientId])}
            canRetry={(clientId) => !!outbox[clientId]}
            onOlder={() => void older()}
            onBack={() => setView("list")}
            onDetails={() => toggleDetails()}
            detailsOpen={detailsOpen}
            onUpdate={(p) => void update(p)}
            onSuggest={() => ai("reply")}
            onRewrite={rewrite}
            templates={templates}
            onLoadTemplates={loadTemplates}
            account={channels?.find((ch) => ch.channel === shown.conversation.channel)?.account || ""}
          />
        ) : (
          <section className="ib-thread ib-thread-empty" aria-live="polite">
            {selected ? (
              <p>Gesprek laden…</p>
            ) : list.length > 0 ? (
              <>
                <span className="ib-empty-icon" aria-hidden="true">
                  <MessagesSquare size={20} />
                </span>
                <h2>Geen gesprek geopend</h2>
                <p>Kies links een gesprek om het te lezen en te beantwoorden.</p>
              </>
            ) : null}
          </section>
        )}
        <ContextPanel detail={shown} demo={demo} onClose={() => toggleDetails(false)} onUpdate={(p) => void update(p)} onSummary={() => ai("summary")} />
      </div>
    </div>
  );
  return (
    <PageLayout title="Inbox" subtitle="Klantberichten uit je gekoppelde kanalen op één plek." actions={newMail || undefined} fill>
      {content}
      {/* Outside .ib: that is a size container, which would hold a fixed
          dialog inside its own box instead of covering the screen. */}
      {composing && (
        <NewEmailDialog
          from={gmailChannel?.account || ""}
          onClose={() => setComposing(false)}
          onSent={(conversationId) => {
            setComposing(false);
            setNotice("Verzonden via Gmail.");
            void loadList(false, true).then(() => conversationId && select(conversationId));
          }}
        />
      )}
    </PageLayout>
  );
}
