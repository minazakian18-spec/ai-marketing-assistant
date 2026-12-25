"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { CardTable } from "@/components/mobile/card-table";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  Clock,
  Gauge,
  History,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  Loader2,
  Megaphone,
  Plug,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PageLayout } from "@/components/page-layout";
import { Mavi } from "@/components/mavi";
import { useWorkspace } from "@/components/workspace-provider";
import { completion } from "@/lib/brand-strategy";
import { isBrowserDemo } from "@/lib/demo";
import { GoogleAdsConnect } from "./google-ads-connect";
import { AdsAnalysis, type AdsAdvice } from "./ads-analysis";
import { AdsIdeas } from "./ads-ideas";
import { adsOptimizations } from "@/lib/ads-optimizations";
import { ColumnChart, type Point } from "./ads-chart";
import {
  ADS_BASE,
  CAMPAIGN_STATUS,
  CAMPAIGN_TYPE,
  PeriodPicker,
  adsState,
  awaitingApproval,
  monthName,
  period,
  ratio,
  shortDate,
  useAdsReport,
  useAdsStatus,
  type AdsReport,
  type AdsState,
  type Period,
} from "./ads-data";
import "@/app/ads-module.css";
import { Retry } from "@/components/retry";

// Google Ads as one module with four tabs: Overzicht (with Historie behind a
// link), Advertentie-ideeën, Campagnes and Optimalisaties. Numbers come from
// Google Ads itself (read-only; Mafix never creates or changes campaigns or
// spends money). Without a working connection every tab that needs numbers
// shows a plain empty state; Advertentie-ideeën works from the Brand Hub.

type Tab = "overview" | "campaigns" | "ideas" | "analysis" | "history";
const TABS: [Tab, string, typeof LayoutDashboard][] = [
  ["overview", "Overzicht", LayoutDashboard],
  ["ideas", "Advertentie-ideeën", Lightbulb],
  ["campaigns", "Campagnes", Megaphone],
  ["analysis", "Optimalisaties", Gauge],
];

export function AdsModule() {
  return (
    <Suspense fallback={<p className="ads-loading">Google Ads laden…</p>}>
      <Module />
    </Suspense>
  );
}

function Module() {
  const params = useSearchParams();
  const raw = params.get("tab");
  // Historie is reached from Overzicht (?tab=history) and keeps Overzicht marked.
  const tab: Tab = raw === "history" || TABS.some(([k]) => k === raw) ? (raw as Tab) : "overview";
  const shown: Tab = tab === "history" ? "overview" : tab;
  const [demo, setDemo] = useState<boolean | null>(null);
  useEffect(() => setDemo(isBrowserDemo()), []);
  const { status, error: statusError, reload: reloadStatus } = useAdsStatus(demo);
  const state = adsState(demo, status);
  const connected = state === "connected";

  // One period for Overzicht, Campagnes and Analyse; Historie looks further back.
  const [main, setMain] = useState<Period>(() => period("30"));
  const [hist, setHist] = useState<Period>(() => period("12m"));
  const mainReport = useAdsReport(main.range, connected && (tab === "overview" || tab === "campaigns" || tab === "analysis"));
  const histReport = useAdsReport(hist.range, connected && tab === "history");
  // Analyses per period, kept while the page is open.
  const [advice, setAdvice] = useState<Record<string, AdsAdvice>>({});

  return (
    <PageLayout
      title="Google Ads"
      subtitle="Je campagnes en resultaten in één oogopslag, met voorstellen van Mafix die jij goedkeurt."
      className="ads adx"
      actions={
        tab !== "ideas" ? (
          <Link href="/ads?tab=ideas" className="button primary">
            <Mavi size={15} /> Nieuwe advertentie-ideeën
          </Link>
        ) : null
      }
    >
      <nav className="ws-tabs" aria-label="Google Ads onderdelen">
        {TABS.map(([key, label, Icon]) => (
          <Link key={key} href={"/ads?tab=" + key} aria-current={shown === key ? "page" : undefined} scroll={false}>
            <Icon size={16} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </nav>
      {statusError && (
        <p role="alert" className="ads-connect-error">
          {statusError}{" "}
          <button type="button" className="rvl-link mb-only" onClick={() => void reloadStatus()}>
            Opnieuw proberen
          </button>
          <Retry onRetry={reloadStatus} />
        </p>
      )}
      <div className={"workspace-tab-enter" + (statusError && !status && tab !== "ideas" ? " mb-only" : "")} key={tab}>
        {tab === "overview" && (connected ? <Overview data={mainReport} period={main} setPeriod={setMain} /> : <Connect state={state} onLinked={reloadStatus} />)}
        {tab === "overview" && connected && (
          <p className="adx-history-link">
            <Link href="/ads?tab=history" scroll={false}>
              <History size={14} aria-hidden="true" /> Resultaten door de tijd bekijken (historie)
            </Link>
          </p>
        )}
        {tab === "overview" && connected && <ConnectionCard onLinked={reloadStatus} />}
        {tab === "history" && (
          <p className="adx-history-link">
            <Link href="/ads" scroll={false}>
              ← Terug naar het overzicht
            </Link>
          </p>
        )}
        {tab === "campaigns" && (connected ? <Campaigns data={mainReport} period={main} setPeriod={setMain} /> : <Empty state={state} what="je campagnes met status en resultaten" />)}
        {tab === "ideas" && <AdsIdeas />}
        {tab === "analysis" &&
          (connected ? (
            <Analysis data={mainReport} period={main} setPeriod={setMain} advice={advice[main.range.from + main.range.to] || null} onAdvice={(a) => setAdvice((m) => ({ ...m, [main.range.from + main.range.to]: a }))} />
          ) : (
            <Empty state={state} what="wat werkt, wat niet en waarom, met concrete verbeteringen en budgetadvies" />
          ))}
        {tab === "history" && (connected ? <HistoryTab data={histReport} period={hist} setPeriod={setHist} /> : <Empty state={state} what="je resultaten door de tijd, met grafieken en een periodekiezer" />)}
      </div>
    </PageLayout>
  );
}

export type Data = ReturnType<typeof useAdsReport>;
const money = (r: AdsReport) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: r.account.currency || "EUR" });
const num = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("nl-NL", { notation: "compact", maximumFractionDigits: 1 });
const pointLabel = (r: AdsReport, start: string) => (r.unit === "month" ? monthName(start) : r.unit === "week" ? "Week van " + shortDate(start) : shortDate(start));

/** Empty, waiting, error and loading states around a report. */
function ReportGate({ data, children }: { data: Data; children: (r: AdsReport) => React.ReactNode }) {
  if (data.error && awaitingApproval(data.error)) return <Empty state="approval" what="" />;
  if (data.error)
    return (
      <section className="ads-card adx-empty is-error" role="alert">
        <AlertTriangle size={20} aria-hidden="true" />
        <h2>De cijfers konden niet worden geladen</h2>
        <p>{data.error}</p>
        <button type="button" className="button secondary" onClick={() => void data.reload()}>
          <RefreshCw size={14} aria-hidden="true" /> Opnieuw proberen
        </button>
      </section>
    );
  if (!data.report) return <Skeleton />;
  return <>{children(data.report)}</>;
}

function Skeleton() {
  return (
    <div className="adx-skel" role="status" aria-label="Cijfers ophalen uit Google Ads">
      <div className="adx-skel-kpis">
        {[0, 1, 2, 3].map((i) => (
          <span key={i}>
            <i />
            <b />
          </span>
        ))}
      </div>
      <div className="adx-skel-chart" />
      <span className="sr-only">Cijfers ophalen uit Google Ads…</span>
    </div>
  );
}

function Head({ title, text, period, setPeriod, data, children }: { title: string; text: React.ReactNode; period: Period; setPeriod: (p: Period) => void; data: Data; children?: React.ReactNode }) {
  return (
    <div className="ads-section-head adx-head">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="ads-head-actions">
        {children}
        <PeriodPicker value={period} onChange={setPeriod} disabled={data.loading} />
        <button type="button" className="button secondary" disabled={data.loading} onClick={() => void data.reload()} aria-label="Cijfers vernieuwen">
          <RefreshCw size={14} aria-hidden="true" className={data.loading ? "int-spin" : ""} />
        </button>
      </div>
    </div>
  );
}

const periodText = (r: AdsReport) => `${r.account.name || "Google Ads"} · ${shortDate(r.period.from)} t/m ${shortDate(r.period.to)}, vergeleken met de ${r.period.days} dagen ervoor. Bron: Google Ads.`;

function Kpis({ r }: { r: AdsReport }) {
  const m = money(r);
  const c = r.current;
  const p = r.previous;
  const kpis: { label: string; now: number; before: number; fmt: (v: number) => string; lowerIsBetter?: boolean; empty?: boolean }[] = [
    { label: "Uitgaven", now: c.cost, before: p.cost, fmt: m.format },
    { label: "Klikken", now: c.clicks, before: p.clicks, fmt: whole.format },
    { label: "Conversies", now: c.conversions, before: p.conversions, fmt: num.format },
    { label: "Kosten per resultaat", now: ratio(c.cost, c.conversions), before: ratio(p.cost, p.conversions), fmt: m.format, lowerIsBetter: true, empty: !c.conversions },
  ];
  return (
    <>
      <div className="ads-kpis ads-kpis-live adx-kpis">
        {kpis.map((k) => {
          const pct = k.before && !k.empty ? Math.round(((k.now - k.before) / k.before) * 100) : null;
          const good = pct === null || pct === 0 ? null : k.lowerIsBetter ? pct < 0 : pct > 0;
          return (
            <div key={k.label}>
              <span>{k.label}</span>
              <strong>{k.empty ? "—" : k.fmt(k.now)}</strong>
              <em className={good === null ? "" : good ? "is-good" : "is-bad"}>
                {k.empty ? "nog geen conversies" : pct === null ? "geen vorige periode" : `${pct > 0 ? "+" : ""}${pct}% t.o.v. vorige periode`}
              </em>
            </div>
          );
        })}
      </div>
      <p className="adx-sub">
        CTR {num.format(ratio(c.clicks, c.impressions) * 100)}% · gem. CPC {c.clicks ? m.format(c.cost / c.clicks) : "—"} · {whole.format(c.impressions)} vertoningen
        {c.value ? ` · conversiewaarde ${m.format(c.value)}` : ""}
      </p>
    </>
  );
}

/** Plain facts from the numbers (no AI): what stands out at a glance. */
function facts(r: AdsReport) {
  const m = money(r);
  const out: { tone: "good" | "warn" | "info"; text: string }[] = [];
  const active = r.campaigns.filter((x) => x.cost > 0);
  const waste = active.filter((x) => x.conversions === 0 && x.cost >= Math.max(10, r.current.cost * 0.1)).sort((a, b) => b.cost - a.cost);
  if (waste[0]) out.push({ tone: "warn", text: `${waste[0].name} kostte ${m.format(waste[0].cost)} zonder conversies.` });
  const converting = active.filter((x) => x.conversions > 0).sort((a, b) => a.cost / a.conversions - b.cost / b.conversions);
  if (converting.length > 1) out.push({ tone: "good", text: `${converting[0].name} levert de goedkoopste resultaten: ${m.format(converting[0].cost / converting[0].conversions)} per conversie.` });
  const ctr = ratio(r.current.clicks, r.current.impressions);
  const ctrBefore = ratio(r.previous.clicks, r.previous.impressions);
  if (ctrBefore && Math.abs(ctr - ctrBefore) / ctrBefore >= 0.15)
    out.push({ tone: ctr > ctrBefore ? "good" : "warn", text: `De klikratio is ${ctr > ctrBefore ? "gestegen" : "gedaald"} van ${num.format(ctrBefore * 100)}% naar ${num.format(ctr * 100)}%.` });
  if (!r.current.conversions && r.current.cost > 0) out.push({ tone: "info", text: "Er zijn geen conversies gemeten. Controleer of conversiemeting in Google Ads aanstaat; zonder meting kan niemand zien wat werkt." });
  return out.slice(0, 3);
}

export function Overview({ data, period, setPeriod }: { data: Data; period: Period; setPeriod: (p: Period) => void }) {
  return (
    <section className="ads-card" aria-labelledby="adx-overview">
      <ReportGate data={data}>
        {(r) => {
          const m = money(r);
          const noSpend = r.current.cost === 0 && r.current.impressions === 0;
          const top = [...r.campaigns].sort((a, b) => b.cost - a.cost).slice(0, 5);
          const f = facts(r);
          const points: Point[] = r.weeks.map((w) => ({ key: w.week, label: pointLabel(r, w.week), value: w.cost }));
          return (
            <>
              <Head title="Overzicht" text={periodText(r)} period={period} setPeriod={setPeriod} data={data} />
              {noSpend && <p className="ads-connect-note">In deze periode liep er geen advertentie. Kies een andere periode of bekijk de ideeën van Mafix.</p>}
              <Kpis r={r} />
              <div className="adx-grid">
                <div className="adx-panel">
                  <h3>Uitgaven per {r.unit === "date" ? "dag" : r.unit === "month" ? "maand" : "week"}</h3>
                  {points.length ? <ColumnChart points={points} format={m.format} axisFormat={(v) => "€" + compact.format(v)} height={200} label="Uitgaven door de tijd" /> : <p className="adx-muted">Nog geen gegevens in deze periode.</p>}
                  <Link className="rvl-link" href="/ads?tab=history">
                    Meer in Historie <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
                <div className="adx-panel">
                  <h3>Wat valt op</h3>
                  {f.length ? (
                    <ul className="adx-facts">
                      {f.map((x) => (
                        <li key={x.text} className={"is-" + x.tone}>
                          {x.tone === "warn" ? <AlertTriangle size={14} aria-hidden="true" /> : x.tone === "good" ? <Check size={14} aria-hidden="true" /> : <Lightbulb size={14} aria-hidden="true" />}
                          <span>{x.text}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="adx-muted">Niets bijzonders in deze periode.</p>
                  )}
                  <Link className="button secondary" href="/ads?tab=analysis">
                    <Sparkles size={14} aria-hidden="true" /> Laat Mafix analyseren
                  </Link>
                </div>
              </div>
              {top.length > 0 && (
                <div className="adx-panel">
                  <div className="adx-panel-head">
                    <h3>Campagnes</h3>
                    <Link className="rvl-link" href="/ads?tab=campaigns">
                      Alle {r.campaigns.length} campagnes <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                  <ul className="adx-top">
                    {top.map((x) => (
                      <li key={x.id}>
                        <StatusPill status={x.status} />
                        <strong>{x.name}</strong>
                        <span>{m.format(x.cost)}</span>
                        <span>{num.format(x.conversions)} conv.</span>
                        <span className="adx-share" aria-hidden="true">
                          <i style={{ width: Math.round(ratio(x.cost, r.current.cost) * 100) + "%" }} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          );
        }}
      </ReportGate>
    </section>
  );
}

function StatusPill({ status }: { status: string }) {
  return <span className={"adx-status is-" + status.toLowerCase()}>{CAMPAIGN_STATUS[status] || status}</span>;
}

type Sort = "cost" | "conversions" | "cpa" | "clicks";
export function Campaigns({ data, period, setPeriod }: { data: Data; period: Period; setPeriod: (p: Period) => void }) {
  const [filter, setFilter] = useState<"all" | "ENABLED" | "PAUSED">("all");
  const [sort, setSort] = useState<Sort>("cost");
  const [allTerms, setAllTerms] = useState(false);
  return (
    <section className="ads-card" aria-labelledby="adx-campaigns">
      <ReportGate data={data}>
        {(r) => {
          const m = money(r);
          const count = (s: string) => r.campaigns.filter((x) => x.status === s).length;
          const list = r.campaigns
            .filter((x) => filter === "all" || x.status === filter)
            .sort((a, b) =>
              sort === "cost" ? b.cost - a.cost : sort === "conversions" ? b.conversions - a.conversions : sort === "clicks" ? b.clicks - a.clicks : (a.conversions ? a.cost / a.conversions : Infinity) - (b.conversions ? b.cost / b.conversions : Infinity),
            );
          const terms = allTerms ? r.searchTerms : r.searchTerms.slice(0, 10);
          return (
            <>
              <Head title="Campagnes" text={periodText(r)} period={period} setPeriod={setPeriod} data={data} />
              <div className="adx-toolbar">
                <div className="rvr-seg adx-seg" role="radiogroup" aria-label="Status">
                  {(
                    [
                      ["all", "Alle", r.campaigns.length],
                      ["ENABLED", "Actief", count("ENABLED")],
                      ["PAUSED", "Gepauzeerd", count("PAUSED")],
                    ] as const
                  ).map(([id, label, n]) => (
                    <button key={id} type="button" role="radio" aria-checked={filter === id} onClick={() => setFilter(id)}>
                      {label} <span className="cal-count">{n}</span>
                    </button>
                  ))}
                </div>
                <label className="adx-sort">
                  <span>Sorteer op</span>
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                    <option value="cost">Uitgaven</option>
                    <option value="conversions">Conversies</option>
                    <option value="cpa">Kosten per conversie</option>
                    <option value="clicks">Klikken</option>
                  </select>
                </label>
              </div>
              {list.length ? (
                <div className="ads-table-scroll">
                  <CardTable className="ads-live-table adx-table">
                    <thead>
                      <tr>
                        <th scope="col">Campagne</th>
                        <th scope="col">Status</th>
                        <th scope="col">Uitgaven</th>
                        <th scope="col">Klikken</th>
                        <th scope="col">CTR</th>
                        <th scope="col">Gem. CPC</th>
                        <th scope="col">Conversies</th>
                        <th scope="col">Kosten/conv.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((x) => (
                        <tr key={x.id}>
                          <th scope="row">
                            {x.name}
                            <small>
                              {CAMPAIGN_TYPE[x.type] || x.type}
                              {x.dailyBudget ? ` · budget ${m.format(x.dailyBudget)}/dag` : ""}
                            </small>
                          </th>
                          <td>
                            <StatusPill status={x.status} />
                          </td>
                          <td>{m.format(x.cost)}</td>
                          <td>{whole.format(x.clicks)}</td>
                          <td>{x.impressions ? num.format((x.clicks / x.impressions) * 100) + "%" : "—"}</td>
                          <td>{x.clicks ? m.format(x.cost / x.clicks) : "—"}</td>
                          <td>{num.format(x.conversions)}</td>
                          <td className={x.cost > 0 && !x.conversions ? "is-warn" : ""}>{x.conversions ? m.format(x.cost / x.conversions) : x.cost > 0 ? "geen conversies" : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </CardTable>
                </div>
              ) : (
                <p className="adx-muted">Geen campagnes met deze status in deze periode.</p>
              )}
              {r.searchTerms.length > 0 && (
                <div className="adx-panel">
                  <div className="adx-panel-head">
                    <h3>Waar mensen op zochten</h3>
                    <span className="adx-muted">Zoektermen die tot klikken leidden</span>
                  </div>
                  <div className="ads-table-scroll">
                    <CardTable className="ads-live-table adx-table">
                      <thead>
                        <tr>
                          <th scope="col">Zoekterm</th>
                          <th scope="col">Klikken</th>
                          <th scope="col">Uitgaven</th>
                          <th scope="col">Conversies</th>
                        </tr>
                      </thead>
                      <tbody>
                        {terms.map((t) => (
                          <tr key={t.term}>
                            <th scope="row">{t.term}</th>
                            <td>{whole.format(t.clicks)}</td>
                            <td>{m.format(t.cost)}</td>
                            <td>{num.format(t.conversions)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </CardTable>
                  </div>
                  {r.searchTerms.length > 10 && (
                    <button type="button" className="rvl-link" onClick={() => setAllTerms(!allTerms)}>
                      {allTerms ? "Minder tonen" : `Alle ${r.searchTerms.length} zoektermen`}
                    </button>
                  )}
                </div>
              )}
            </>
          );
        }}
      </ReportGate>
    </section>
  );
}

export function Analysis({ data, period, setPeriod, advice, onAdvice }: { data: Data; period: Period; setPeriod: (p: Period) => void; advice: AdsAdvice | null; onAdvice: (a: AdsAdvice) => void }) {
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  async function ask() {
    setThinking(true);
    setError("");
    const r = await fetch(ADS_BASE + "advice", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(period.range) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setThinking(false);
    if (!r?.ok) return setError(d.error || "Mafix kon nu geen analyse maken. Probeer het later opnieuw.");
    onAdvice(d.advice);
  }
  return (
    <section className="ads-card ads-advice" aria-labelledby="adx-analysis">
      <ReportGate data={data}>
        {(r) => (
          <>
            <Head
              title="Optimalisaties"
              text="Vaste controles op je eigen Google Ads-cijfers van deze periode. Per punt zie je waar het over gaat, op welke cijfers het is gebaseerd, waarom het telt, wat je kunt doen en wat Mafix niet kan zien. Mafix wijzigt niets in Google Ads."
              period={period}
              setPeriod={setPeriod}
              data={data}
            />
            <OptimizationList r={r} />
            {!advice && (
              <div className="adx-empty is-inline">
                <Sparkles size={20} aria-hidden="true" />
                <h3>Diepere analyse van {shortDate(r.period.from)} t/m {shortDate(r.period.to)}</h3>
                <p>Optioneel: Mafix bekijkt je cijfers en Brand Hub als een Google Ads-specialist, met budgetadvies. Een analyse kost 1 credit.</p>
                <button type="button" className="button primary" disabled={thinking} onClick={() => void ask()}>
                  {thinking ? <Loader2 size={15} className="int-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
                  {thinking ? "Mafix analyseert je account…" : "Analyseer met Mafix"}
                </button>
              </div>
            )}
            {error && (
              <p role="alert" className="ads-connect-error">
                {error}
              </p>
            )}
            {advice && (
              <>
                <AdsAnalysis advice={advice} currency={r.account.currency} />
                <button type="button" className="button secondary adx-again" disabled={thinking} onClick={() => void ask()}>
                  {thinking ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />} Opnieuw analyseren
                </button>
              </>
            )}
          </>
        )}
      </ReportGate>
    </section>
  );
}

/** Deterministic checks on this period's numbers (src/lib/ads-optimizations.ts). */
function OptimizationList({ r }: { r: AdsReport }) {
  const items = adsOptimizations(r, r.account.currency || "EUR");
  if (!items.length)
    return (
      <p className="adx-opt-none">
        <Check size={16} aria-hidden="true" /> Geen duidelijke verbeterpunten gevonden in deze periode. Mafix kijkt naar campagnes zonder conversies, lage klikratio, duurder geworden conversies en zoektermen zonder resultaat.
      </p>
    );
  return (
    <ol className="adx-opts">
      {items.map((o) => (
        <li key={o.id} className={"adx-opt is-" + o.level}>
          <h3>{o.title}</h3>
          <dl>
            <dt>Databasis</dt>
            <dd>{o.basis}</dd>
            <dt>Waarom</dt>
            <dd>{o.why}</dd>
            <dt>Wat je kunt doen</dt>
            <dd>{o.action}</dd>
            <dt>Beperking</dt>
            <dd>{o.limitation}</dd>
          </dl>
        </li>
      ))}
    </ol>
  );
}

type Metric = "cost" | "clicks" | "conversions" | "cpa" | "ctr";
const METRICS: { id: Metric; label: string }[] = [
  { id: "cost", label: "Uitgaven" },
  { id: "clicks", label: "Klikken" },
  { id: "conversions", label: "Conversies" },
  { id: "cpa", label: "Kosten per conversie" },
  { id: "ctr", label: "CTR" },
];

export function HistoryTab({ data, period, setPeriod }: { data: Data; period: Period; setPeriod: (p: Period) => void }) {
  const [metric, setMetric] = useState<Metric>("cost");
  const [table, setTable] = useState(false);
  return (
    <section className="ads-card" aria-labelledby="adx-history">
      <ReportGate data={data}>
        {(r) => {
          const m = money(r);
          const value = (w: AdsReport["weeks"][number]) =>
            metric === "cost" ? w.cost : metric === "clicks" ? w.clicks : metric === "conversions" ? w.conversions : metric === "cpa" ? ratio(w.cost, w.conversions) : ratio(w.clicks, w.impressions) * 100;
          const fmt = metric === "cost" || metric === "cpa" ? m.format : metric === "ctr" ? (v: number) => num.format(v) + "%" : num.format;
          const axis = metric === "cost" || metric === "cpa" ? (v: number) => "€" + compact.format(v) : metric === "ctr" ? (v: number) => num.format(v) + "%" : compact.format;
          const points: Point[] = r.weeks.map((w) => ({ key: w.week, label: pointLabel(r, w.week), value: value(w) }));
          const label = METRICS.find((x) => x.id === metric)!.label;
          const unit = r.unit === "date" ? "dag" : r.unit === "month" ? "maand" : "week";
          const withValue = points.filter((p) => p.value > 0);
          const best = withValue.length ? (metric === "cpa" ? withValue.reduce((a, b) => (b.value < a.value ? b : a)) : withValue.reduce((a, b) => (b.value > a.value ? b : a))) : null;
          const c = r.current;
          const total = metric === "cost" ? m.format(c.cost) : metric === "clicks" ? whole.format(c.clicks) : metric === "conversions" ? num.format(c.conversions) : metric === "cpa" ? (c.conversions ? m.format(c.cost / c.conversions) : "—") : num.format(ratio(c.clicks, c.impressions) * 100) + "%";
          return (
            <>
              <Head title="Historie" text={`Je resultaten per ${unit}, ${shortDate(r.period.from)} t/m ${shortDate(r.period.to)}. Bron: Google Ads.`} period={period} setPeriod={setPeriod} data={data} />
              <div className="adx-toolbar">
                <div className="rvr-seg adx-seg" role="radiogroup" aria-label="Wat wil je zien?">
                  {METRICS.map((x) => (
                    <button key={x.id} type="button" role="radio" aria-checked={metric === x.id} onClick={() => setMetric(x.id)}>
                      {x.label}
                    </button>
                  ))}
                </div>
              </div>
              <dl className="adx-summary">
                <div>
                  <dt>{metric === "cpa" || metric === "ctr" ? "Over de hele periode" : "Totaal"}</dt>
                  <dd>{total}</dd>
                </div>
                <div>
                  <dt>{metric === "cpa" ? `Goedkoopste ${unit}` : `Beste ${unit}`}</dt>
                  <dd>{best ? `${fmt(best.value)}` : "—"}</dd>
                  {best && <small>{best.label}</small>}
                </div>
                <div>
                  <dt>Vorige periode</dt>
                  <dd>
                    {metric === "cost"
                      ? m.format(r.previous.cost)
                      : metric === "clicks"
                        ? whole.format(r.previous.clicks)
                        : metric === "conversions"
                          ? num.format(r.previous.conversions)
                          : metric === "cpa"
                            ? r.previous.conversions
                              ? m.format(r.previous.cost / r.previous.conversions)
                              : "—"
                            : num.format(ratio(r.previous.clicks, r.previous.impressions) * 100) + "%"}
                  </dd>
                </div>
              </dl>
              <div className="adx-panel">
                <div className="adx-panel-head">
                  <h3>
                    {label} per {unit}
                  </h3>
                  <button type="button" className="rvl-link" aria-expanded={table} onClick={() => setTable(!table)}>
                    {table ? "Toon grafiek" : "Toon als tabel"}
                  </button>
                </div>
                {!points.length ? (
                  <p className="adx-muted">Geen gegevens in deze periode.</p>
                ) : table ? (
                  <div className="ads-table-scroll">
                    <CardTable className="ads-live-table adx-table">
                      <thead>
                        <tr>
                          <th scope="col">Periode</th>
                          <th scope="col">Uitgaven</th>
                          <th scope="col">Klikken</th>
                          <th scope="col">CTR</th>
                          <th scope="col">Conversies</th>
                          <th scope="col">Kosten/conv.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.weeks.map((w) => (
                          <tr key={w.week}>
                            <th scope="row">{pointLabel(r, w.week)}</th>
                            <td>{m.format(w.cost)}</td>
                            <td>{whole.format(w.clicks)}</td>
                            <td>{w.impressions ? num.format((w.clicks / w.impressions) * 100) + "%" : "—"}</td>
                            <td>{num.format(w.conversions)}</td>
                            <td>{w.conversions ? m.format(w.cost / w.conversions) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </CardTable>
                  </div>
                ) : (
                  <ColumnChart points={points} format={fmt} axisFormat={axis} label={`${label} per ${unit}`} />
                )}
              </div>
            </>
          );
        }}
      </ReportGate>
    </section>
  );
}

/** Tabs that need numbers, while Google Ads is not (fully) connected. */
function Empty({ state, what }: { state: AdsState | "approval"; what: string }) {
  if (state === "loading") return <Skeleton />;
  const copy: Record<string, { icon: typeof Plug; title: string; text: string; cta?: string }> = {
    demo: { icon: Plug, title: "Niet beschikbaar in de testmodus", text: `Met een echt account koppel je Google Ads en zie je hier ${what}. Mafix toont alleen cijfers die Google Ads zelf meet, nooit voorbeeldcijfers.`, cta: "Bekijk de koppeling" },
    disconnected: { icon: Plug, title: "Koppel Google Ads", text: `Koppel je Google Ads-account om hier ${what} te zien. Mafix leest alleen mee en wijzigt niets.`, cta: "Google Ads koppelen" },
    choose: { icon: ListChecks, title: "Kies je advertentieaccount", text: `Je bent ingelogd bij Google. Kies nog welk Google Ads-account Mafix mag lezen; daarna zie je hier ${what}.`, cta: "Account kiezen" },
    reconnect: { icon: RefreshCw, title: "Koppel Google Ads opnieuw", text: "De toegang tot Google Ads is verlopen of ingetrokken. Koppel opnieuw; je instellingen blijven bewaard.", cta: "Opnieuw koppelen" },
    approval: { icon: Clock, title: "Wacht op goedkeuring van Google", text: "Je koppeling is bewaard. Google beoordeelt nog de API-toegang van Mafix; zodra die is goedgekeurd verschijnen je cijfers hier vanzelf. Je hoeft niets te doen." },
  };
  const c = copy[state] || copy.disconnected;
  return (
    <section className="ads-card adx-empty">
      <c.icon size={22} aria-hidden="true" />
      <h2>{c.title}</h2>
      <p>{c.text}</p>
      {c.cta && (
        <Link className="button primary" href="/ads?tab=overview">
          {c.cta} <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
      {state !== "approval" && (
        <Link className="rvl-link" href="/ads?tab=ideas">
          <Lightbulb size={13} aria-hidden="true" /> Intussen: ideeën op basis van je Brand Hub
        </Link>
      )}
    </section>
  );
}

const PLANNED: { icon: typeof BarChart3; title: string; text: string }[] = [
  { icon: BarChart3, title: "Overzicht", text: "Uitgaven, klikken, conversies en kosten per resultaat, met de vorige periode ernaast." },
  { icon: Megaphone, title: "Campagnes", text: "Elke campagne met status, budget en resultaten, en de zoektermen die tot klikken leidden." },
  { icon: Gauge, title: "Analyse", text: "Wat werkt en wat niet, waarom, en wat je nu het beste kunt doen, met budgetadvies." },
  { icon: History, title: "Historie", text: "Je resultaten door de tijd in grafieken, per dag, week of maand." },
  { icon: ShieldCheck, title: "Veilig", text: "Mafix leest alleen mee. Er verandert nooit iets in Google Ads zonder dat jij het daar zelf doet." },
];

/** Overview before the connection: what you can prepare, and what you get. */
function Connect({ state, onLinked }: { state: AdsState; onLinked: () => void }) {
  const { data, ready } = useWorkspace();
  // Stable: GoogleAdsConnect reloads its status when this changes.
  const changed = useCallback((linked: boolean) => linked && onLinked(), [onLinked]);
  const brand = ready ? completion(data.profile).percent : 0;
  const website = !!data.profile.website?.trim();
  const steps = [
    { title: "Brand Hub voor minstens 80% compleet", text: `Nu ${Math.round(brand)}%. Mafix gebruikt je Brand Hub voor ideeën en analyses.`, done: brand >= 80, href: "/brand-hub", cta: "Brand Hub aanvullen" },
    { title: "Website ingevuld in Brand Hub", text: "Nodig voor advertenties die naar je site linken.", done: website, href: "/brand-hub", cta: "Website toevoegen" },
  ];
  const done = steps.filter((s) => s.done).length + (state === "connected" ? 1 : 0);
  if (state === "loading") return <Skeleton />;
  return (
    <>
      <section className="ads-card adx-empty adx-hero">
        <Plug size={22} aria-hidden="true" />
        <h2>{state === "reconnect" ? "Koppel Google Ads opnieuw" : state === "choose" ? "Kies je advertentieaccount" : "Nog niet verbonden"}</h2>
        <p>
          {state === "demo"
            ? "In de testmodus kun je Google Ads niet koppelen. Met een echt account zie je hier je campagnes, resultaten en analyses. Ideeën op basis van je Brand Hub kun je wel al proberen."
            : "Koppel je Google Ads-account. Daarna zie je hier je echte cijfers en maakt Mafix analyses op basis van je resultaten en je Brand Hub. Mafix leest alleen mee; je kunt de toegang altijd intrekken."}
        </p>
      </section>
      <section className="ads-card" aria-labelledby="ads-steps">
        <div className="ads-section-head">
          <div>
            <h2 id="ads-steps">
              <ListChecks size={17} aria-hidden="true" /> Klaar voor de koppeling
            </h2>
            <p>Wat je nu al kunt voorbereiden.</p>
          </div>
          <span className="ads-progress" aria-label={`${done} van 3 stappen klaar`}>
            {done}/3 klaar
          </span>
        </div>
        <ol className="ads-steps">
          {steps.map((s, i) => (
            <li key={s.title} className={s.done ? "is-done" : "is-todo"}>
              <span className="ads-step-mark" aria-hidden="true">
                {s.done ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <div className="ads-step-text">
                <strong>{s.title}</strong>
                <span>{s.text}</span>
              </div>
              <span className="ads-step-state">{s.done ? "Klaar" : "Te doen"}</span>
              {!s.done ? (
                <Link className="button secondary ads-step-action" href={s.href}>
                  {s.cta} <ArrowRight size={13} aria-hidden="true" />
                </Link>
              ) : (
                <span className="ads-step-action" aria-hidden="true" />
              )}
            </li>
          ))}
          <li className="is-todo">
            <span className="ads-step-mark" aria-hidden="true">
              3
            </span>
            <div className="ads-step-text">
              <strong>Koppel je Google Ads-account</strong>
              <span>Log in met Google en kies het account. Mafix leest alleen mee en wijzigt niets. Nog geen account? Maak het eerst aan bij Google Ads.</span>
              <GoogleAdsConnect onChange={changed} />
            </div>
            <span className="ads-step-state">Te doen</span>
            <span className="ads-step-action" aria-hidden="true" />
          </li>
        </ol>
      </section>
      <section aria-labelledby="ads-plan">
        <div className="ads-section-head ads-section-head-plain">
          <div>
            <h2 id="ads-plan">Wat je krijgt</h2>
            <p>Zodra Google Ads gekoppeld is.</p>
          </div>
        </div>
        <dl className="ads-features-list">
          {PLANNED.map((f) => (
            <div key={f.title}>
              <dt>{f.title}</dt>
              <dd>{f.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}

/** The account in use, below the overview (switch or disconnect there). */
function ConnectionCard({ onLinked }: { onLinked: () => void }) {
  const [open, setOpen] = useState(false);
  const label = open ? "Verbergen" : "Account en koppeling";
  const changed = useCallback((linked: boolean) => !linked && onLinked(), [onLinked]);
  return (
    <section className="adx-connection">
      <button type="button" className="rvl-link" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Plug size={13} aria-hidden="true" /> {label}
      </button>
      {open && <GoogleAdsConnect onChange={changed} />}
    </section>
  );
}
