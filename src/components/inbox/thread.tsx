"use client";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, Check, Download, FileText, Lock, MailOpen, MoreHorizontal, PanelRight, Paperclip, RotateCcw, X } from "lucide-react";
import { Mavi } from "@/components/mavi";
import { Menu } from "@/components/menu";
import { IconButton } from "@/components/ui";
import {
  ALLOWED_UPLOADS,
  MAX_UPLOAD_BYTES,
  REPLY_SOON_HOURS,
  capabilities,
  type Capabilities,
  type ConversationStatus,
  type ConversationView,
  type MessageView,
  type Upload,
} from "@/lib/inbox/shared";
import { ChannelIcon } from "./channel-icon";
import { clock, dayKey, dayLabel, fullTime, windowLabel } from "./format";

export type Detail = {
  conversation: ConversationView;
  messages: MessageView[];
  hasMore: boolean;
  window: { applies: boolean; open: boolean; closesAt: string | null };
  capabilities: Capabilities;
  contact: null | { id: string; name: string; email: string; phone: string; company: string; status: string };
  members: { userId: string; name: string }[];
};
export type Template = { name: string; language: string; body: string; variables: number };
export type SendPayload = {
  body: string;
  attachments?: Upload[];
  template?: { name: string; language: string; variables: string[] };
};
export type ConversationPatch = { status?: ConversationStatus; assignedUserId?: string | null; unread?: boolean; labels?: string[] };
export type RewriteStyle = "professional" | "friendly" | "formal" | "shorter" | "longer";
const REWRITE: [RewriteStyle, string][] = [
  ["shorter", "Korter"],
  ["longer", "Langer"],
  ["friendly", "Vriendelijker"],
  ["professional", "Professioneler"],
  ["formal", "Formeler (u)"],
];

const STATUS_TEXT = { open: "Open", pending: "In afwachting", resolved: "Afgehandeld" } as const;
const SENT_TEXT = { pending: "wordt verstuurd", sent: "verzonden", delivered: "afgeleverd", read: "gelezen", failed: "niet verzonden", received: "" } as const;

/** Messages from the same side within 5 minutes read as one group. */
const joins = (a?: MessageView, b?: MessageView) =>
  !!a && !!b && a.direction === b.direction && a.direction !== "note" && a.author === b.author && dayKey(a.createdAt) === dayKey(b.createdAt) && Math.abs(Date.parse(b.createdAt) - Date.parse(a.createdAt)) < 300000;

function Attachments({ m }: { m: MessageView }) {
  if (!m.attachments.length) return null;
  return (
    <ul className="ib-attachments">
      {m.attachments.map((a, i) => (
        <li key={i}>
          {a.kind === "image" && a.href ? (
            <a href={a.href} target="_blank" rel="noreferrer noopener" className="ib-image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.href} alt={a.name || "Afbeelding"} loading="lazy" referrerPolicy="no-referrer" />
            </a>
          ) : (
            <a href={a.href} target="_blank" rel="noreferrer noopener" className="ib-file" aria-disabled={!a.href}>
              {a.href ? <Download size={14} aria-hidden="true" /> : <FileText size={14} aria-hidden="true" />}
              {a.name || "Bijlage"}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

const readFile = (file: File) =>
  new Promise<Upload>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, mimeType: file.type, data: String(r.result).split(",")[1] || "" });
    r.onerror = () => reject(new Error("read"));
    r.readAsDataURL(file);
  });

export function Thread({
  detail,
  demo = false,
  userId,
  draft,
  onDraft,
  noteDraft,
  onNoteDraft,
  onSend,
  onNote,
  onRetry,
  canRetry,
  onOlder,
  onBack,
  onDetails,
  detailsOpen = false,
  onUpdate,
  onHandled,
  onSuggest,
  onRewrite,
  templates,
  onLoadTemplates,
}: {
  detail: Detail;
  /** Test mode: a fixed example answer instead of AI, and no rewriting. */
  demo?: boolean;
  userId: string;
  draft: string;
  onDraft: (v: string) => void;
  /** Kept apart from the answer: a note never ends up in a message. */
  noteDraft: string;
  onNoteDraft: (v: string) => void;
  onSend: (p: SendPayload) => void;
  onNote: (body: string) => void;
  onRetry: (clientId: string) => void;
  canRetry: (clientId: string) => boolean;
  onOlder: () => void;
  onBack: () => void;
  onDetails: () => void;
  detailsOpen?: boolean;
  onUpdate: (patch: ConversationPatch) => void;
  /** "Afhandelen": closes the conversation and offers to undo it. */
  onHandled: () => void;
  onSuggest: () => Promise<string | null>;
  /** Rewrites the current draft (tone/length); the result is a draft again. */
  onRewrite: (draft: string, style: RewriteStyle) => Promise<string | null>;
  templates: Template[] | null;
  onLoadTemplates: () => void;
}) {
  const { conversation: c, capabilities: caps, window: win } = detail;
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [files, setFiles] = useState<Upload[]>([]);
  const [notice, setNotice] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [suggested, setSuggested] = useState(false);
  // The text before the last Mavi change, for "Ongedaan maken".
  const [undo, setUndo] = useState<string | null>(null);
  const [template, setTemplate] = useState<Template | null>(null);
  const [vars, setVars] = useState<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastId = detail.messages[detail.messages.length - 1]?.id;

  useEffect(() => {
    setMode("reply");
    setFiles([]);
    setNotice("");
    setSuggested(false);
    setUndo(null);
    setTemplate(null);
  }, [c.id]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [c.id, lastId]);
  // The last message stays in sight when the answer field below it grows.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let height = el.clientHeight;
    const size = new ResizeObserver(() => {
      if (el.scrollHeight - el.scrollTop - height < 24) el.scrollTop = el.scrollHeight;
      height = el.clientHeight;
    });
    size.observe(el);
    return () => size.disconnect();
  }, []);

  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [draft, noteDraft, mode]);

  const closed = win.applies && !win.open;
  const noteMode = mode === "note";
  const blocked = !noteMode && closed && !caps.templates;
  const useTemplate = !noteMode && closed && caps.templates;

  useEffect(() => {
    if (useTemplate && templates === null) onLoadTemplates();
  }, [useTemplate, templates, onLoadTemplates]);

  function submit() {
    if (noteMode) {
      if (!noteDraft.trim()) return;
      onNote(noteDraft);
      onNoteDraft("");
      return;
    }
    if (useTemplate) {
      if (!template || vars.length !== template.variables || vars.some((v) => !v.trim())) return;
      onSend({ body: "", template: { name: template.name, language: template.language, variables: vars } });
      setTemplate(null);
      return;
    }
    if (blocked || (!draft.trim() && !files.length)) return;
    onSend({ body: draft, attachments: files.length ? files : undefined });
    onDraft("");
    setFiles([]);
    setSuggested(false);
    setUndo(null);
  }

  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  async function addFiles(list: FileList | null) {
    setNotice("");
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      if (!ALLOWED_UPLOADS[f.type]) {
        setNotice("Dit bestandstype kan niet worden verstuurd.");
        continue;
      }
      if (f.size > MAX_UPLOAD_BYTES) {
        setNotice("Een bijlage mag maximaal 10 MB zijn.");
        continue;
      }
      if (next.length >= 5) {
        setNotice("Je kunt maximaal 5 bijlagen versturen.");
        break;
      }
      next.push(await readFile(f));
    }
    setFiles(next);
  }

  async function suggest() {
    setSuggesting(true);
    setNotice("");
    try {
      const text = await onSuggest();
      if (text) {
        setUndo(draft);
        onDraft(text);
        setMode("reply");
        setSuggested(true);
        window.setTimeout(() => input.current?.focus(), 0);
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Mafix kon geen voorstel maken.");
    } finally {
      setSuggesting(false);
    }
  }

  async function rewrite(style: RewriteStyle) {
    if (!draft.trim()) return;
    setSuggesting(true);
    setNotice("");
    try {
      const text = await onRewrite(draft, style);
      if (text) {
        setUndo(draft);
        onDraft(text);
        setSuggested(true);
        window.setTimeout(() => input.current?.focus(), 0);
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Mafix kon de tekst niet aanpassen.");
    } finally {
      setSuggesting(false);
    }
  }

  const assignee = detail.members.find((m) => m.userId === c.assignedUserId);
  const resolved = c.status === "resolved";
  // The time left to answer is only worth saying when it is short.
  const left = !noteMode && win.applies && win.open && win.closesAt && Date.parse(win.closesAt) - Date.now() < REPLY_SOON_HOURS * 3600000 ? windowLabel(win.closesAt) : "";
  const canWrite = !suggesting && !blocked;

  return (
    <section className="ib-thread" aria-label={"Gesprek met " + c.contact.name}>
      <header className="ib-thread-head">
        <IconButton label="Terug naar gesprekken" className="ib-back" onClick={onBack}>
          <ArrowLeft size={18} />
        </IconButton>
        <div className="ib-thread-title">
          <h2 title={c.contact.name}>{c.contact.name}</h2>
          <p>
            <ChannelIcon channel={c.channel} size={13} label />
            {c.status !== "open" && <span className={"ib-state is-" + c.status}>{STATUS_TEXT[c.status]}</span>}
            {assignee && <span>{assignee.userId === userId ? "Toegewezen aan jou" : "Toegewezen aan " + assignee.name}</span>}
            {c.subject && <span className="ib-subject">{c.subject}</span>}
          </p>
        </div>
        <div className="ib-thread-actions">
          <button type="button" className="button secondary ib-handle" aria-label={resolved ? "Heropenen" : "Afhandelen"} onClick={() => (resolved ? onUpdate({ status: "open" }) : onHandled())}>
            {resolved ? <RotateCcw size={15} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
            <span>{resolved ? "Heropenen" : "Afhandelen"}</span>
          </button>
          <Menu
            label="Meer"
            trigger={<MoreHorizontal size={18} />}
            items={[
              { type: "heading", label: "Toewijzen aan" },
              { label: "Niemand", checked: !c.assignedUserId, onSelect: () => onUpdate({ assignedUserId: null }) },
              ...detail.members.map((m) => ({
                label: m.userId === userId ? m.name + " (ik)" : m.name,
                checked: c.assignedUserId === m.userId,
                onSelect: () => onUpdate({ assignedUserId: m.userId }),
              })),
              { type: "separator" },
              { type: "heading", label: "Status" },
              { label: "Open", checked: c.status === "open", onSelect: () => onUpdate({ status: "open" }) },
              { label: "In afwachting", checked: c.status === "pending", onSelect: () => onUpdate({ status: "pending" }) },
              { label: "Afgehandeld", checked: resolved, onSelect: () => !resolved && onHandled() },
              { type: "separator" },
              { label: "Markeren als ongelezen", icon: <MailOpen size={15} />, onSelect: () => onUpdate({ unread: true }) },
            ]}
          />
          <IconButton label={detailsOpen ? "Klantgegevens verbergen" : "Klantgegevens tonen"} active={detailsOpen} className="ib-details-btn" onClick={onDetails}>
            <PanelRight size={17} />
          </IconButton>
        </div>
      </header>

      <div className="ib-messages" ref={scroller}>
        {detail.hasMore && (
          <button type="button" className="ib-older" onClick={onOlder}>
            Oudere berichten laden
          </button>
        )}
        {detail.messages.map((m, i) => {
          const prev = detail.messages[i - 1];
          const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
          const grouped = joins(prev, m);
          const last = !joins(m, detail.messages[i + 1]);
          const sent = m.direction === "outbound" ? SENT_TEXT[m.status] : "";
          return (
            <Fragment key={m.id}>
            {newDay && (
              <p className="ib-day" role="separator">
                {dayLabel(m.createdAt)}
              </p>
            )}
            <article className={"ib-msg ib-msg-" + m.direction + (m.status === "failed" ? " is-failed" : "") + (grouped ? " is-grouped" : "")}>
              {m.body && <p className="ib-msg-body">{m.body}</p>}
              <Attachments m={m} />
              {(last || m.status === "failed") && (
                <footer>
                  {[m.direction === "note" && "Interne notitie", m.direction !== "inbound" && m.author].filter(Boolean).join(" · ")}
                  {m.direction !== "inbound" && " · "}
                  <time dateTime={m.createdAt} title={fullTime(m.createdAt)}>{clock(m.createdAt)}</time>
                  {sent && " · " + sent}
                </footer>
              )}
              {m.status === "failed" && (
                <p className="ib-msg-error" role="alert">
                  {m.error || "Versturen is niet gelukt."}
                  {m.clientId && canRetry(m.clientId) && (
                    <button type="button" onClick={() => onRetry(m.clientId!)}>
                      <RotateCcw size={12} aria-hidden="true" /> Opnieuw
                    </button>
                  )}
                </p>
              )}
            </article>
            </Fragment>
          );
        })}
        {!detail.messages.length && <p className="ib-muted ib-no-messages">Nog geen berichten in dit gesprek.</p>}
      </div>

      <div className="ib-composer">
        {!noteMode && closed && !caps.templates && (
          <p className="ib-banner">
            <Lock size={14} aria-hidden="true" />
            <span>
              <strong>Antwoorden kan nu niet.</strong> {capabilities[c.channel].label} staat dat toe tot 24 uur na het laatste bericht van de klant. Schrijft de klant opnieuw, dan kun je hier weer antwoorden.
            </span>
          </p>
        )}
        {suggested && !noteMode && (
          <p className="ib-ai-note" role="status">
            <span>{demo ? "Voorbeeldtekst. Vul in wat tussen haakjes staat." : "Concept van Mafix AI, nog niet verstuurd."}</span>
            {undo !== null && (
              <button
                type="button"
                className="ib-link"
                onClick={() => {
                  onDraft(undo);
                  setUndo(null);
                  setSuggested(false);
                }}
              >
                Ongedaan maken
              </button>
            )}
          </p>
        )}
        {notice && (
          <p className="ib-error" role="alert">
            {notice}
          </p>
        )}
        <div className={"ib-compose-box" + (noteMode ? " is-note" : "")}>
          <div className="ib-modes">
            <div role="tablist" aria-label="Soort bericht">
              <button type="button" role="tab" aria-selected={!noteMode} onClick={() => setMode("reply")}>
                Antwoord
              </button>
              <button type="button" role="tab" aria-selected={noteMode} onClick={() => setMode("note")}>
                Interne notitie
              </button>
            </div>
            {noteMode ? (
              <span className="ib-modes-info">
                <Lock size={12} aria-hidden="true" /> De klant ziet dit niet
              </span>
            ) : (
              left && (
                <span className="ib-modes-info is-soon" title="Zo lang kun je nog antwoorden">
                  {left}
                </span>
              )
            )}
          </div>
          <label className="sr-only" htmlFor="ib-input">
            {noteMode ? "Interne notitie" : "Bericht"}
          </label>
          <textarea
            id="ib-input"
            ref={input}
            rows={2}
            value={noteMode ? noteDraft : draft}
            disabled={blocked}
            maxLength={noteMode ? 5000 : caps.subject ? 20000 : 4000}
            placeholder={noteMode ? "Schrijf een notitie voor je team" : blocked ? "Antwoorden kan nu niet" : "Schrijf je antwoord"}
            onChange={(e) => (noteMode ? onNoteDraft : onDraft)(e.target.value)}
            onKeyDown={keyDown}
          />
          {files.length > 0 && !noteMode && (
            <ul className="ib-files">
              {files.map((f, i) => (
                <li key={i}>
                  <FileText size={13} aria-hidden="true" />
                  <span>{f.name}</span>
                  <button type="button" aria-label={"Verwijder " + f.name} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="ib-compose-bar">
            {!noteMode && caps.outboundAttachments && (
              <>
                <IconButton label="Bijlage toevoegen" onClick={() => fileInput.current?.click()}>
                  <Paperclip size={17} />
                </IconButton>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  hidden
                  accept={Object.keys(ALLOWED_UPLOADS).join(",")}
                  onChange={(e) => {
                    void addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </>
            )}
            {!noteMode && !blocked && (
              <Menu
                label="Mafix AI"
                className="ib-ai"
                align="start"
                trigger={<Mavi size={18} state={suggesting ? "thinking" : "idle"} live={suggesting} />}
                items={[
                  { label: suggested && !demo ? "Ander antwoord voorstellen" : "Antwoord voorstellen", disabled: !canWrite, onSelect: () => void suggest() },
                  // Test mode has no AI: only the fixed example answer.
                  ...(demo
                    ? []
                    : [
                        { type: "separator" as const },
                        { type: "heading" as const, label: draft.trim() ? "Maak je tekst" : "Je tekst aanpassen (schrijf eerst iets)" },
                        ...REWRITE.map(([style, label]) => ({ label, disabled: !draft.trim() || !canWrite, onSelect: () => void rewrite(style) })),
                      ]),
                ]}
              />
            )}
            {suggesting && (
              <span className="ib-ai-busy" role="status">
                Mafix schrijft…
              </span>
            )}
            <button
              type="button"
              className="button primary composer-send ib-send"
              onClick={submit}
              title={(noteMode ? "Enter om op te slaan" : "Enter om te versturen") + ", Shift+Enter voor een nieuwe regel"}
              disabled={noteMode ? !noteDraft.trim() : blocked || (!draft.trim() && !files.length)}
            >
              {noteMode ? "Notitie opslaan" : "Versturen"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
