"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Bookmark, CalendarClock, Check, CircleAlert, Loader2, Plus, Send } from "lucide-react";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { InstagramPublishPanel, PublishButton, usePublishCapabilities } from "@/components/instagram/publish";
import { isSocial, isStory, momentProblems, partProblems, photoFor, platformOf, sortParts, styleFor, type RoutePart, type RouteState, type RouteTexts } from "@/lib/content-route";
import { storyFinal } from "@/lib/story-image";
import type { WriteOptions } from "@/lib/content-route-store";
import type { Post, Profile } from "@/lib/types";
import { PARTS, accentOf } from "./parts";

// Step 5: place now, plan or keep, for everything at once or per part. What
// still misses something is kept as a draft, never placed. Placing always
// asks once more. An e-mail goes on to E-mail, where its receivers are chosen.

type Mode = "nu" | "plan" | "bewaar";
type Result = { state: Mode | "mislukt"; note?: string; id?: string };
const MODES: { id: Mode; label: string; hint: string; icon: typeof Send }[] = [
  { id: "plan", label: "Inplannen", hint: "Jij kiest de momenten", icon: CalendarClock },
  { id: "nu", label: "Nu plaatsen", hint: "Meteen online", icon: Send },
  { id: "bewaar", label: "Bewaren", hint: "Later verder", icon: Bookmark },
];
const day = (d: string) => new Date(d).toLocaleString("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function FinishStep({
  route,
  texts,
  moments,
  profile,
  posts,
  locked,
  onMoment,
  onEdit,
  onBack,
  onNew,
  commit,
}: {
  route: RouteState;
  texts: RouteTexts;
  moments: Partial<Record<RoutePart, string>>;
  profile: Profile;
  posts: Post[];
  locked: RoutePart[];
  onMoment: (p: RoutePart, date: string) => void;
  onEdit: (p: RoutePart) => void;
  onBack: () => void;
  onNew: () => void;
  /** Saves everything; resolves to the record ids, or null when saving failed. */
  commit: (o: WriteOptions, done: boolean) => Promise<RouteState["items"] | null>;
}) {
  const caps = usePublishCapabilities();
  const parts = sortParts(route.parts);
  const social = parts.filter((p) => isSocial(p) && !locked.includes(p));
  const [mode, setMode] = useState<Mode>("plan");
  const [own, setOwn] = useState<Partial<Record<RoutePart, Mode>>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [ask, setAsk] = useState(false);
  const [results, setResults] = useState<Partial<Record<RoutePart, Result>> | null>(null);

  const problemsOf = (p: RoutePart) => partProblems(p, texts, photoFor(route, p));
  const capOf = (p: RoutePart) => caps?.[platformOf(p)];
  /** What will happen with a part: its own choice or the one for all, unless it is not ready. */
  function planOf(p: RoutePart): { mode: Mode; why?: string } {
    const want = own[p] || mode;
    if (want === "bewaar") return { mode: want };
    const open = problemsOf(p);
    if (open.length) return { mode: "bewaar", why: open[0] };
    if (want === "nu" && !capOf(p)?.ready) return { mode: "bewaar", why: capOf(p)?.message || "Koppeling laden…" };
    return { mode: want };
  }
  const plans = Object.fromEntries(social.map((p) => [p, planOf(p)])) as Partial<Record<RoutePart, { mode: Mode; why?: string }>>;
  const count = (m: Mode) => social.filter((p) => plans[p]!.mode === m).length;
  const now = count("nu");
  const planned = count("plan");
  const label = now && planned ? "Plaatsen en inplannen" : now ? "Nu plaatsen" : planned ? "Inplannen" : "Bewaren";

  function start() {
    setError("");
    for (const p of social)
      if (plans[p]!.mode === "plan") {
        const m = momentProblems(moments[p] || "");
        if (m.length) return setError(PARTS[p].label + ": " + m[0]);
      }
    if (now) setAsk(true);
    else void finish();
  }

  async function finish() {
    setAsk(false);
    setBusy("Opslaan…");
    setError("");
    try {
      const media: WriteOptions["media"] = {};
      for (const p of social) {
        const photo = photoFor(route, p);
        const text = isStory(p) ? texts[p]?.text || "" : "";
        if (isStory(p) && (photo || text.trim())) media[p] = await storyFinal({ photo, text, style: styleFor(route, p), accent: accentOf(profile) });
      }
      const status: WriteOptions["status"] = {};
      for (const p of social) status[p] = plans[p]!.mode === "nu" ? "approved" : plans[p]!.mode === "plan" ? "scheduled" : "draft";
      const ids = await commit({ status, media }, now + planned > 0);
      if (!ids) throw new Error("Opslaan is niet gelukt. Er is niets geplaatst of ingepland; probeer het opnieuw.");
      const out: Partial<Record<RoutePart, Result>> = {};
      for (const p of parts) {
        if (!locked.includes(p)) out[p] = { state: plans[p]?.mode || "bewaar", note: plans[p]?.why, id: ids[p] };
      }
      for (const p of social.filter((x) => plans[x]!.mode === "nu")) {
        setBusy(PARTS[p].label + " plaatsen…");
        const r = await fetch("/api/social/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ postId: ids[p], confirm: true, platforms: [platformOf(p)] }) }).catch(() => null);
        const d = await r?.json().catch(() => ({}));
        if (!r?.ok || d?.status === "failed") out[p] = { state: "mislukt", note: d?.error || "Plaatsen is niet gelukt. Er is niets geplaatst.", id: ids[p] };
      }
      if (now) window.dispatchEvent(new Event("mafix:workspace-reload"));
      setResults(out);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dat is niet gelukt. Probeer het opnieuw.");
    } finally {
      setBusy("");
    }
  }

  if (results) {
    const list = Object.entries(results) as [RoutePart, Result][];
    const failed = list.some(([, r]) => r.state === "mislukt");
    const some = (s: Result["state"]) => list.some(([, r]) => r.state === s);
    return (
      <section className="mr-done" aria-labelledby="mr-done-title">
        <span className={"mr-done-icon" + (failed ? " is-warn" : "")} aria-hidden="true">
          {failed ? <CircleAlert size={26} /> : <Check size={26} />}
        </span>
        <h2 id="mr-done-title">{failed ? "Niet alles is geplaatst" : some("nu") ? "Het staat online" : some("plan") ? "Het staat in je kalender" : "Bewaard"}</h2>
        <ul className="mr-rows">
          {list.map(([p, r]) => {
            const P = PARTS[p];
            const post = posts.find((x) => x.id === r.id);
            return (
              <li key={p} className="mr-row">
                <span className={"st2-channel-icon is-" + P.tone}>
                  <P.icon size={16} aria-hidden="true" />
                </span>
                <div className="mr-row-main">
                  <strong>{P.label}</strong>
                  <span>
                    {r.state === "nu" ? "Geplaatst" : r.state === "plan" ? "Ingepland op " + day(moments[p]!) : r.state === "mislukt" ? r.note : p === "email" ? "Kies nog wie hem krijgt" : r.note ? "Bewaard als concept. " + r.note : "Bewaard als concept"}
                  </span>
                </div>
                {p === "email" && r.id && (
                  <Link href={"/email?tab=assist&campaign=" + r.id} className="button primary">
                    Verder <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                )}
                {r.state === "mislukt" && post && <PublishButton post={post} capability={null} choose={false} />}
              </li>
            );
          })}
        </ul>
        {some("plan") && list.some(([p, r]) => r.state === "plan" && platformOf(p) === "instagram") && <InstagramPublishPanel capability={caps?.instagram ?? null} />}
        <div className="mr-done-links">
          <Link href="/studio?tab=alles" className="button secondary">
            Mijn content
          </Link>
          {some("plan") && (
            <Link href="/calendar" className="button secondary">
              Kalender
            </Link>
          )}
          <button type="button" className="button primary" onClick={onNew}>
            <Plus size={15} aria-hidden="true" /> Nog iets maken
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      {social.length > 0 && (
        <div className="mr-modes" role="radiogroup" aria-label="Wat wil je ermee doen?">
          {MODES.map((m) => (
            <button key={m.id} type="button" role="radio" aria-checked={mode === m.id && !Object.keys(own).length} className="mr-mode" disabled={!!busy} onClick={() => (setMode(m.id), setOwn({}), setError(""))}>
              <m.icon size={20} aria-hidden="true" />
              <strong>{m.label}</strong>
              <span>{m.hint}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="mr-rows">
        {parts.map((p) => {
          const P = PARTS[p];
          const plan = plans[p];
          const open = locked.includes(p) ? [] : problemsOf(p);
          return (
            <li key={p} className="mr-row">
              <span className={"st2-channel-icon is-" + P.tone}>
                <P.icon size={16} aria-hidden="true" />
              </span>
              <div className="mr-row-main">
                <strong>{P.label}</strong>
                {locked.includes(p) ? (
                  <span>Staat al online</span>
                ) : open.length ? (
                  <span className="is-open">
                    {open[0]}{" "}
                    <button type="button" className="mr-link" onClick={() => onEdit(p)}>
                      Aanvullen
                    </button>
                  </span>
                ) : p === "email" ? (
                  <span>Klaar. Hierna kies je wie hem krijgt.</span>
                ) : p === "copy" ? (
                  <span>Wordt bewaard bij Mijn content</span>
                ) : plan?.why ? (
                  <span className="is-open">{plan.why}</span>
                ) : (
                  <span>{plan?.mode === "nu" ? "Gaat meteen online" : plan?.mode === "plan" ? "Gaat in je kalender" : "Wordt bewaard als concept"}</span>
                )}
              </div>
              {plan && !open.length && (
                <div className="mr-row-set">
                  {(own[p] || mode) === "plan" && <input type="datetime-local" aria-label={"Moment voor " + P.label} value={moments[p] || ""} disabled={!!busy} onChange={(e) => onMoment(p, e.target.value)} />}
                  {social.length > 1 && (
                    <select aria-label={"Keuze voor " + P.label} value={own[p] || mode} disabled={!!busy} onChange={(e) => setOwn({ ...own, [p]: e.target.value as Mode })}>
                      {MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p className="cp-error" role="alert">
          {error}
        </p>
      )}
      <div className="pw-nav mr-nav">
        <button type="button" className="pw-back" disabled={!!busy} onClick={onBack}>
          <ArrowLeft size={17} aria-hidden="true" /> Terug
        </button>
        <button type="button" className="pw-next" disabled={!!busy} onClick={start}>
          {busy ? <Loader2 size={17} className="seo-spin" aria-hidden="true" /> : <Check size={17} aria-hidden="true" />} {busy || label}
        </button>
      </div>
      <ConfirmDialog open={ask} onClose={() => setAsk(false)} title="Nu plaatsen?" confirmLabel="Plaatsen" onConfirm={() => void finish()}>
        {"Dit komt meteen online: " +
          social
            .filter((p) => plans[p]!.mode === "nu")
            .map((p) => PARTS[p].label + (capOf(p)?.account ? " (" + capOf(p)!.account + ")" : ""))
            .join(", ") +
          ". Aanpassen of verwijderen doe je daarna in Instagram of Facebook zelf."}
      </ConfirmDialog>
    </>
  );
}
