"use client";
import { useState } from "react";
import { Check, Copy, Loader2, MessageSquareReply, Pencil, RotateCcw, Send, Sparkles, Trash2, X } from "lucide-react";
import { useUnsaved } from "@/components/mobile/use-panel";
import { Mavi } from "@/components/mavi";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import type { GoogleReview } from "@/lib/reviews/google";
import { StarRating, relativeDate } from "./shared";
import { useReviewApi } from "./review-api";
export { call } from "./live-card-call";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "G";
const longDate = (iso: string) => (iso ? new Date(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" }) : "");


// One real Google review. Replies go to Google first; the card only shows a
// reply after Google accepted it (Google stays the source of truth).
export function LiveReviewCard({ review, onChange }: { review: GoogleReview; onChange: (next: GoogleReview) => void }) {
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const api = useReviewApi();
  const [busy, setBusy] = useState<"" | "post" | "suggest" | "improve" | "delete" | "approve" | "skip">("");
  // The owner's own text before "Verbeter met Mafix", to undo an improvement.
  const [before, setBefore] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [start, setStart] = useState("");
  useUnsaved(composing && draft.trim() !== start.trim());
  const edited = review.updateTime && review.createTime && Date.parse(review.updateTime) - Date.parse(review.createTime) > 60000;

  function open(text = "") {
    setDraft(text);
    setStart(text);
    setBefore(null);
    setError("");
    setComposing(true);
  }

  async function improve(style?: string) {
    if (draft.trim().length < 3) return setError("Schrijf eerst je eigen antwoord; Mafix verbetert het daarna.");
    setBusy("improve");
    setError("");
    try {
      const text = await api.improve(review.id, draft.trim(), style);
      setBefore((b) => b ?? draft);
      setDraft(text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Kopiëren lukt niet in deze browser. Selecteer de tekst en kopieer hem zelf.");
    }
  }

  async function suggest() {
    setComposing(true);
    setBefore(null);
    setBusy("suggest");
    setError("");
    try {
      const text = await api.suggest(review.id);
      setDraft(text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function post() {
    if (!draft.trim()) return setError("Schrijf eerst een antwoord.");
    setBusy("post");
    setError("");
    setDone("");
    try {
      const { reply } = await api.reply(review.id, draft.trim());
      onChange({ ...review, reply, draft: null });
      setComposing(false);
      setDone("Antwoord geplaatst op Google.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function remove() {
    setConfirm(false);
    setBusy("delete");
    setError("");
    try {
      await api.removeReply(review.id);
      onChange({ ...review, reply: null });
      setDone("Antwoord verwijderd bij Google.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  // A reply Mafix prepared under "eerst ter goedkeuring".
  async function approveDraft() {
    if (!review.draft) return;
    setBusy("approve");
    setError("");
    setDone("");
    try {
      const { reply, skipped } = await api.reply(review.id, review.draft.comment, true);
      onChange({ ...review, reply, draft: null });
      setDone(skipped ? "Er stond intussen al een antwoord op Google; dat is niet overschreven." : "Antwoord geplaatst op Google.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function skipDraft() {
    setBusy("skip");
    setError("");
    try {
      await api.skipDraft(review.id);
      onChange({ ...review, draft: null });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <article className="rvl-card">
      <header className="rvl-head">
        <span className="rvl-avatar" aria-hidden="true">
          {review.reviewer.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Google profile photo (googleusercontent.com only)
            <img src={review.reviewer.photoUrl} alt="" referrerPolicy="no-referrer" loading="lazy" />
          ) : (
            initials(review.reviewer.name)
          )}
        </span>
        <div className="rvl-who">
          <strong>{review.reviewer.name}</strong>
          <span className="rvl-meta">
            {review.rating ? <StarRating rating={review.rating} /> : <span>Geen sterren</span>}
            <time dateTime={review.createTime} title={longDate(review.createTime)}>
              {review.createTime ? relativeDate(review.createTime) : ""}
            </time>
            {edited && <span>· bewerkt</span>}
          </span>
        </div>
        <span className={"rvl-status " + (review.reply ? "is-answered" : review.draft ? "is-draft" : "is-open")}>{review.reply ? "Beantwoord" : review.draft ? "Voorstel klaar" : "Onbeantwoord"}</span>
      </header>

      <p className={"rvl-text" + (review.comment ? "" : " is-empty")}>{review.comment || "Geen tekst, alleen een sterrenbeoordeling."}</p>

      {review.reply && !composing && (
        <div className="rvl-reply">
          <div className="rvl-reply-head">
            <span>Jouw antwoord{review.reply.updateTime ? " · " + relativeDate(review.reply.updateTime) : ""}</span>
            <div>
              <button type="button" className="rvl-link" onClick={() => open(review.reply!.comment)} disabled={!!busy}>
                <Pencil size={13} aria-hidden="true" />
                Bewerken
              </button>
              <button type="button" className="rvl-link is-danger" onClick={() => setConfirm(true)} disabled={!!busy}>
                {busy === "delete" ? <Loader2 size={13} className="int-spin" aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />}
                Verwijderen
              </button>
            </div>
          </div>
          <p>{review.reply.comment}</p>
        </div>
      )}

      {!review.reply && review.draft && !composing && (
        <div className="rvl-draft">
          <div className="rvl-reply-head">
            <span>
              <Sparkles size={13} aria-hidden="true" /> Voorstel van Mafix · wacht op jouw goedkeuring
            </span>
          </div>
          <p>{review.draft.comment}</p>
          <div className="rvl-actions">
            <button type="button" className="button primary" onClick={() => void approveDraft()} disabled={!!busy}>
              {busy === "approve" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
              {busy === "approve" ? "Plaatsen bij Google…" : "Goedkeuren en plaatsen"}
            </button>
            <button type="button" className="button secondary" onClick={() => open(review.draft!.comment)} disabled={!!busy}>
              <Pencil size={14} aria-hidden="true" /> Aanpassen
            </button>
            <button type="button" className="button secondary" onClick={() => void skipDraft()} disabled={!!busy}>
              {busy === "skip" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <X size={14} aria-hidden="true" />} Overslaan
            </button>
          </div>
        </div>
      )}

      {composing ? (
        <div className="rvl-compose">
          <label className="sr-only" htmlFor={"reply-" + review.id}>
            Antwoord aan {review.reviewer.name}
          </label>
          <textarea
            id={"reply-" + review.id}
            rows={4}
            maxLength={4096}
            value={draft}
            autoFocus
            placeholder="Schrijf een persoonlijk antwoord. Dit wordt openbaar getoond op Google."
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="rvl-improve" role="group" aria-label="Verbeter met Mafix">
            <span>
              <Mavi size={14} /> Verbeter met Mafix:
            </span>
            <button type="button" className="rvl-chip" onClick={() => void improve()} disabled={!!busy || draft.trim().length < 3}>
              {busy === "improve" ? <Loader2 size={13} className="int-spin" aria-hidden="true" /> : null} Verbeteren
            </button>
            {[
              ["professioneler", "Professioneler"],
              ["vriendelijker", "Vriendelijker"],
              ["korter", "Korter"],
              ["natuurlijker", "Natuurlijker"],
              ["formeler", "Formeler"],
            ].map(([id, label]) => (
              <button key={id} type="button" className="rvl-chip" onClick={() => void improve(id)} disabled={!!busy || draft.trim().length < 3}>
                {label}
              </button>
            ))}
            {before !== null && (
              <button type="button" className="rvl-link" onClick={() => (setDraft(before), setBefore(null))} disabled={!!busy}>
                <RotateCcw size={13} aria-hidden="true" /> Mijn tekst terug
              </button>
            )}
          </div>
          <div className="rvl-compose-bar">
            <button type="button" className="button ai" onClick={() => void suggest()} disabled={!!busy}>
              {busy === "suggest" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <Mavi size={14} />}
              {busy === "suggest" ? "Mafix denkt mee…" : draft.trim() ? "Nieuwe versie van Mafix" : "Voorstel van Mafix"}
            </button>
            <button type="button" className="button secondary" onClick={() => void copy()} disabled={!draft.trim()}>
              <Copy size={14} aria-hidden="true" /> {copied ? "Gekopieerd" : "Kopiëren"}
            </button>
            <span className="rvl-count">{draft.length} / 4096</span>
            <button type="button" className="button secondary" onClick={() => setComposing(false)} disabled={busy === "post"}>
              Annuleren
            </button>
            <button type="button" className="button primary" onClick={() => void post()} disabled={!!busy || !draft.trim()}>
              {busy === "post" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
              {busy === "post" ? "Plaatsen bij Google…" : review.reply ? "Bijwerken" : "Plaatsen"}
            </button>
          </div>
          <p className="rvl-note">Voorstellen en verbeteringen van Mafix worden nooit vanzelf geplaatst. Jij controleert en plaatst het antwoord; het is openbaar zichtbaar op Google.</p>
        </div>
      ) : (
        !review.reply && !review.draft && (
          <div className="rvl-actions">
            <button type="button" className="button secondary" onClick={() => open()}>
              <MessageSquareReply size={14} aria-hidden="true" />
              Beantwoorden
            </button>
            <button type="button" className="button ai" onClick={() => (open(), void suggest())} disabled={!!busy}>
              <Mavi size={14} />
              Voorstel van Mafix
            </button>
            <button type="button" className="button ai" onClick={() => open()}>
              <Mavi size={14} />
              Verbeter met Mafix
            </button>
          </div>
        )
      )}
      {done && !error && (
        <p role="status" className="rvl-done">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="rvl-error">
          {error}
        </p>
      )}

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Antwoord verwijderen?" confirmLabel="Verwijderen" danger onConfirm={() => void remove()}>
        <p>Je antwoord wordt ook bij Google verwijderd. De review zelf blijft staan.</p>
      </ConfirmDialog>
    </article>
  );
}
