"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useCallback, useEffect, useRef, useState } from "react";
import { TopActions } from "@/components/mobile/top-actions";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUp, History, MessageSquare, Plus, X } from "lucide-react";
import { MOBILE, usePanel } from "@/components/mobile/use-panel";
import { useWorkspace } from "@/components/workspace-provider";
import { Markdown } from "./markdown";
import { cameFromApp } from "@/components/mobile/came-from-app";
import { useAgent } from "./agent-provider";

// Fullscreen "Vraag Mafix"-scherm (eigen Mafix-stijl). Gebruikt de
// bestaande Mafix Agent-backend (POST /api/agent): het gesprek wordt op de
// server bewaard en de geschiedenis gaat mee via conversationId.

type Recent = { id: string; title: string; last_message_at: string };
type Msg = { id: string; role: "user" | "assistant"; content: string; failed?: boolean };

const SUGGESTIONS = ["Schrijf een Instagram-post voor deze week", "Hoe staan mijn reviews ervoor?", "Geef me 3 ideeën voor een nieuwsbrief", "Wat moet ik vandaag als eerste doen?"];

/** De mascotte: paarse blob met ogen die de muis volgen. */
export function MafixBlob({ size = 110, thinking = false, follow = true }: { size?: number; thinking?: boolean; follow?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!follow) return;
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const move = (e: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 200) * 14;
        el.style.setProperty("--eye-x", ((dx / d) * k).toFixed(1) + "px");
        el.style.setProperty("--eye-y", ((dy / d) * k).toFixed(1) + "px");
      });
    };
    window.addEventListener("mousemove", move);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("mousemove", move);
    };
  }, [follow]);
  return (
    <div ref={ref} className={"mx-blob" + (thinking ? " is-thinking" : "")} style={{ ["--blob" as string]: size + "px" }} aria-hidden="true">
      <span className="mx-blob-eyes">
        <i />
        <i />
      </span>
    </div>
  );
}

/** Klein icoontje voor de knop in de zijbalk. */
export function MafixBlobIcon() {
  return (
    <span className="mx-blob-icon" aria-hidden="true">
      <i />
      <i />
    </span>
  );
}

/** mode "page": de eigen pagina /agent (standaard). mode "overlay": fullscreen pop-up. */
export function AgentFullscreen({ mode = "page" }: { mode?: "page" | "overlay" }) {
  const agent = useAgent();
  const { closePanel, setActivity, takeHandoff } = agent;
  const page = mode === "page";
  const panelOpen = page || agent.panelOpen;
  const { data } = useWorkspace();
  const firstName = (data.account.firstName || "").trim().split(/\s+/)[0];
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const [recents, setRecents] = useState<Recent[] | null>(() => lastAnswer<{ conversations?: Recent[] }>("/api/agent/conversations")?.conversations?.slice(0, 30) ?? null);
  // Telefoon: de recente chats zijn een paneel, geopend vanuit de bovenbalk.
  const [listOpen, setListOpen] = useState(false);
  const closeList = useCallback(() => setListOpen(false), []);
  usePanel(listOpen, closeList);
  const chats = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!listOpen) return;
    const from = document.activeElement as HTMLElement | null;
    chats.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && closeList();
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      from?.focus({ preventScroll: true });
    };
  }, [listOpen, closeList]);
  // Op een telefoon klapt het toetsenbord open bij focus: dan pas na een tik.
  const focusInput = () => {
    if (!window.matchMedia(MOBILE).matches) input.current?.focus();
  };

  const loadRecents = useCallback(async () => {
    try {
      const r = await apiFetch("/api/agent/conversations");
      const b = await r.json().catch(() => ({}));
      setRecents(r.ok && Array.isArray(b.conversations) ? b.conversations.slice(0, 30) : []);
    } catch {
      setRecents([]);
    }
  }, []);
  useEffect(() => {
    if (page) void loadRecents();
  }, [page, loadRecents, conversationId]);

  const openConversation = useCallback(async (id: string) => {
    if (sending) return;
    setListOpen(false);
    setConversationId(id);
    type Stored = { messages?: { id: string; role: "user" | "assistant"; content: string; status?: string }[] };
    const show = (b?: Stored) => setMessages((b?.messages || []).map((m) => ({ id: m.id, role: m.role, content: m.content, failed: m.status === "failed" })));
    show(lastAnswer<Stored>("/api/agent/conversations/" + id));
    try {
      const r = await apiFetch("/api/agent/conversations/" + id);
      const b = await r.json().catch(() => ({}));
      show(Array.isArray(b.messages) ? b : undefined);
    } catch {
      setMessages([{ id: "err", role: "assistant", content: "Dit gesprek kon niet worden geladen.", failed: true }]);
    }
    focusInput();
  }, [sending]);

  const newChat = () => {
    if (sending) return;
    setListOpen(false);
    setConversationId(null);
    setMessages([]);
    setText("");
    focusInput();
  };

  useEffect(() => {
    if (page) {
      const t = window.setTimeout(focusInput, 50);
      return () => window.clearTimeout(t);
    }
    if (!panelOpen) return;
    opener.current = document.activeElement;
    const t = window.setTimeout(() => input.current?.focus(), 50);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", key);
      document.body.style.overflow = "";
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [panelOpen, closePanel, page]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const grow = () => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  };

  const send = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (!q || sending) return;
      setText("");
      requestAnimationFrame(grow);
      setMessages((m) => [...m, { id: "u" + Date.now(), role: "user", content: q }]);
      setSending(true);
      setActivity("thinking");
      try {
        const res = await fetch("/api/agent", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
          body: JSON.stringify({ text: q, conversationId: conversationId || undefined }),
        });
        const body = await res.json().catch(() => ({}));
        if (body.conversation?.id) setConversationId(body.conversation.id);
        const reply =
          body.configured === false
            ? "Vraag Mafix is nog niet met een AI-model verbonden."
            : body.reply?.content || body.error || "Je vraag kon niet worden verstuurd. Probeer het opnieuw.";
        setMessages((m) => [...m, { id: "a" + Date.now(), role: "assistant", content: reply, failed: !res.ok || !body.reply }]);
      } catch {
        setMessages((m) => [...m, { id: "a" + Date.now(), role: "assistant", content: "Geen verbinding. Probeer het opnieuw.", failed: true }]);
      } finally {
        setSending(false);
        setActivity("idle");
      }
    },
    [sending, conversationId, setActivity],
  );

  useEffect(() => {
    if (!panelOpen) return;
    const prompt = takeHandoff();
    if (prompt) void send(prompt);
  }, [panelOpen, send, takeHandoff]);

  if (!panelOpen) return null;
  const started = messages.length > 0;

  const panel = (
      <div className={"mx-agent" + (page ? " is-page" : "") + (started ? " is-chatting" : "")} role={page ? "region" : "dialog"} aria-modal={page ? undefined : true} aria-label="Vraag Mafix">
        {!page && (
          <div className="mx-agent-top">
            <button type="button" className="mx-agent-close" aria-label="Sluiten" onClick={closePanel}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="mx-agent-body" ref={list}>
          <div className="mx-agent-hero">
            <MafixBlob size={started ? 56 : 110} thinking={sending} />
            {!started && (
              <>
                <h2>
                  Hallo{firstName ? " " + firstName : ""}
                  <span className="mb-hide"> 👋</span>
                </h2>
                <p>Waar kan ik je vandaag mee helpen?</p>
                <div className="mx-agent-chips">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => void send(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          {started && (
            <ol className="mx-agent-msgs" aria-live="polite">
              {messages.map((m) => (
                <li key={m.id} className={"is-" + m.role + (m.failed ? " is-failed" : "")}>
                  {m.role === "assistant" ? <Markdown text={m.content} /> : m.content}
                </li>
              ))}
              {sending && (
                <li className="is-assistant is-typing" aria-label="Mafix denkt na">
                  <span />
                  <span />
                  <span />
                </li>
              )}
            </ol>
          )}
        </div>

        <form
          className="mx-agent-input"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <textarea
            ref={input}
            rows={1}
            value={text}
            maxLength={1500}
            aria-label="Vraag Mafix iets"
            placeholder="Vraag Mafix iets…"
            enterKeyHint="send"
            onChange={(e) => {
              setText(e.target.value);
              grow();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(text);
              }
            }}
          />
          <button type="submit" className="mx-agent-send" aria-label="Versturen" disabled={!text.trim() || sending}>
            <ArrowUp size={18} aria-hidden="true" />
          </button>
        </form>
      </div>
  );
  if (page)
    return (
      <div className="mx-agent-page">
        <AgentTopActions onList={() => setListOpen(true)} listOpen={listOpen} />
        {listOpen && <div className="mb-scrim" onClick={closeList} aria-hidden="true" />}
        <aside ref={chats} className={"mx-recents" + (listOpen ? " is-open" : "")} aria-label="Recente chats">
          <button type="button" className="mx-recents-new" onClick={newChat}>
            <Plus size={16} aria-hidden="true" /> Nieuwe chat
          </button>
          <h2>Recente chats</h2>
          {recents === null ? (
            <p className="mx-recents-empty">Laden…</p>
          ) : recents.length === 0 ? (
            <p className="mx-recents-empty">Nog geen gesprekken.</p>
          ) : (
            <ul>
              {recents.map((c) => (
                <li key={c.id}>
                  <button type="button" className={c.id === conversationId ? "is-active" : ""} aria-current={c.id === conversationId ? "true" : undefined} onClick={() => void openConversation(c.id)}>
                    <MessageSquare size={15} aria-hidden="true" />
                    <span>{c.title || "Naamloos gesprek"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
        {panel}
      </div>
    );
  return (
    <div className="mx-agent-overlay" onMouseDown={(e) => e.target === e.currentTarget && closePanel()}>
      {panel}
    </div>
  );
}

/** Telefoon: knoppen in de bovenbalk om gesprekken te openen en te sluiten. */
function AgentTopActions({ onList, listOpen }: { onList: () => void; listOpen: boolean }) {
  const router = useRouter();
  return (
    <TopActions>
      <button type="button" className="mb-top-button" aria-label="Recente chats" aria-expanded={listOpen} onClick={onList}>
        <History size={22} aria-hidden="true" />
      </button>
      <button type="button" className="mb-top-button" aria-label="Vraag Mafix sluiten" onClick={() => (cameFromApp() ? router.back() : router.push("/dashboard"))}>
        <X size={22} aria-hidden="true" />
      </button>
    </TopActions>
  );
}
