"use client";
import { apiFetch, keepAnswer, lastAnswer } from "@/lib/api-cache";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PenLine } from "lucide-react";
import { TopActions } from "@/components/mobile/top-actions";
import { usePanel } from "@/components/mobile/use-panel";
import { NewEmailDialog } from "@/components/inbox/new-email";

import { BrandIcon } from "@/components/brand-icon";
import { isBrowserDemo } from "@/lib/demo";
import { INBOX_UNREAD_EVENT } from "@/lib/use-inbox-unread";
import { needsReply, type Channel, type ConversationView, type MessageView } from "@/lib/inbox/shared";
import { ConversationList } from "@/components/inbox/conversation-list";
import { CHANNEL_NAME, PROBLEM, type ChannelState, type SortOrder } from "@/components/inbox/channels";
import { Thread, type ConversationPatch, type Detail, type RewriteStyle, type SendPayload, type Template } from "@/components/inbox/thread";
import { ContextPanel } from "@/components/inbox/context-panel";
import { useInboxFrame } from "@/components/inbox/use-inbox-frame";
import { DEMO_MEMBERS, demoDetail, demoText, demoThreads } from "@/lib/inbox/demo";
import { availableFolder, CHANNEL_ORDER, folderToRemember, INBOX_VIEW_KEY, isChannelFolder, listUrl, startFolder, type InboxTab } from "@/lib/inbox/channel-default";
import { PageLayout } from "@/components/page-layout";
import { Toast } from "@/components/toast";
import "@/app/inbox.css";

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

const EMPTY_TEXT: Record<InboxTab, [string, string]> = {
  all: ["Nog geen berichten", "Nieuwe berichten van klanten verschijnen hier vanzelf."],
  reply: ["Alles beantwoord", "Er wacht geen klant op je antwoord."],
  unread: ["Alles gelezen", "Er zijn geen ongelezen berichten."],
  resolved: ["Niets afgehandeld", "Gesprekken die je afhandelt, vind je hier terug."],
};
/** Whether the customer details stand open beside the conversation. */
const DETAILS_KEY = "mafix.inbox.details";
const stored = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // storage unavailable
  }
};
const store = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
};

type ListAnswer = {
  conversations: ConversationView[];
  nextCursor: string | null;
  channels: ChannelState[];
  unread: number;
  unreadByChannel: Record<Channel, number>;
  needsReply: number;
  total?: number;
  userId: string;
};

/** Does this conversation belong in the tab? (The server uses the same rules.) */
const inTab = (tab: InboxTab, c: ConversationView) => (tab === "reply" ? needsReply(c) : tab === "unread" ? c.unread > 0 : tab === "resolved" ? c.status === "resolved" : true);

type Outgoing = { conversationId: string; payload: SendPayload; message: MessageView };

/**
 * Customer conversations: the list, the open conversation and who the customer
 * is. Opens on every channel or on the one chosen last time
 * (lib/inbox/channel-default.ts). How many columns fit is decided in inbox.css,
 * from the width of the Inbox itself.
 */
export function InboxView() {
  const [demo] = useState(isBrowserDemo);
  const router = useRouter();
  const [tab, setTab] = useState<InboxTab>("all");
  // Only this channel; opens on the one chosen last time.
  const [channel, setChannel] = useState<Channel | null>(() => {
    const saved = startFolder(stored(INBOX_VIEW_KEY));
    return isChannelFolder(saved) ? saved : null;
  });
  // What this tab already knows is on screen at once; loadList asks again.
  const [known] = useState(() => lastAnswer<ListAnswer>(listUrl("all", "newest", "", null, channel)));
  const [sort, setSort] = useState<SortOrder>("newest");
  const [replies, setReplies] = useState(known?.needsReply || 0);
  const [total, setTotal] = useState(known?.total);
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
  const [detailFailed, setDetailFailed] = useState(false);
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
  // With room for a column of their own the customer details stand open, until
  // you close them (remembered). Otherwise they open over the conversation.
  const [roomy, setRoomy] = useState(false);
  const [column, setColumn] = useState(() => stored(DETAILS_KEY) !== "closed");
  const [overlay, setOverlay] = useState(false);
  const detailsOpen = roomy ? column : overlay;
  // The conversation that was just handled, for "Ongedaan maken".
  const [handled, setHandled] = useState<{ id: string; name: string; status: ConversationView["status"] } | null>(null);
  const [unreadTotal, setUnreadTotal] = useState(known?.unread || 0);
  const [composing, setComposing] = useState(false);
  const [notice, setNotice] = useState("");
  useInboxFrame(root);
  // inbox.css decides whether the details fit beside the conversation.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const check = () => setRoomy(getComputedStyle(el.querySelector(".ib-layout")!).getPropertyValue("--ib-details").trim() === "column");
    check();
    const size = new ResizeObserver(check);
    size.observe(el);
    return () => size.disconnect();
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const loadList = useCallback(
    async (more = false, silent = false) => {
      if (demo) return;
      const key = [tab, channel, debounced, sort].join("|");
      if (!silent) {
        setLoading(more || !lastAnswer(listUrl(tab, sort, debounced, null, channel)));
        listKey.current = key;
      }
      let moved = false;
      try {
        const d = await api<ListAnswer>(listUrl(tab, sort, debounced, more ? cursor : null, channel));
        if (listKey.current !== key) return;
        // Gmail is not read into the Inbox (only gmail.send is requested); its
        // status is kept apart for "Nieuwe e-mail" (sending via Gmail).
        setGmailChannel(d.channels.find((c) => c.channel === "gmail"));
        setChannels(d.channels.filter((c) => c.channel !== "gmail"));
        // The remembered channel is no longer connected: open everything.
        if (!picked.current && channel && availableFolder(channel, d.channels) !== channel) {
          moved = true;
          return setChannel(null);
        }
        setUserId(d.userId);
        setUnreadTotal(d.unread);
        setUnreadByChannel(d.unreadByChannel || {});
        setReplies(d.needsReply || 0);
        setTotal(d.total);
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
    [demo, tab, channel, debounced, cursor, sort],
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
      setDetailFailed(false);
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
      if (!silent && selectedRef.current === id) {
        setDetailFailed(true);
        setError(e instanceof Error ? e.message : "Het gesprek kon niet worden geladen.");
      }
    }
  }, []);

  useEffect(() => {
    if (demo) {
      setDemoData((d) => (d.length ? d : demoThreads()));
      setChannels((["instagram", "messenger"] as Channel[]).map((c) => ({ channel: c, state: "connected", account: "Voorbeeld" })));
      setUserId(DEMO_MEMBERS[0].userId);
      setLoading(false);
      return;
    }
    void loadList(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, tab, channel, debounced, sort]);

  // Live updates: refresh every 15 s while visible (messages arrive via
  // webhooks; e-mail is not read).
  useEffect(() => {
    if (demo) return;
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
  }, [demo, loadList, loadDetail, selected]);

  /** Another tab, channel or both. */
  function show(nextTab: InboxTab, nextChannel: Channel | null) {
    picked.current = true;
    store(INBOX_VIEW_KEY, folderToRemember(nextChannel ?? "all"));
    close();
    if (nextTab === tab && nextChannel === channel) return;
    setTab(nextTab);
    setChannel(nextChannel);
    // Never the previous view's conversations in the new one: what this tab
    // knows of it, or nothing yet.
    if (!demo) {
      const next = lastAnswer<ListAnswer>(listUrl(nextTab, sort, debounced, null, nextChannel));
      setConversations(next?.conversations || []);
      setCursor(next?.nextCursor || null);
      setLoading(!next);
      if (nextChannel !== channel) {
        setReplies(next?.needsReply || 0);
        setTotal(next?.total);
      }
    }
  }

  function close() {
    selectedRef.current = null;
    setSelected(null);
    setDetail(null);
    setDetailFailed(false);
    setView("list");
  }

  const find = <T extends HTMLElement>(css: string) => root.current?.querySelector<T>(css) ?? null;
  function select(id: string) {
    if (view === "list") listScroll.current = find(".ib-items")?.scrollTop ?? 0;
    setOverlay(false);
    setDetailFailed(false);
    selectedRef.current = id;
    setSelected(id);
    setView("thread");
    setTemplates(null);
    if (detail?.conversation.id !== id) setDetail((!demo && lastAnswer<Detail>("/api/inbox/" + id)) || null);
    void loadDetail(id);
  }

  function toggleDetails(open = !detailsOpen) {
    if (roomy) {
      setColumn(open);
      store(DETAILS_KEY, open ? "open" : "closed");
    } else setOverlay(open);
    // Over the conversation the panel takes the keyboard focus, and gives it
    // back when it closes.
    window.requestAnimationFrame(() => {
      if (!open) find(".ib-details-btn")?.focus();
      else if (!roomy) find(".ib-context-close")?.focus();
    });
  }

  // From another page straight to one conversation: /inbox?gesprek=<id>.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const id = new URLSearchParams(window.location.search).get("gesprek");
    if (!id) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (demo ? demoThreads().some((t) => t.conversation.id === id) : /^[0-9a-f-]{36}$/.test(id)) select(id);
  });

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
  usePanel(full && overlay, () => setOverlay(false), false);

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
      if (overlay && detail && !roomy) toggleDetails(false);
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
    if (!detail) return false;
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
      return true;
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
      return true;
    } catch (e) {
      setDetail(before);
      setError(e instanceof Error ? e.message : "De wijziging kon niet worden opgeslagen.");
      return false;
    }
  }

  /** "Afhandelen", with a moment to take it back. */
  async function handle() {
    if (!detail) return;
    const { id, status, contact } = detail.conversation;
    if (await update({ status: "resolved" })) setHandled({ id, status, name: contact.name });
  }
  async function undoHandled() {
    if (!handled) return;
    const { id, status } = handled;
    setHandled(null);
    if (demo) demoApply(id, (t) => ({ ...t, conversation: { ...t.conversation, status } }));
    else
      try {
        await api("/api/inbox/" + id, { method: "PATCH", body: JSON.stringify({ status }) });
        void loadList(false, true);
      } catch (e) {
        return setError(e instanceof Error ? e.message : "De wijziging kon niet worden teruggedraaid.");
      }
    select(id);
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

  const clearHandled = useCallback(() => setHandled(null), []);
  const clearNotice = useCallback(() => setNotice(""), []);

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
      .filter((c) => (!channel || c.channel === channel) && inTab(tab, c))
      .sort(sort === "oldest" ? byOldest : byNewest);
  }, [demoData, tab, channel, debounced, sort]);
  const list = demo ? demoList : conversations.filter((c) => (tab === "reply" || tab === "resolved" ? inTab(tab, c) : true));
  const demoShown = demoData.map((t) => t.conversation).filter((c) => !channel || c.channel === channel);
  const counts = demo
    ? { all: demoShown.length, reply: demoShown.filter(needsReply).length, unread: demoShown.filter((c) => c.unread > 0).length }
    : { all: total, reply: replies, unread: channel ? unreadByChannel[channel] : unreadTotal };

  const linked = (channels || []).filter((c) => c.state !== "not_connected");
  const nothingLinked = !demo && channels !== null && linked.length === 0;
  const gmailConnected = gmailChannel?.state === "connected";
  const current = channel ? channels?.find((c) => c.channel === channel) : undefined;
  // One message for an empty list: what is missing and what to do about it.
  const empty: { title: string; text?: string; action?: [string, () => void]; brands?: Channel[]; primary?: boolean } = (() => {
    const integrations = () => router.push("/account/integraties");
    if (listFailed) return { title: "Gesprekken niet geladen", text: error || "Controleer je internetverbinding en probeer het opnieuw.", action: ["Opnieuw proberen", () => void loadList(false)] };
    if (debounced) return { title: "Niets gevonden", text: `Geen gesprek met “${debounced}”.`, action: ["Zoekopdracht wissen", () => setQuery("")] };
    if (nothingLinked) return { title: "Koppel je eerste kanaal", text: "Verbind Instagram of je Facebook-pagina. Daarna lees en beantwoord je hier alle berichten van klanten.", action: ["Kanaal koppelen", integrations], brands: CHANNEL_ORDER, primary: true };
    if (channel && channels && (!current || current.state === "not_connected")) return { title: CHANNEL_NAME[channel] + " is niet gekoppeld", text: CONNECT_TEXT[channel], action: ["Koppelen", integrations], primary: true };
    if (channel && current && PROBLEM[current.state]) return { title: `${CHANNEL_NAME[channel]} ${PROBLEM[current.state]}`, action: [current.state === "selection" ? "Keuze maken" : "Opnieuw verbinden", integrations], primary: true };
    const [title, text] = EMPTY_TEXT[tab];
    return { title, text };
  })();
  // Nothing at all to choose from: the message gets the whole Inbox.
  const nothingToShow = !loading && !list.length && !debounced && !selected && tab === "all" && !channel;
  const listEmpty = (
    <div className="ib-empty" role="status">
      {empty.brands && (
        <span className="ib-empty-brands" aria-hidden="true">
          {empty.brands.map((c) => (
            <BrandIcon key={c} brand={c} size={22} />
          ))}
        </span>
      )}
      <h2>{empty.title}</h2>
      {empty.text && <p>{empty.text}</p>}
      {empty.action && (
        <button type="button" className={"button " + (empty.primary ? "primary" : "secondary")} onClick={empty.action[1]}>
          {empty.action[0]}
        </button>
      )}
    </div>
  );
  const canMail = !demo && gmailConnected;
  const content = (
    <div className="ib" ref={root} data-view={selected ? view : "list"} data-full={full || undefined} data-details={detailsOpen ? "open" : "closed"} data-empty={nothingToShow ? "yes" : "no"}>
      {error && !(listFailed && !list.length) && !(detailFailed && !shown) && (
        <p className="ib-error ib-page-error" role="alert">
          <span>{error}</span>
          <button type="button" className="ib-link" onClick={() => setError("")}>
            Sluiten
          </button>
        </p>
      )}
      <div className="ib-layout">
        <ConversationList
          conversations={list}
          tab={tab}
          channel={channel}
          counts={counts}
          channels={channels}
          selectedId={selected}
          sort={sort}
          query={query}
          loading={loading}
          bare={nothingToShow}
          hasMore={!demo && !!cursor}
          onTab={(t) => show(t, channel)}
          onChannel={(c) => show(tab, c)}
          onSort={setSort}
          onClear={() => {
            setSort("newest");
            show(tab === "resolved" ? "all" : tab, null);
          }}
          onQuery={setQuery}
          onSelect={select}
          onMore={() => void loadList(true)}
          onNewMail={canMail ? () => setComposing(true) : undefined}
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
            noteDraft={drafts[shown.conversation.id + ":note"] || ""}
            onNoteDraft={(v) => setDrafts((d) => ({ ...d, [shown.conversation.id + ":note"]: v }))}
            onSend={send}
            onNote={(b) => void note(b)}
            onRetry={(clientId) => outbox[clientId] && void deliver(clientId, outbox[clientId])}
            canRetry={(clientId) => !!outbox[clientId]}
            onOlder={() => void older()}
            onBack={() => setView("list")}
            onDetails={() => toggleDetails()}
            detailsOpen={detailsOpen}
            onUpdate={(p) => void update(p)}
            onHandled={() => void handle()}
            onSuggest={() => ai("reply")}
            onRewrite={rewrite}
            templates={templates}
            onLoadTemplates={loadTemplates}
          />
        ) : (
          <section className="ib-thread ib-thread-none" aria-live="polite">
            {selected && detailFailed ? (
              <div className="ib-empty">
                <h2>Gesprek niet geladen</h2>
                <p>{error || "Controleer je internetverbinding en probeer het opnieuw."}</p>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    setError("");
                    setDetailFailed(false);
                    void loadDetail(selected);
                  }}
                >
                  Opnieuw proberen
                </button>
                <button type="button" className="ib-link ib-back" onClick={() => setView("list")}>
                  Terug naar gesprekken
                </button>
              </div>
            ) : selected ? (
              <div className="ib-loading is-thread" role="status">
                <span className="sr-only">Gesprek laden…</span>
                {[1, 2, 3, 4].map((i) => (
                  <span key={i} className="ui-skeleton" aria-hidden="true" />
                ))}
              </div>
            ) : list.length > 0 ? (
              <div className="ib-empty">
                <h2>Geen gesprek gekozen</h2>
                <p>Kies links een gesprek om het te lezen en te beantwoorden.</p>
              </div>
            ) : null}
          </section>
        )}
        <ContextPanel
          detail={shown}
          account={channels?.find((ch) => ch.channel === shown?.conversation.channel)?.account}
          demo={demo}
          onClose={() => toggleDetails(false)}
          onUpdate={(p) => void update(p)}
          onSummary={() => ai("summary")}
        />
      </div>
    </div>
  );
  return (
    <PageLayout title="Inbox" fill edge>
      {content}
      {canMail && (
        <TopActions>
          <button type="button" className="mb-top-button" aria-label="Nieuwe e-mail" onClick={() => setComposing(true)}>
            <PenLine aria-hidden="true" />
          </button>
        </TopActions>
      )}
      {/* Outside .ib: that is a size container, which would hold a fixed
          dialog or message inside its own box instead of the screen. */}
      {handled ? (
        <Toast key={handled.id} message={`Gesprek met ${handled.name} afgehandeld.`} seconds={8} action={{ label: "Ongedaan maken", onSelect: () => void undoHandled() }} onClose={clearHandled} />
      ) : (
        notice && <Toast message={notice} onClose={clearNotice} />
      )}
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
