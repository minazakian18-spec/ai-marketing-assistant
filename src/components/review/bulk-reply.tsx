"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, CheckCheck, Loader2, RotateCcw, Sparkles, X } from "lucide-react";
import { isSensitiveReview, type GoogleReview } from "@/lib/reviews/google";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { useReviewApi } from "./review-api";
import { StarRating } from "./shared";
import { useFormPanel } from "@/components/mobile/use-panel";

// "Beantwoord met Mafix": a side panel to answer many unanswered reviews.
// 1. Choose which reviews. 2. Mafix writes a reply per review (one AI call per
// review, metered as review_reply; replies Mafix already prepared for
// approval are reused for free). 3. Per review: adjust, approve (placed on
// Google) or skip; or "Alles goedkeuren" after one confirmation.
// Safety: Google is checked first and an existing reply is never overwritten;
// sensitive reviews (complaints, health, legal…) are never part of "Alles
// goedkeuren" and need their own click; at most MAX per round; two AI calls at
// a time; running out of credits stops the round. The round lives in this
// browser tab: closing the panel stops what is pending.

type Scope = "all" | "text" | "filtered";
type ItemState = "queued" | "writing" | "ready" | "posting" | "posted" | "skipped" | "failed";
type Item = { review: GoogleReview; state: ItemState; text: string; note: string; sensitive: boolean };
const MAX = 100;
const CONCURRENCY = 2;

export function BulkReply({
  reviews,
  filtered,
  location,
  filtersActive,
  onUpdate,
  onClose,
}: {
  reviews: GoogleReview[];
  filtered: GoogleReview[];
  location: string;
  filtersActive: boolean;
  onUpdate: (r: GoogleReview) => void;
  onClose: () => void;
}) {
  const api = useReviewApi();
  const panel = useRef<HTMLElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(null);
  const [scope, setScope] = useState<Scope>("text");
  const [items, setItems] = useState<Item[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [posting, setPosting] = useState(false);
  const [stopReason, setStopReason] = useState("");
  const [confirmAll, setConfirmAll] = useState(false);
  const cancelled = useRef(false);
  const busy = writing || posting;

  // Focus into the panel, back to the button on close; Escape closes.
  useEffect(() => {
    returnFocus.current = document.activeElement;
    closeBtn.current?.focus();
    const body = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = body;
      (returnFocus.current as HTMLElement | null)?.focus?.();
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !posting && !confirmAll) close();
      if (e.key !== "Tab" || !panel.current) return;
      // Keep keyboard focus inside the panel.
      const f = Array.from(panel.current.querySelectorAll<HTMLElement>("button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href]"));
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
        e.preventDefault();
        f[0].focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  const pools = useMemo(() => {
    const open = (list: GoogleReview[]) => list.filter((r) => !r.reply);
    return { all: open(reviews), text: open(reviews).filter((r) => r.comment.trim() || r.draft), filtered: open(filtered) };
  }, [reviews, filtered]);
  const pool = pools[scope].slice(0, MAX);
  const prepared = pool.filter((r) => r.draft).length;
  const toWrite = pool.length - prepared;
  const sensitiveCount = pool.filter(isSensitiveReview).length;

  const patch = (id: string, p: Partial<Item>) => setItems((list) => list && list.map((i) => (i.review.id === id ? { ...i, ...p } : i)));

  async function write(list: Item[]) {
    cancelled.current = false;
    setStopReason("");
    setWriting(true);
    const queue = list.filter((i) => i.state === "queued" || i.state === "failed");
    const worker = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        if (cancelled.current) break;
        patch(item.review.id, { state: "writing", note: "" });
        try {
          const text = await api.suggest(item.review.id);
          patch(item.review.id, { state: cancelled.current ? "queued" : "ready", text });
        } catch (e) {
          const msg = (e as Error).message;
          patch(item.review.id, { state: "failed", note: msg });
          // Credits or the monthly limit are used up: stop instead of failing every review.
          if (/credit|limiet|abonnement|tegoed/i.test(msg)) {
            cancelled.current = true;
            setStopReason(msg);
          }
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    setWriting(false);
  }

  function start() {
    const list: Item[] = pool.map((review) => ({
      review,
      state: review.draft ? "ready" : "queued",
      text: review.draft?.comment || "",
      note: "",
      sensitive: isSensitiveReview(review),
    }));
    setItems(list);
    void write(list);
  }

  async function approve(item: Item) {
    if (!item.text.trim()) return patch(item.review.id, { note: "Schrijf eerst een antwoord." });
    patch(item.review.id, { state: "posting", note: "" });
    try {
      const d = await api.reply(item.review.id, item.text.trim(), true);
      onUpdate({ ...item.review, reply: d.reply, draft: null });
      patch(item.review.id, d.skipped ? { state: "skipped", note: "Had intussen al een antwoord op Google; niet overschreven." } : { state: "posted" });
    } catch (e) {
      patch(item.review.id, { state: "ready", note: (e as Error).message });
    }
  }

  async function skip(item: Item) {
    patch(item.review.id, { state: "skipped", note: "" });
    // A prepared draft is removed, so it does not come back in the list.
    if (item.review.draft) {
      try {
        await api.skipDraft(item.review.id);
        onUpdate({ ...item.review, draft: null });
      } catch {
        /* The draft simply stays for later. */
      }
    }
  }

  async function approveAll() {
    setConfirmAll(false);
    if (!items) return;
    setPosting(true);
    for (const item of items.filter((i) => i.state === "ready" && !i.sensitive && i.text.trim())) {
      if (cancelled.current) break;
      await approve(item);
    }
    setPosting(false);
  }

  function close() {
    cancelled.current = true;
    onClose();
  }
  const count = (s: ItemState[]) => items?.filter((i) => s.includes(i.state)).length || 0;
  const handled = count(["posted", "skipped"]);
  const total = items?.length || 0;
  const readyAll = items?.filter((i) => i.state === "ready" && !i.sensitive && i.text.trim()).length || 0;
  useFormPanel(true, close, posting, handled < total);
  const writtenCount = total - count(["queued", "writing"]);

  return (
    <>
      <div className="rvb-scrim" onClick={() => !posting && close()} aria-hidden="true" />
      <aside ref={panel} className="rvb" role="dialog" aria-modal="true" aria-labelledby="rvb-title">
        <header className="rvb-head">
          <div>
            <h2 id="rvb-title">
              <Sparkles size={18} aria-hidden="true" /> Beantwoord met Mafix
            </h2>
            <p>{location ? location + " · " : ""}Google-reviews zonder antwoord</p>
          </div>
          <button ref={closeBtn} type="button" className="ui-icon-button" aria-label="Sluiten" onClick={close} disabled={posting}>
            <X size={16} />
          </button>
        </header>

        {!items ? (
          <div className="rvb-body">
            <fieldset className="rvb-scopes">
              <legend>Welke reviews?</legend>
              {(
                [
                  ["text", "Onbeantwoorde reviews met tekst", pools.text.length],
                  ["all", "Alle onbeantwoorde reviews", pools.all.length],
                  ["filtered", "Onbeantwoord binnen de huidige filters", pools.filtered.length],
                ] as [Scope, string, number][]
              ).map(([id, label, n]) => (
                <label key={id} className={"rvb-scope" + (scope === id ? " is-on" : "") + (id === "filtered" && !filtersActive ? " is-dim" : "")}>
                  <input type="radio" name="rvb-scope" checked={scope === id} onChange={() => setScope(id)} />
                  <span>{label}</span>
                  <span className="rvb-n">{n}</span>
                </label>
              ))}
            </fieldset>
            <ol className="rvb-steps">
              <li>Mafix schrijft per review een persoonlijk antwoord.</li>
              <li>Jij leest mee, past aan waar nodig en keurt goed of slaat over.</li>
              <li>Goedgekeurde antwoorden komen direct en openbaar op Google.</li>
            </ol>
            <dl className="rvb-summary">
              <div>
                <dt>Reviews</dt>
                <dd>{pool.length}</dd>
              </div>
              <div>
                <dt>AI-gebruik</dt>
                <dd>
                  {toWrite} {toWrite === 1 ? "credit" : "credits"}
                  {prepared ? <small> · {prepared} voorstel{prepared === 1 ? "" : "len"} al klaar</small> : null}
                </dd>
              </div>
            </dl>
            {sensitiveCount > 0 && (
              <p className="rvb-warn">
                <AlertTriangle size={15} aria-hidden="true" /> {sensitiveCount} {sensitiveCount === 1 ? "review gaat" : "reviews gaan"} over een gevoelig onderwerp. Die keur je apart goed; ze vallen buiten &quot;Alles goedkeuren&quot;.
              </p>
            )}
            {pools[scope].length > MAX && <p className="rvb-warn">Per ronde maximaal {MAX} reviews. Start daarna een nieuwe ronde voor de rest.</p>}
            <p className="rvb-note">Bestaande antwoorden worden nooit overschreven. Er wordt niets geplaatst zonder jouw goedkeuring.</p>
          </div>
        ) : (
          <div className="rvb-body">
            <div className="rvb-progress" role="status" aria-live="polite">
              <div className="rvb-progress-top">
                <strong>
                  {handled} van {total} afgehandeld
                </strong>
                <span>{writing ? `Mafix schrijft… ${writtenCount} van ${total}` : `${count(["posted"])} geplaatst · ${count(["skipped"])} overgeslagen`}</span>
              </div>
              <span className="rvb-bar" aria-hidden="true">
                <i className="is-written" style={{ width: (writtenCount / Math.max(1, total)) * 100 + "%" }} />
                <i style={{ width: (handled / Math.max(1, total)) * 100 + "%" }} />
              </span>
            </div>
            {stopReason && (
              <p className="rvb-warn" role="alert">
                <AlertTriangle size={15} aria-hidden="true" /> Gestopt: {stopReason}
              </p>
            )}
            <ul className="rvb-items">
              {items.map((i) => (
                <li key={i.review.id} className={"rvb-item is-" + i.state}>
                  <div className="rvb-item-head">
                    <strong>{i.review.reviewer.name}</strong>
                    {i.review.rating ? <StarRating rating={i.review.rating} /> : null}
                    <span className="rvb-state">
                      {(i.state === "writing" || i.state === "posting") && <Loader2 size={13} className="int-spin" aria-hidden="true" />}
                      {i.state === "posted" && <Check size={13} aria-hidden="true" />}
                      {STATE_LABEL[i.state]}
                    </span>
                  </div>
                  {i.review.comment ? <p className="rvb-review">{i.review.comment}</p> : <p className="rvb-review is-empty">Alleen sterren, geen tekst.</p>}
                  {i.sensitive && i.state !== "posted" && i.state !== "skipped" && (
                    <p className="rvb-flag">
                      <AlertTriangle size={13} aria-hidden="true" /> Gevoelig onderwerp: lees dit antwoord extra goed na.
                    </p>
                  )}
                  {i.state === "writing" || i.state === "queued" ? (
                    <div className="rvb-skeleton" aria-hidden="true">
                      <span />
                      <span />
                    </div>
                  ) : i.state === "ready" || i.state === "posting" || (i.state === "failed" && i.text) ? (
                    <textarea
                      rows={4}
                      maxLength={4096}
                      value={i.text}
                      aria-label={"Antwoord aan " + i.review.reviewer.name}
                      onChange={(e) => patch(i.review.id, { text: e.target.value })}
                      disabled={i.state === "posting"}
                    />
                  ) : i.state === "posted" ? (
                    <p className="rvb-reply">{i.text}</p>
                  ) : null}
                  {i.note && <p className={i.state === "failed" || i.state === "ready" ? "rvl-error" : "rvb-note"}>{i.note}</p>}
                  {(i.state === "ready" || i.state === "failed") && (
                    <div className="rvb-item-actions">
                      {i.state === "failed" && !i.text ? (
                        <button type="button" className="button secondary" onClick={() => void write([i])} disabled={writing}>
                          <RotateCcw size={14} aria-hidden="true" /> Opnieuw schrijven
                        </button>
                      ) : (
                        <button type="button" className="button primary" onClick={() => void approve(i)} disabled={posting || !i.text.trim()}>
                          <Check size={14} aria-hidden="true" /> Goedkeuren
                        </button>
                      )}
                      <button type="button" className="button secondary" onClick={() => void skip(i)} disabled={posting}>
                        Overslaan
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <footer className="rvb-foot">
          {!items ? (
            <>
              <button type="button" className="button secondary" onClick={close}>
                Annuleren
              </button>
              <button type="button" className="button primary" onClick={start} disabled={!pool.length}>
                <Sparkles size={15} aria-hidden="true" /> {pool.length ? `${pool.length} ${pool.length === 1 ? "antwoord" : "antwoorden"} voorbereiden` : "Geen reviews zonder antwoord"}
              </button>
            </>
          ) : (
            <>
              {writing ? (
                <button type="button" className="button secondary" onClick={() => (cancelled.current = true)}>
                  Stoppen met schrijven
                </button>
              ) : (
                <button type="button" className="button secondary" onClick={close} disabled={posting}>
                  Sluiten
                </button>
              )}
              <button type="button" className="button primary" onClick={() => setConfirmAll(true)} disabled={!readyAll || posting}>
                {posting ? <Loader2 size={15} className="int-spin" aria-hidden="true" /> : <CheckCheck size={15} aria-hidden="true" />}
                {posting ? "Plaatsen bij Google…" : `Alles goedkeuren${readyAll ? ` (${readyAll})` : ""}`}
              </button>
            </>
          )}
        </footer>
      </aside>
      <ConfirmDialog open={confirmAll} onClose={() => setConfirmAll(false)} title={`${readyAll} antwoorden plaatsen?`} confirmLabel="Plaatsen op Google" onConfirm={() => void approveAll()}>
        <p>
          De {readyAll} klaarstaande antwoorden worden direct en openbaar op Google geplaatst. Reviews over een gevoelig onderwerp worden niet meegenomen; die keur je apart goed.
        </p>
      </ConfirmDialog>
    </>
  );
}

const STATE_LABEL: Record<ItemState, string> = {
  queued: "In de wachtrij",
  writing: "Mafix schrijft…",
  ready: "Klaar om goed te keuren",
  posting: "Plaatsen bij Google…",
  posted: "Geplaatst op Google",
  skipped: "Overgeslagen",
  failed: "Mislukt",
};
