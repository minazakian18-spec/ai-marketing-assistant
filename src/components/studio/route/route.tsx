"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Image as ImageIcon, PartyPopper, PenLine, RefreshCw, Shuffle, Sparkles, Store, Wrench } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { fromPageStart, panelMarks, useSteps } from "@/components/mobile/use-panel";
import { generateCampaignDraft } from "@/lib/api-client";
import { aiChannels, partSchedule, suggestedDate } from "@/lib/campaigns";
import {
  EMPTY_TEXTS,
  ROUTE_ALL,
  ROUTE_PARTS,
  ROUTE_STEPS,
  ROUTE_STYLES,
  emptyRoute,
  isStory,
  missingSubject,
  routeBrief,
  sortParts,
  styleFor,
  type RoutePart,
  type RouteState,
  type RouteStep,
  type RouteStyle,
  type RouteTexts,
} from "@/lib/content-route";
import { lastStyle, partLocked, readRoute, writeRoute, type RouteDraft, type WriteOptions } from "@/lib/content-route-store";
import { POST_GOALS, goalById, type PostGoal } from "@/lib/post-wizard";
import { brandGaps } from "@/lib/studio";
import { StyleExample, kindOf, type Shape } from "./examples";
import { FinishStep } from "./finish";
import { PARTS } from "./parts";
import { PhotoStep } from "./photo";
import { ReviewStep } from "./review";

// Content Studio > Maken. Five steps: what, style, photo and subject, check,
// done. Everything is saved by itself from step 2 on (content-route-store.ts),
// so the customer can stop and go on later. Mafix writes once for all parts.

const TITLE: Record<RouteStep, [string, string]> = {
  1: ["Wat wil je maken?", "Kies één onderdeel of meer."],
  2: ["Welke stijl past bij je?", "Tik op een voorbeeld. Jouw eigen foto en tekst komen erin."],
  3: ["Foto en onderwerp", "Eén keer invullen, voor alles wat je maakt."],
  4: ["Zo komt het eruit te zien", "Pas aan wat je anders wilt."],
  5: ["Wat wil je ermee doen?", "Voor alles tegelijk, of per onderdeel."],
};
const GOAL_ICON: Record<PostGoal, typeof Store> = { product: Store, promo: Sparkles, event: PartyPopper, mood: ImageIcon, behind: Wrench };
const GOAL_SHORT: Record<PostGoal, string> = { product: "Nieuw product", promo: "Aanbieding", event: "Evenement", mood: "Sfeer", behind: "Achter de schermen" };
const shapeOf = (p: RoutePart): Shape => (isStory(p) ? "story" : p === "email" ? "email" : "post");
const SHAPE_LABEL: Record<Shape, string> = { post: "Post", story: "Story", email: "E-mail" };
const SAVE_MS = 900;

export type RouteStart = { id?: string; parts?: RoutePart[]; what?: string };

/** A suggested moment that is never in the past. */
function moment(offset: number, time: string) {
  const now = new Date();
  for (let d = offset; ; d++) {
    const at = suggestedDate(now, d, time);
    if (new Date(at).getTime() > now.getTime() + 30 * 60_000) return at;
  }
}

export function ContentRoute({ start, onId, onRestart }: { start: RouteStart; onId: (id: string) => void; onRestart: () => void }) {
  const { data, save, saveState } = useWorkspace();
  const ws = useRef({ data, save, saveState });
  ws.current = { data, save, saveState };

  const [draft, setDraft] = useState<RouteDraft>(() => {
    const found = start.id ? readRoute(data, start.id) : null;
    if (found) return found.route.done ? { ...found, route: { ...found.route, step: 4 } } : found;
    return { id: crypto.randomUUID(), texts: {}, moments: {}, route: emptyRoute({ parts: start.parts || [], style: lastStyle(data), details: start.what ? { what: start.what } : {} }) };
  });
  const latest = useRef(draft);
  const stored = useRef(!!start.id && !!readRoute(data, start.id));
  const [step, setStepState] = useState<RouteStep>(draft.route.step);
  const [shape, setShape] = useState<Shape>();
  const [more, setMore] = useState(!!draft.route.details.cta);
  const [busy, setBusy] = useState<RoutePart[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState(start.id && !stored.current ? "Dit concept is niet gevonden. Je kunt hier iets nieuws maken." : "");
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "failed">("");
  const [example, setExample] = useState(false);
  const [shown, setShown] = useState<RoutePart | null>(null);
  const [finished, setFinished] = useState(false);
  const top = useRef<HTMLElement>(null);

  const r = draft.route;
  const parts = sortParts(r.parts);
  const locked = parts.filter((p) => partLocked(data, r, p));

  // ------------------------------------------------------------ saving

  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const touched = useRef(new Set<RoutePart>());
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  /** One save at a time, each on top of the newest workspace. */
  const persist = useCallback(
    (o: WriteOptions = {}, route: Partial<RouteState> = {}) => {
      window.clearTimeout(timer.current);
      const run = async () => {
        for (let i = 0; ws.current.saveState === "saving" && i < 60; i++) await new Promise((ok) => setTimeout(ok, 150));
        const d = latest.current;
        const changed = [...touched.current];
        touched.current.clear();
        dirty.current = false;
        setSaved("saving");
        const out = writeRoute(ws.current.data, { ...d, route: { ...d.route, ...route } }, { ...o, parts: [...new Set([...(o.parts || []), ...changed])] });
        const ok = await ws.current.save(out.ws, "");
        if (!ok) {
          changed.forEach((p) => touched.current.add(p));
          dirty.current = true;
          setSaved("failed");
          return null;
        }
        ws.current.data = out.ws;
        latest.current = { ...latest.current, route: { ...latest.current.route, ...route, items: out.route.items } };
        setDraft(latest.current);
        setSaved("saved");
        if (!stored.current) {
          stored.current = true;
          onId(d.id);
          window.history.replaceState(panelMarks(), "", "/studio?maak=" + d.id);
        }
        return out.route.items;
      };
      const next = queue.current.then(run, run);
      queue.current = next;
      return next;
    },
    [onId],
  );
  const change = useCallback((next: (d: RouteDraft) => RouteDraft) => {
    latest.current = next(latest.current);
    setDraft(latest.current);
  }, []);
  /** Something was typed or chosen: save a moment later. */
  const later = useCallback(
    (...which: RoutePart[]) => {
      which.forEach((p) => touched.current.add(p));
      dirty.current = true;
      window.clearTimeout(timer.current);
      if (stored.current) timer.current = window.setTimeout(() => void persist(), SAVE_MS);
    },
    [persist],
  );
  // Leaving the page just after typing: save first.
  useEffect(
    () => () => {
      if (stored.current && dirty.current) void persist();
      window.clearTimeout(timer.current);
    },
    [persist],
  );
  const setRoute = (patch: Partial<RouteState>, ...which: RoutePart[]) => {
    setError("");
    change((d) => ({ ...d, route: { ...d.route, ...patch } }));
    later(...which);
  };

  // ------------------------------------------------------------ steps

  function show(to: RouteStep) {
    setError("");
    setStepState(to);
    change((d) => ({ ...d, route: { ...d.route, step: to } }));
    if (to > 1 || stored.current) void persist();
  }
  // Every step starts at its title, for the eye and for a screen reader.
  const seen = useRef(step);
  useEffect(() => {
    if (seen.current === step) return;
    seen.current = step;
    const at = top.current?.getBoundingClientRect().top ?? 0;
    if (at < 70) window.scrollTo({ top: Math.max(0, window.scrollY + at - 84) });
    document.getElementById("mr-title")?.focus({ preventScroll: true });
  }, [step]);
  /** Why the step after this one cannot open yet. */
  function blocked(to: RouteStep): string {
    const d = latest.current.route;
    if (to > 1 && !d.parts.length) return "Kies wat je wilt maken.";
    if (to > 2 && !d.style) return "Kies een voorbeeld, of laat Mafix kiezen.";
    if (to > 3) return missingSubject(d)[0] || "";
    return "";
  }
  function go(to: RouteStep) {
    const why = to > step ? blocked(to) : "";
    if (why) return setError(why);
    show(to);
  }
  function write(how: "ai" | "zelf") {
    const why = blocked(4);
    if (why) return setError(why);
    const open = parts.filter((p) => !latest.current.texts[p]);
    if (how === "zelf") {
      change((d) => ({ ...d, texts: { ...d.texts, ...Object.fromEntries(open.map((p) => [p, { ...EMPTY_TEXTS[p] }])) }, route: { ...d.route, brief: routeBrief(d.route) } }));
      open.forEach((p) => touched.current.add(p));
      return show(4);
    }
    show(4);
    if (open.length) void generate(open);
  }
  // A draft opened from the list gets its own address too, so a refresh stays here.
  useEffect(() => {
    const at = new URL(window.location.href);
    if (stored.current && at.searchParams.get("maak") !== latest.current.id) window.history.replaceState(panelMarks(), "", "/studio?maak=" + latest.current.id);
  }, []);
  // Phone: Back goes one step back.
  useSteps(step, (to) => (busy.length || photoBusy ? false : show(to as RouteStep)), !finished);

  // ------------------------------------------------------------ writing

  async function generate(which: RoutePart[], style?: RouteStyle) {
    if (busy.length || !which.length) return;
    setBusy(which);
    setError("");
    if (style) change((d) => ({ ...d, route: { ...d.route, styles: { ...d.route.styles, ...Object.fromEntries(which.map((p) => [p, style])) } } }));
    const route = latest.current.route;
    const brief = routeBrief(route);
    const had = which.filter((p) => latest.current.texts[p]);
    try {
      // One request for all parts in the same style: coherent, and it counts once.
      const groups = new Map<RouteStyle, RoutePart[]>();
      for (const p of which) groups.set(styleFor(route, p), [...(groups.get(styleFor(route, p)) || []), p]);
      const texts: RouteTexts = {};
      const moments: RouteDraft["moments"] = {};
      for (const [s, list] of groups) {
        const out = await generateCampaignDraft(brief, aiChannels(list), data.profile.name || "", s);
        setExample(out.example);
        const t = out.draft;
        for (const p of list) {
          if (isStory(p)) texts[p] = { text: t.story?.text || "" };
          else if (p === "instagram") texts.instagram = { caption: t.instagram?.caption || "", hashtags: t.instagram?.hashtags || "" };
          else if (p === "facebook") texts.facebook = { caption: t.facebook?.caption || "" };
          else if (p === "email") texts.email = { subject: t.email?.subject || "", preview: t.email?.preview || "", body: t.email?.body || "", cta: t.email?.cta || "" };
          else texts.copy = { title: t.copy?.title || "", body: t.copy?.body || "" };
        }
        for (const m of partSchedule(t.schedule, list)) moments[m.channel] = moment(m.day_offset, m.time);
      }
      for (const p of which) if (p !== "copy" && p !== "email") moments[p] ??= moment(1, "17:00");
      change((d) => ({ ...d, texts: { ...d.texts, ...texts }, moments: { ...moments, ...d.moments }, route: { ...d.route, brief: which.length === parts.length || !d.route.brief ? brief : d.route.brief } }));
      await persist({ parts: which, version: had });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mafix kon nu niet schrijven. Probeer het opnieuw.");
    } finally {
      setBusy([]);
    }
  }

  async function commit(o: WriteOptions, done: boolean) {
    const items = await persist(o, { done, step: 5 });
    if (items) setFinished(true);
    return items;
  }

  // ------------------------------------------------------------ screen

  const shapes = [...new Set(parts.map(shapeOf))];
  const face = shape && shapes.includes(shape) ? shape : shapes[0] || "post";
  const goal = goalById(r.goal);
  const all = ROUTE_ALL.every((p) => r.parts.includes(p));
  const unwritten = parts.filter((p) => !draft.texts[p]);
  const stale = !unwritten.length && !!r.brief && r.brief !== routeBrief(r);
  const gaps = brandGaps(data.profile);
  const tick = (p: RoutePart) => setRoute({ parts: r.parts.includes(p) ? r.parts.filter((x) => x !== p) : [...r.parts, p] });
  const setDetail = (k: string, v: string) => setRoute({ details: { ...r.details, [k]: v } });
  const pickStyle = (style: RouteState["style"]) => {
    setRoute({ style, styles: undefined });
    window.setTimeout(() => show(3), 220);
  };

  return (
    <section className="mr" aria-labelledby="mr-title" ref={top}>
      {!finished && (
        <div className="mr-top">
          <ol className="mr-steps" aria-label="Stappen">
            {ROUTE_STEPS.map((name, i) => {
              const n = (i + 1) as RouteStep;
              const reach = n < step || (n > step && n <= 4 && !blocked(n) && (n < 4 || !unwritten.length));
              return (
                <li key={name} className={n === step ? "is-now" : n < step ? "is-done" : ""}>
                  <button type="button" disabled={!reach || !!busy.length || photoBusy} aria-current={n === step ? "step" : undefined} onClick={() => show(n)}>
                    <i>{n < step ? <Check size={13} aria-hidden="true" /> : n}</i>
                    <span>{name}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <span className={"mr-saved" + (saved === "failed" ? " is-failed" : "")} aria-live="polite">
            {saved === "saving" ? "Opslaan…" : saved === "saved" ? "Bewaard" : saved === "failed" ? "Niet bewaard" : ""}
          </span>
        </div>
      )}

      {!finished && (
        <header className="mr-head">
          <div>
            <p className="mr-count">Stap {step} van 5</p>
            <h2 id="mr-title" tabIndex={-1}>
              {TITLE[step][0]}
            </h2>
            <p>{TITLE[step][1]}</p>
          </div>
          {step === 1 && (
            <button type="button" className="button secondary mr-all" aria-pressed={all} onClick={() => setRoute({ parts: all ? [] : [...new Set([...r.parts, ...ROUTE_ALL])] })}>
              {all ? <Check size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />} Alles in één keer
            </button>
          )}
          {step === 2 && shapes.length > 1 && (
            <div className="mr-shapes" role="group" aria-label="Voorbeeld van">
              {shapes.map((s) => (
                <button key={s} type="button" aria-pressed={face === s} onClick={() => setShape(s)}>
                  {SHAPE_LABEL[s]}
                </button>
              ))}
            </div>
          )}
        </header>
      )}

      {step === 1 && (
        <div className="mr-parts" role="group" aria-label="Wat wil je maken?">
          {ROUTE_PARTS.map((p) => {
            const P = PARTS[p];
            const on = r.parts.includes(p);
            return (
              <label key={p} className={"mr-part is-" + shapeOf(p) + (p === "copy" ? " is-copy" : "") + (on ? " is-on" : "")}>
                <input type="checkbox" checked={on} onChange={() => tick(p)} />
                <span className="mr-part-pic" aria-hidden="true">
                  <span>
                    <i />
                    <b />
                    <b />
                  </span>
                </span>
                <span className="mr-part-name">
                  <P.icon size={18} aria-hidden="true" />
                  <strong>{P.label}</strong>
                  <small>{P.hint}</small>
                </span>
                <span className="mr-tick" aria-hidden="true">
                  <Check size={14} />
                </span>
              </label>
            );
          })}
        </div>
      )}

      {step === 2 && (
        <>
          <div className={"mr-styles is-" + face} role="radiogroup" aria-label="Stijl">
            {ROUTE_STYLES.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={r.style === s.id} className="mr-style" onClick={() => pickStyle(s.id)}>
                <span className="mr-style-pic">
                  <StyleExample style={s.id} kind={kindOf(data.profile)} shape={face} />
                </span>
                <strong>{s.label}</strong>
                <span>{s.hint}</span>
                <span className="mr-tick" aria-hidden="true">
                  <Check size={14} />
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="mr-surprise" aria-pressed={r.style === "verras"} onClick={() => pickStyle("verras")}>
            <Shuffle size={16} aria-hidden="true" /> Verras me, Mafix kiest
          </button>
        </>
      )}

      {step === 3 && (
        <div className="mr-make">
          <PhotoStep photo={r.photo || ""} profile={data.profile} subject={(r.details.what || "").trim() ? routeBrief(r) : ""} onBusy={setPhotoBusy} onPhoto={(src) => setRoute({ photo: src || undefined, photos: undefined }, ...parts)} />
          <div className="mr-subject">
            <div className="mr-goals" role="radiogroup" aria-label="Waar gaat het over?">
              {POST_GOALS.map((g) => {
                const Icon = GOAL_ICON[g.id];
                return (
                  <button key={g.id} type="button" role="radio" aria-checked={r.goal === g.id} className="mr-chip" onClick={() => setRoute({ goal: g.id })}>
                    <Icon size={15} aria-hidden="true" /> {GOAL_SHORT[g.id]}
                  </button>
                );
              })}
            </div>
            <div className="mr-fields">
              {(goal?.fields || [{ id: "what", label: "Waar gaat het over?", placeholder: "Bijv. ons nieuwe weekendmenu", type: "textarea" as const, required: true }]).map((f) => (
                <label key={f.id} className={f.type === "date" || f.type === "time" || f.id === "price" ? "is-half" : ""}>
                  {f.label}
                  {f.id === "what" || f.type === "textarea" ? (
                    <textarea rows={f.id === "what" ? 3 : 2} maxLength={700} value={r.details[f.id] || ""} placeholder={f.placeholder} onChange={(e) => setDetail(f.id, e.target.value)} />
                  ) : (
                    <input type={f.type || "text"} maxLength={160} value={r.details[f.id] || ""} placeholder={f.placeholder} onChange={(e) => setDetail(f.id, e.target.value)} />
                  )}
                </label>
              ))}
              <button type="button" className="mr-link" aria-expanded={more} onClick={() => setMore(!more)}>
                <ChevronDown size={14} aria-hidden="true" /> Meer opties
              </button>
              {more && (
                <>
                  <label className="is-half">
                    Wat moet de klant doen?
                    <input maxLength={120} value={r.details.cta || ""} placeholder="Bijv. reserveren" onChange={(e) => setDetail("cta", e.target.value)} />
                  </label>
                  <label className="is-half">
                    Taal
                    <select value={r.details.language || "nl"} onChange={(e) => setDetail("language", e.target.value)}>
                      <option value="nl">Nederlands</option>
                      <option value="en">Engels</option>
                    </select>
                  </label>
                </>
              )}
            </div>
            {unwritten.length > 0 && (
              <button type="button" className="mr-link mr-self" disabled={photoBusy} onClick={() => write("zelf")}>
                <PenLine size={14} aria-hidden="true" /> Liever zelf schrijven
              </button>
            )}
            {gaps.length > 0 && (
              <p className="mr-note">
                Mafix schrijft beter met een complete <Link href="/brand-hub">Brand Hub</Link>.
              </p>
            )}
          </div>
        </div>
      )}

      {step === 4 && (
        <>
          {example && <p className="cp-note">Testmodus: dit is een voorbeeld zonder AI.</p>}
          {stale && !busy.length && (
            <div className="mr-stale" role="status">
              <span>Je hebt het onderwerp aangepast.</span>
              <button type="button" className="button secondary" onClick={() => void generate(parts.filter((p) => !locked.includes(p)))}>
                <RefreshCw size={14} aria-hidden="true" /> Teksten opnieuw maken
              </button>
            </div>
          )}
          {unwritten.length > 0 && !busy.length && (
            <div className="mr-stale" role="status">
              <span>{unwritten.map((p) => PARTS[p].label).join(", ")}: nog geen tekst.</span>
              <button type="button" className="button secondary" onClick={() => void generate(unwritten)}>
                <Sparkles size={14} aria-hidden="true" /> Laat Mafix schrijven
              </button>
            </div>
          )}
          <ReviewStep
            route={r}
            texts={draft.texts}
            profile={data.profile}
            busy={busy}
            locked={locked}
            shown={shown && parts.includes(shown) ? shown : parts[0]}
            onShow={setShown}
            onText={(part, patch) => {
              change((d) => ({ ...d, texts: { ...d.texts, [part]: { ...EMPTY_TEXTS[part], ...d.texts[part], ...patch } } }));
              later(part);
            }}
            onPhoto={(part, src) => setRoute({ photos: { ...r.photos, [part]: src } }, part)}
            onNew={(part, style) => void generate([part], style)}
          />
        </>
      )}

      {step === 5 && (
        <FinishStep
          route={r}
          texts={draft.texts}
          moments={draft.moments}
          profile={data.profile}
          posts={data.posts}
          locked={locked}
          onMoment={(p, date) => {
            change((d) => ({ ...d, moments: { ...d.moments, [p]: date } }));
            later(p);
          }}
          onEdit={(p) => (setShown(p), show(4))}
          onBack={() => show(4)}
          onNew={() =>
            fromPageStart(() => {
              window.history.replaceState(panelMarks(), "", "/studio");
              onRestart();
            })
          }
          commit={commit}
        />
      )}

      {error && (
        <p className="cp-error" role="alert">
          {error}
        </p>
      )}

      {step < 5 && (
        <div className="pw-nav mr-nav">
          {step > 1 ? (
            <button type="button" className="pw-back" disabled={!!busy.length || photoBusy} onClick={() => go((step - 1) as RouteStep)}>
              <ArrowLeft size={17} aria-hidden="true" /> Terug
            </button>
          ) : (
            <span className="mr-chosen">{parts.length ? parts.length + (parts.length === 1 ? " onderdeel gekozen" : " onderdelen gekozen") : ""}</span>
          )}
          {step === 3 && unwritten.length > 0 ? (
            <button type="button" className="pw-next" disabled={photoBusy} onClick={() => write("ai")}>
              <Sparkles size={17} aria-hidden="true" /> Maak mijn content
            </button>
          ) : (
            <button type="button" className="pw-next" disabled={!!busy.length || photoBusy || (step === 4 && unwritten.length > 0)} onClick={() => go((step + 1) as RouteStep)}>
              {step === 4 ? "Ziet er goed uit" : "Volgende"} <ArrowRight size={17} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
