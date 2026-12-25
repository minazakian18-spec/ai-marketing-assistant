"use client";
import { apiFetch, keepAnswer, lastAnswer } from "@/lib/api-cache";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, ExternalLink, Lightbulb, Plug, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { FacebookLogo, InstagramLogo } from "@/components/brand-logos";
import { isBrowserDemo } from "@/lib/demo";
import { FORMAT_LABEL, interactions, opportunities, rankPosts, trend, weekly, type ChannelInsights, type RankedPost, type SocialInsights, type SocialPlatform } from "@/lib/social-analysis";
import { MafixResult } from "./mafix-result";
import "@/app/social-insights.css";
import { Retry } from "@/components/retry";

// Social media = results. Live numbers from Meta per channel, the best and
// weakest posts with what stands out, growth per week and what to make next;
// every insight has a button to Content Studio. No numbers are invented: in
// test mode, or when a channel cannot be read, the page says so.

const nf = new Intl.NumberFormat("nl-NL");
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("nl-NL", { day: "numeric", month: "short", timeZone: "Europe/Amsterdam" });
const NAME: Record<SocialPlatform, string> = { instagram: "Instagram", facebook: "Facebook" };
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

const INSIGHTS_URL = "/api/social/insights";
export function SocialInsightsDashboard() {
  const [demo, setDemo] = useState<boolean | null>(() => (lastAnswer(INSIGHTS_URL) ? false : null));
  const [data, setData] = useState<SocialInsights | null>(() => lastAnswer<SocialInsights>(INSIGHTS_URL) ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [channel, setChannel] = useState<SocialPlatform | null>(null);

  const load = useCallback(async (fresh = false) => {
    setBusy(true);
    setError("");
    try {
      const r = await apiFetch(INSIGHTS_URL + (fresh ? "?vernieuwen=1" : ""));
      const body = await r.json().catch(() => ({}));
      if (fresh && r.ok) keepAnswer(INSIGHTS_URL, body);
      if (!r.ok) throw new Error(typeof body.error === "string" ? body.error : "De cijfers konden niet worden geladen.");
      setData(body as SocialInsights);
    } catch (e) {
      setError(e instanceof Error ? e.message : "De cijfers konden niet worden geladen.");
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    const d = isBrowserDemo();
    setDemo(d);
    if (!d) void load();
  }, [load]);

  const active: SocialPlatform = channel || (data && data.instagram.state !== "connected" && data.facebook.state === "connected" ? "facebook" : "instagram");

  if (demo)
    return (
      <div className="si">
        <div className="si-empty" role="status">
          <strong>Geen cijfers in de testmodus.</strong>
          <p>Met een echt account en een gekoppeld Instagram-account of Facebook-pagina zie je hier je volgers, je beste en minder goede posts met de reden, je groei per week en wat je hierna het best kunt maken.</p>
        </div>
      </div>
    );

  return (
    <div className="si">
      <div className="si-bar">
        <div className="si-channels" role="tablist" aria-label="Kanaal">
          {(["instagram", "facebook"] as const).map((p) => {
            const Icon = p === "instagram" ? InstagramLogo : FacebookLogo;
            return (
              <button key={p} type="button" role="tab" aria-selected={active === p} className={"si-channel" + (active === p ? " is-on" : "")} onClick={() => setChannel(p)}>
                <Icon size={16} aria-hidden="true" /> {NAME[p]}
              </button>
            );
          })}
        </div>
        <button type="button" className="button secondary small" onClick={() => void load(true)} disabled={busy || demo === null}>
          <RefreshCw size={14} className={busy ? "si-spin" : ""} aria-hidden="true" /> Vernieuwen
        </button>
      </div>
      {error && (
        <p className="si-error" role="alert">
          {error} {!data && <Retry onRetry={() => load()} />}
        </p>
      )}
      {!data && !error ? (
        <div aria-busy="true">
          <p className="sr-only" role="status">
            Cijfers laden…
          </p>
          <div className="ui-skeleton si-skeleton" />
        </div>
      ) : data ? (
        <>
          <Channel key={active} platform={active} c={data[active]} fetchedAt={data.fetchedAt} />
          <MafixResult refreshKey={data.fetchedAt} />
        </>
      ) : null}
    </div>
  );
}

function Channel({ platform, c, fetchedAt }: { platform: SocialPlatform; c: ChannelInsights; fetchedAt: string }) {
  const now = useMemo(() => new Date(fetchedAt), [fetchedAt]);
  const ranked = useMemo(() => rankPosts(c.posts, now), [c.posts, now]);
  const weeks = useMemo(() => weekly(c.posts, now), [c.posts, now]);
  const t = useMemo(() => trend(c.posts, now), [c.posts, now]);
  const chances = useMemo(() => opportunities(c.posts, platform, now), [c.posts, platform, now]);

  if (c.state !== "connected")
    return (
      <div className="si-empty">
        <strong>{c.state === "error" ? NAME[platform] + " gaf nu geen cijfers." : NAME[platform] + " is nog niet gekoppeld."}</strong>
        <p>{c.message || "Koppel het kanaal om je cijfers te zien."}</p>
        <Link className="button secondary" href="/account/integraties">
          <Plug size={15} aria-hidden="true" /> Naar Integraties
        </Link>
      </div>
    );

  const reachPosts = c.posts.filter((p) => p.reach !== undefined);
  const maxWeek = Math.max(1, ...weeks.map((w) => w.interactions));
  return (
    <>
      <p className="si-account">
        {c.account?.name} · bijgewerkt om {new Date(fetchedAt).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}
      </p>
      <div className="si-kpis">
        <Kpi label="Volgers" value={c.account?.followers != null ? nf.format(c.account.followers) : "—"} note={c.account?.followers != null ? "Nu, volgens " + NAME[platform] : "Meta gaf dit aantal niet door"} />
        <Kpi label="Posts (30 dagen)" value={t ? nf.format(t.posts) : "0"} note={t ? `${nf.format(t.previousPosts)} in de 30 dagen ervoor` : "Nog geen posts"} />
        <Kpi
          label="Interactie per post"
          value={t && t.posts ? nf.format(Math.round(t.avg)) : "—"}
          note={t?.change != null ? `${t.change >= 0 ? "+" : ""}${t.change}% t.o.v. de 30 dagen ervoor` : platform === "facebook" ? "Reacties, opmerkingen en delen" : "Likes en reacties"}
          trend={t?.change ?? null}
        />
        <Kpi
          label="Bereik per post"
          value={reachPosts.length ? nf.format(Math.round(reachPosts.reduce((a, p) => a + (p.reach || 0), 0) / reachPosts.length)) : "—"}
          note={reachPosts.length ? `Gemiddelde van ${reachPosts.length} recente posts` : "Vraagt een extra Meta-toestemming (aangevraagd)"}
        />
      </div>

      <section className="si-panel" aria-labelledby="si-growth">
        <div className="si-panel-head">
          <h2 id="si-growth">Groei per week</h2>
          <small>Interactie op posts van die week</small>
        </div>
        {weeks.some((w) => w.posts) ? (
          <ol className="si-weeks">
            {weeks.map((w) => (
              <li key={w.start} title={`${w.posts} posts, ${w.interactions} interacties`}>
                <span className="si-week-track" aria-hidden="true">
                  <span className="si-week-bar" style={{ height: Math.max(3, (w.interactions / maxWeek) * 100) + "%" }} />
                </span>
                <strong>{nf.format(w.interactions)}</strong>
                <small>{fmtDate(w.start)}</small>
                <span className="sr-only">
                  Week van {fmtDate(w.start)}: {w.posts} posts, {w.interactions} interacties.
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="si-muted">Nog geen posts in de laatste 8 weken.</p>
        )}
        <p className="si-muted">Volgersgroei per dag geeft Meta alleen met de extra statistiek-toestemming; tot dan toont Mafix het huidige aantal.</p>
      </section>

      {ranked.best.length ? (
        <div className="si-two">
          <PostList title="Beste posts" icon={<TrendingUp size={16} aria-hidden="true" />} posts={ranked.best} platform={platform} good />
          <PostList title="Minder goed" icon={<TrendingDown size={16} aria-hidden="true" />} posts={ranked.worst} platform={platform} good={false} />
        </div>
      ) : (
        <section className="si-panel">
          <h2>Beste en minder goede posts</h2>
          <p className="si-muted">Mafix vergelijkt posts zodra er minstens 3 zijn die langer dan een dag online staan, binnen de laatste 90 dagen.</p>
        </section>
      )}

      <section className="si-panel" aria-labelledby="si-chances">
        <div className="si-panel-head">
          <h2 id="si-chances">Kansen</h2>
          <small>Op basis van je eigen cijfers</small>
        </div>
        {chances.length ? (
          <ul className="si-chances">
            {chances.map((o) => (
              <li key={o.id}>
                <Lightbulb size={16} aria-hidden="true" />
                <div>
                  <strong>{o.title}</strong>
                  <p>{o.detail}</p>
                </div>
                <Link className="button secondary small" href={o.href}>
                  {o.cta}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="si-muted">Nog geen duidelijke kansen: er zijn te weinig posts of de verschillen zijn klein.</p>
        )}
      </section>
    </>
  );
}

function Kpi({ label, value, note, trend }: { label: string; value: string; note: string; trend?: number | null }) {
  return (
    <section className="si-kpi">
      <span>{label}</span>
      <strong>
        {value}
        {trend != null && trend !== 0 && (trend > 0 ? <ArrowUpRight size={16} className="si-up" aria-label="gestegen" /> : <ArrowDownRight size={16} className="si-down" aria-label="gedaald" />)}
      </strong>
      <small>{note}</small>
    </section>
  );
}

export function makeHref(p: Pick<RankedPost, "format" | "caption">, platform: SocialPlatform, good: boolean) {
  const q = new URLSearchParams({
    type: p.format === "carousel" ? "Carousel" : "Post",
    brief: (good ? "Een vervolg op deze post die goed liep: " : "Een betere versie van deze post, met een sterkere opening: ") + clip(p.caption.replace(/\s+/g, " ").trim(), 400),
    start: "ai",
  });
  if (platform === "facebook") q.set("platform", "facebook");
  return "/studio/maken?" + q;
}

function PostList({ title, icon, posts, platform, good }: { title: string; icon: ReactNode; posts: RankedPost[]; platform: SocialPlatform; good: boolean }) {
  return (
    <section className="si-panel">
      <div className="si-panel-head">
        <h2>
          {icon} {title}
        </h2>
      </div>
      <ol className="si-posts">
        {posts.map((p) => (
          <li key={p.id}>
            <div className="si-post-top">
              {/* eslint-disable-next-line @next/next/no-img-element -- Meta CDN thumbnail of the customer's own post */}
              {p.thumb ? <img src={p.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span className="si-thumb" aria-hidden="true" />}
              <div>
                <strong>{clip(p.caption.replace(/\s+/g, " ").trim(), 80) || "Zonder tekst"}</strong>
                <small>
                  {fmtDate(p.at)} · {FORMAT_LABEL[p.format]} · {nf.format(p.likes)} {platform === "facebook" ? (p.likes === 1 ? "reactie" : "reacties") : p.likes === 1 ? "like" : "likes"} · {nf.format(p.comments)} {p.comments === 1 ? "opmerking" : "opmerkingen"}
                  {p.shares ? ` · ${nf.format(p.shares)} keer gedeeld` : ""}
                  {p.reach !== undefined ? ` · bereik ${nf.format(p.reach)}` : ""}
                </small>
              </div>
            </div>
            <p className="si-vs">{p.vsTypical > 0 ? `${p.vsTypical.toLocaleString("nl-NL", { maximumFractionDigits: 1 })}× je gemiddelde post (${nf.format(interactions(p))} interacties)` : `${nf.format(interactions(p))} interacties`}</p>
            <ul className="si-why" aria-label="Wat opvalt">
              {p.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <div className="si-post-actions">
              {p.permalink && (
                <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="text-link">
                  Bekijk op {NAME[platform]} <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
              <Link className="button secondary small" href={makeHref(p, platform, good)}>
                Maak dit in Content Studio
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
