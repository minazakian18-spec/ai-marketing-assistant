"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Send, Sparkles, X } from "lucide-react";
import { isSensitiveReview, type GoogleReview } from "@/lib/reviews/google";
import { call } from "./live-card";
import { StarRating } from "./shared";

// "Beantwoord met Mavix": answer many reviews at once. Every reply is written
// separately for its own review (one AI call per review, metered as
// review_reply). Two ways:
//   review   Mavix writes all replies; the owner checks and places them.
//   publish  after an explicit confirmation Mavix writes and places them.
// Safety: existing replies are never overwritten (the server checks Google
// first), sensitive reviews are left for the owner, at most MAX per run,
// two at a time, stop on budget exhaustion, cancel stops pending work.
// The run lives in this browser tab: closing the tab stops what is pending.

type Scope = "all" | "text" | "filtered";
type Mode = "review" | "publish";
type ItemState = "pending" | "writing" | "written" | "posting" | "posted" | "skipped" | "failed" | "cancelled";
type Item = { review: GoogleReview; state: ItemState; text: string; note: string };
const MAX = 100;
const CONCURRENCY = 2;

export function BulkReply({ reviews, filtered, location, filtersActive, onUpdate, onClose }: { reviews: GoogleReview[]; filtered: GoogleReview[]; location: string; filtersActive: boolean; onUpdate: (r: GoogleReview) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<Scope>("text");
  const [mode, setMode] = useState<Mode>("review");
  const [agree, setAgree] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [running, setRunning] = useState(false);
  const [stopReason, setStopReason] = useState("");
  const cancelled = useRef(false);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const pools = useMemo(() => {
    const open = (list: GoogleReview[]) => list.filter((r) => !r.reply);
    return { all: open(reviews), text: open(reviews).filter((r) => r.comment.trim()), filtered: open(filtered) };
  }, [reviews, filtered]);
  const pool = pools[scope];
  const sensitive = pool.filter(isSensitiveReview);
  const eligible = pool.filter((r) => !isSensitiveReview(r)).slice(0, MAX);
  const overMax = pool.length - sensitive.length > MAX;

  const patch = (id: string, p: Partial<Item>) => setItems((list) => list && list.map((i) => (i.review.id === id ? { ...i, ...p } : i)));

  async function place(item: Item, text: string) {
    patch(item.review.id, { state: "posting", note: "" });
    const d = await call<{ reply: GoogleReview["reply"]; skipped?: boolean }>(`/api/reviews/${encodeURIComponent(item.review.id)}/reply`, {
      method: "PUT",
      body: JSON.stringify({ comment: text.trim(), onlyIfUnanswered: true }),
    });
    onUpdate({ ...item.review, reply: d.reply });
    if (d.skipped) patch(item.review.id, { state: "skipped", note: "Had intussen al een antwoord op Google; niet overschreven." });
    else patch(item.review.id, { state: "posted", text, note: "" });
  }

  async function runAll(list: Item[], publish: boolean) {
    cancelled.current = false;
    setStopReason("");
    setRunning(true);
    const queue = [...list];
    const worker = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        if (cancelled.current) {
          patch(item.review.id, { state: "cancelled" });
          continue;
        }
        try {
          patch(item.review.id, { state: "writing", note: "" });
          const { text } = await call<{ text: string }>(`/api/reviews/${encodeURIComponent(item.review.id)}/suggest`, { method: "POST", body: "{}" });
          if (!publish || cancelled.current) {
            patch(item.review.id, { state: cancelled.current ? "cancelled" : "written", text });
            continue;
          }
          await place(item, text);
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
    setRunning(false);
  }

  function start() {
    const list: Item[] = eligible.map((review) => ({ review, state: "pending", text: "", note: "" }));
    setItems(list);
    void runAll(list, mode === "publish");
  }

  async function placeWritten() {
    if (!items) return;
    cancelled.current = false;
    setRunning(true);
    for (const item of items.filter((i) => i.state === "written" && i.text.trim())) {
      if (cancelled.current) break;
      try {
        await place(item, item.text);
      } catch (e) {
        patch(item.review.id, { state: "failed", note: (e as Error).message });
      }
    }
    setRunning(false);
  }

  const retryFailed = () => items && void runAll(items.filter((i) => i.state === "failed" || i.state === "cancelled"), mode === "publish");
  const count = (s: ItemState[]) => items?.filter((i) => s.includes(i.state)).length || 0;
  const done = count(mode === "publish" ? ["posted"] : ["written", "posted"]);
  const close = () => {
    cancelled.current = true;
    dialog.current?.close();
    onClose();
  };

  return (
    <dialog ref={dialog} className="rvb" aria-labelledby="rvb-title" onCancel={(e) => (e.preventDefault(), running ? null : close())}>
      <header className="rvb-head">
        <h2 id="rvb-title">
          <Sparkles size={18} aria-hidden="true" /> Beantwoord met Mavix
        </h2>
        <button type="button" className="ui-icon-button" aria-label="Sluiten" onClick={close} disabled={running}>
          <X size={16} />
        </button>
      </header>

      {!items ? (
        <div className="rvb-body">
          <fieldset>
            <legend>Welke reviews?</legend>
            {(
              [
                ["all", "Alle onbeantwoorde reviews", pools.all.length],
                ["text", "Alleen onbeantwoorde reviews met tekst", pools.text.length],
                ["filtered", "Alle onbeantwoorde reviews binnen de huidige filters", pools.filtered.length],
              ] as [Scope, string, number][]
            ).map(([id, label, n]) => (
              <label key={id} className={id === "filtered" && !filtersActive ? "is-dim" : undefined}>
                <input type="radio" name="rvb-scope" checked={scope === id} onChange={() => setScope(id)} />
                {label} <span className="rvb-n">{n}</span>
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Hoe?</legend>
            <label>
              <input type="radio" name="rvb-mode" checked={mode === "review"} onChange={() => setMode("review")} />
              <span>
                <strong>Eerst bekijken</strong> Mavix schrijft alle antwoorden; jij controleert en plaatst ze.
              </span>
            </label>
            <label>
              <input type="radio" name="rvb-mode" checked={mode === "publish"} onChange={() => setMode("publish")} />
              <span>
                <strong>Direct plaatsen</strong> Mavix schrijft en plaatst alle antwoorden in één keer op Google.
              </span>
            </label>
          </fieldset>
          <dl className="rvb-summary">
            <div>
              <dt>Wordt beantwoord</dt>
              <dd>{eligible.length} reviews</dd>
            </div>
            <div>
              <dt>Locatie</dt>
              <dd>{location || "—"}</dd>
            </div>
            <div>
              <dt>Filters</dt>
              <dd>{scope === "filtered" ? (filtersActive ? "Huidige filters" : "Geen filters actief") : scope === "text" ? "Onbeantwoord, met tekst" : "Alle onbeantwoorde"}</dd>
            </div>
            <div>
              <dt>AI-gebruik</dt>
              <dd>{eligible.length} AI-reviewantwoorden (1 credit per review)</dd>
            </div>
          </dl>
          {sensitive.length > 0 && (
            <p className="rvb-warn">
              <AlertTriangle size={15} aria-hidden="true" /> {sensitive.length} {sensitive.length === 1 ? "review gaat" : "reviews gaan"} over een gevoelig onderwerp (bijv. juridisch, gezondheid of persoonlijke gegevens). Die slaat Mavix over; beantwoord ze zelf.
            </p>
          )}
          {overMax && <p className="rvb-warn">Per keer beantwoordt Mavix maximaal {MAX} reviews. Start daarna een nieuwe ronde voor de rest.</p>}
          <p className="rvb-note">Bestaande antwoorden worden nooit overschreven. Elk antwoord wordt apart geschreven voor die ene review.</p>
          {mode === "publish" && (
            <label className="rvb-agree">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              Ik begrijp dat {eligible.length} antwoorden direct en openbaar op Google worden geplaatst.
            </label>
          )}
          <footer className="rvb-foot">
            <button type="button" className="button secondary" onClick={close}>
              Annuleren
            </button>
            <button type="button" className="button primary" onClick={start} disabled={!eligible.length || (mode === "publish" && !agree)}>
              {mode === "publish" ? <Send size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
              {mode === "publish" ? `${eligible.length} antwoorden plaatsen` : `${eligible.length} antwoorden schrijven`}
            </button>
          </footer>
        </div>
      ) : (
        <div className="rvb-body">
          <div className="rvb-progress" role="status" aria-live="polite">
            <strong>
              {done} van {items.length} reviews {mode === "publish" ? "beantwoord" : "voorbereid"}
            </strong>
            <span className="rvb-bar" aria-hidden="true">
              <i style={{ width: (count(["posted", "written", "skipped", "failed", "cancelled"]) / items.length) * 100 + "%" }} />
            </span>
            <small>
              {count(["posted"])} geplaatst · {count(["written"])} klaar om te plaatsen · {count(["skipped"])} overgeslagen · {count(["failed"])} mislukt · {count(["pending", "writing", "posting"])} bezig of in de wachtrij
              {count(["cancelled"]) ? ` · ${count(["cancelled"])} gestopt` : ""}
            </small>
          </div>
          {stopReason && (
            <p className="rvb-warn" role="alert">
              <AlertTriangle size={15} aria-hidden="true" /> Gestopt: {stopReason}
            </p>
          )}
          <ul className="rvb-items">
            {items.map((i) => (
              <li key={i.review.id} className={"is-" + i.state}>
                <div className="rvb-item-head">
                  <strong>{i.review.reviewer.name}</strong>
                  {i.review.rating ? <StarRating rating={i.review.rating} /> : null}
                  <span className="rvb-state">
                    {i.state === "writing" || i.state === "posting" ? <Loader2 size={13} className="int-spin" aria-hidden="true" /> : i.state === "posted" ? <CheckCircle2 size={13} aria-hidden="true" /> : null}
                    {STATE_LABEL[i.state]}
                  </span>
                </div>
                {i.review.comment && <p className="rvb-review">{i.review.comment.length > 180 ? i.review.comment.slice(0, 180) + "…" : i.review.comment}</p>}
                {i.state === "written" ? (
                  <textarea rows={3} maxLength={4096} value={i.text} aria-label={"Antwoord aan " + i.review.reviewer.name} onChange={(e) => patch(i.review.id, { text: e.target.value })} disabled={running} />
                ) : i.text && i.state === "posted" ? (
                  <p className="rvb-reply">{i.text}</p>
                ) : null}
                {i.note && <p className={i.state === "failed" ? "rvl-error" : "rvb-note"}>{i.note}</p>}
              </li>
            ))}
          </ul>
          <footer className="rvb-foot">
            {running ? (
              <button type="button" className="button secondary" onClick={() => (cancelled.current = true)}>
                Stoppen
              </button>
            ) : (
              <>
                {count(["failed", "cancelled"]) > 0 && (
                  <button type="button" className="button secondary" onClick={retryFailed}>
                    Mislukte opnieuw proberen ({count(["failed", "cancelled"])})
                  </button>
                )}
                <button type="button" className="button secondary" onClick={close}>
                  Sluiten
                </button>
                {count(["written"]) > 0 && (
                  <button type="button" className="button primary" onClick={() => void placeWritten()}>
                    <Send size={15} aria-hidden="true" /> {count(["written"])} antwoorden plaatsen op Google
                  </button>
                )}
              </>
            )}
          </footer>
        </div>
      )}
    </dialog>
  );
}

const STATE_LABEL: Record<ItemState, string> = {
  pending: "In de wachtrij",
  writing: "Mavix schrijft…",
  written: "Klaar om te plaatsen",
  posting: "Plaatsen bij Google…",
  posted: "Geplaatst op Google",
  skipped: "Overgeslagen",
  failed: "Mislukt",
  cancelled: "Gestopt",
};
