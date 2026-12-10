"use client";
import { useState } from "react";
import { AlertTriangle, BookOpen, Check, Copy, ExternalLink, Loader2, Plus, Save, Trash2, X } from "lucide-react";
import { useWorkspace } from "@/components/workspace-provider";
import { isBrowserDemo } from "@/lib/demo";
import { ADS_KNOWLEDGE, IDEA_FOCUS, isStale, type AdsIdea, type IdeaFocus, type IdeasResult, type SavedAdsIdea } from "@/lib/ads-knowledge";

// "Nieuwe advertentie-ideeën": the owner picks what Mavix should do; Mavix
// combines real Google Ads data (when connected), the Brand Hub and the
// curated knowledge list. Every idea explains what, why, on which data, the
// expected impact, risks and how to apply it, with a confidence level and its
// sources. Ideas can be saved as drafts; status changes keep a history.
// Nothing is changed in Google Ads and no money is spent.

const CONF: Record<string, string> = { hoog: "Hoge zekerheid", middel: "Gemiddelde zekerheid", laag: "Lage zekerheid" };
const STATUS: Record<SavedAdsIdea["status"], string> = { concept: "Concept", toegepast: "Toegepast", afgewezen: "Afgewezen" };

function IdeaCard({ idea, onSave, saved }: { idea: AdsIdea; onSave?: () => void; saved?: boolean }) {
  const [copied, setCopied] = useState("");
  const sources = ADS_KNOWLEDGE.filter((k) => idea.knowledge.includes(k.id));
  const copy = (label: string, text: string) =>
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(""), 1500);
    });
  return (
    <article className="adi-card">
      <header>
        <span className="adi-kind">{idea.kind}</span>
        <span className={"adi-conf is-" + idea.confidence} title={idea.confidence_reason}>
          {CONF[idea.confidence]}
        </span>
      </header>
      <h3>{idea.title}</h3>
      <dl className="adi-why">
        <div>
          <dt>Wat stelt Mavix voor?</dt>
          <dd>{idea.what}</dd>
        </div>
        <div>
          <dt>Waarom?</dt>
          <dd>{idea.why}</dd>
        </div>
        <div>
          <dt>Op welke gegevens is dit gebaseerd?</dt>
          <dd>{idea.data_basis}</dd>
        </div>
        <div>
          <dt>Verwachte impact</dt>
          <dd>{idea.impact}</dd>
        </div>
        <div>
          <dt>Risico&apos;s en onzekerheden</dt>
          <dd>{idea.risks}</dd>
        </div>
        <div>
          <dt>Zekerheid</dt>
          <dd>{idea.confidence_reason}</dd>
        </div>
      </dl>
      {idea.how_to_apply.length > 0 && (
        <>
          <h4>Hoe pas je dit toe?</h4>
          <ol className="adi-steps">
            {idea.how_to_apply.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </>
      )}
      {idea.campaign && (
        <>
          <h4>Voorgestelde campagne</h4>
          <dl className="adi-campaign">
            <div>
              <dt>Type</dt>
              <dd>{idea.campaign.type}</dd>
            </div>
            <div>
              <dt>Doel</dt>
              <dd>{idea.campaign.goal}</dd>
            </div>
            <div>
              <dt>Advertentiegroepen</dt>
              <dd>{idea.campaign.ad_groups.join(", ") || "—"}</dd>
            </div>
            <div>
              <dt>Doelgroep</dt>
              <dd>{idea.campaign.audience}</dd>
            </div>
            <div>
              <dt>Locaties</dt>
              <dd>{idea.campaign.locations}</dd>
            </div>
            <div>
              <dt>Biedstrategie</dt>
              <dd>{idea.campaign.bidding}</dd>
            </div>
            <div>
              <dt>Dagbudget (voorstel)</dt>
              <dd>{idea.campaign.daily_budget !== null ? "€ " + idea.campaign.daily_budget.toLocaleString("nl-NL", { minimumFractionDigits: 2 }) : "—"}</dd>
            </div>
            <div>
              <dt>Landingspagina</dt>
              <dd>{idea.campaign.landing_page}</dd>
            </div>
            <div>
              <dt>Conversiemeting</dt>
              <dd>{idea.campaign.tracking}</dd>
            </div>
          </dl>
        </>
      )}
      {[
        ["Zoekwoorden", idea.keywords],
        ["Uitsluitingszoekwoorden", idea.negative_keywords],
        ["Koppen", idea.headlines],
        ["Beschrijvingen", idea.descriptions],
      ].map(([label, items]) =>
        (items as string[]).length ? (
          <div key={label as string} className="adi-list">
            <h4>
              {label as string}
              <button type="button" className="rvl-link" onClick={() => copy(label as string, (items as string[]).join("\n"))}>
                <Copy size={13} aria-hidden="true" /> {copied === label ? "Gekopieerd" : "Kopiëren"}
              </button>
            </h4>
            <ul>
              {(items as string[]).map((x) => {
                // Google's limits: headline 30, description 90 characters (the server already drops longer ones).
                const max = label === "Koppen" ? 30 : label === "Beschrijvingen" ? 90 : 0;
                return (
                  <li key={x}>
                    {x}
                    {max > 0 && <small className={"adi-count" + (x.length > max ? " is-over" : "")}> {x.length}/{max}</small>}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null,
      )}
      {sources.length > 0 && (
        <div className="adi-sources">
          <h4>
            <BookOpen size={14} aria-hidden="true" /> Bronnen
          </h4>
          <ul>
            {sources.map((k) => (
              <li key={k.id}>
                <a href={k.url} target="_blank" rel="noopener noreferrer">
                  {k.source} <ExternalLink size={11} aria-hidden="true" />
                </a>
                <small>
                  gecontroleerd {new Date(k.checked).toLocaleDateString("nl-NL")}
                  {isStale(k) ? " · controle nodig" : ""}
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}
      {onSave && (
        <button type="button" className="button secondary" onClick={onSave} disabled={saved}>
          {saved ? <Check size={14} aria-hidden="true" /> : <Save size={14} aria-hidden="true" />} {saved ? "Opgeslagen" : "Opslaan als concept"}
        </button>
      )}
    </article>
  );
}

export function AdsIdeas() {
  const { data, save } = useWorkspace();
  const demo = isBrowserDemo();
  const [busy, setBusy] = useState<IdeaFocus | null>(null);
  const [result, setResult] = useState<IdeasResult | null>(null);
  const [error, setError] = useState("");
  const [savedTitles, setSavedTitles] = useState<string[]>([]);
  const values = data.adsConversionValues || {};
  const [rows, setRows] = useState<[string, string][]>(() => Object.entries(values).map(([k, v]) => [k, String(v)]));
  const savedIdeas = data.adsIdeas || [];
  // Asked before the AI call, so the ideas fit; all optional, prefilled from the Brand Hub.
  const [brief, setBrief] = useState(() => ({ product: "", goal: "", landingPage: /^https:\/\//i.test(data.profile.website || "") ? data.profile.website : data.profile.website ? "https://" + data.profile.website : "", region: data.profile.city || "" }));
  const pageOk = !brief.landingPage.trim() || /^https:\/\/[^\s/]+\.[^\s]+$/i.test(brief.landingPage.trim());

  async function run(focus: IdeaFocus) {
    setError("");
    if (!pageOk) return setError("De landingspagina moet een volledig adres zijn dat met https:// begint.");
    if (demo) return setError("In de testmodus maakt Mavix geen advertentie-ideeën. Met een echt account werkt dit wel.");
    setBusy(focus);
    try {
      const r = await fetch("/api/integrations/google_ads/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ focus, values, brief }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Mavix kon nu geen ideeën maken. Probeer het opnieuw.");
      setResult(d as IdeasResult);
      setSavedTitles([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function saveValues() {
    const next: Record<string, number> = {};
    for (const [k, v] of rows) {
      const n = Number(v.replace(",", "."));
      if (k.trim() && Number.isFinite(n) && n >= 0) next[k.trim().slice(0, 80)] = Math.round(n * 100) / 100;
    }
    await save({ ...data, adsConversionValues: next }, "Conversiewaarden opgeslagen");
  }

  async function saveIdea(idea: AdsIdea) {
    if (!result) return;
    const now = new Date().toISOString();
    const item: SavedAdsIdea = { id: crypto.randomUUID(), focus: result.focus, idea, status: "concept", createdAt: now, history: [{ at: now, status: "concept" }] };
    if (await save({ ...data, adsIdeas: [item, ...savedIdeas].slice(0, 300) }, "Idee opgeslagen als concept")) setSavedTitles((t) => [...t, idea.title]);
  }
  async function setStatus(id: string, status: SavedAdsIdea["status"]) {
    const at = new Date().toISOString();
    await save({ ...data, adsIdeas: savedIdeas.map((s) => (s.id === id ? { ...s, status, history: [...s.history, { at, status }].slice(-20) } : s)) }, "Status bijgewerkt");
  }
  async function remove(id: string) {
    await save({ ...data, adsIdeas: savedIdeas.filter((s) => s.id !== id) }, "Idee verwijderd");
  }

  return (
    <div className="adi">
      <section className="ads-card" aria-labelledby="adi-actions">
        <h2 id="adi-actions">Wat moet Mavix doen?</h2>
        <p className="adi-lead">Mavix combineert je echte Google Ads-gegevens (als je account gekoppeld is), je Brand Hub en gecontroleerde Google Ads-richtlijnen. Mavix wijzigt niets in Google Ads en geeft geen geld uit.</p>
        <div className="adi-brief">
          <label>
            Product of dienst <small>optioneel</small>
            <input value={brief.product} maxLength={120} placeholder="Bijv. lunch op kantoor bezorgd" onChange={(e) => setBrief({ ...brief, product: e.target.value })} />
          </label>
          <label>
            Doel <small>optioneel</small>
            <input value={brief.goal} maxLength={120} placeholder="Bijv. meer reserveringen doordeweeks" onChange={(e) => setBrief({ ...brief, goal: e.target.value })} />
          </label>
          <label>
            Landingspagina <small>optioneel</small>
            <input type="url" inputMode="url" value={brief.landingPage} maxLength={300} placeholder="https://" aria-invalid={!pageOk} onChange={(e) => setBrief({ ...brief, landingPage: e.target.value })} />
          </label>
          <label>
            Regio <small>optioneel</small>
            <input value={brief.region} maxLength={80} placeholder="Bijv. Amsterdam en omgeving" onChange={(e) => setBrief({ ...brief, region: e.target.value })} />
          </label>
        </div>
        <p className="adi-lead">Koppen zijn maximaal 30 en beschrijvingen maximaal 90 tekens; te lange teksten laat Mavix weg.</p>
        <div className="adi-focus">
          {(Object.keys(IDEA_FOCUS) as IdeaFocus[]).map((f) => (
            <button key={f} type="button" className={f === "analyse" ? "button primary" : "button secondary"} onClick={() => void run(f)} disabled={!!busy}>
              {busy === f && <Loader2 size={14} className="int-spin" aria-hidden="true" />} {IDEA_FOCUS[f].label}
            </button>
          ))}
        </div>
        {busy && (
          <p className="adi-lead" role="status">
            Mavix analyseert… dit duurt meestal 20 tot 60 seconden.
          </p>
        )}
        {error && (
          <p className="rvl-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <details className="ads-card adi-values">
        <summary>Conversiewaarden (optioneel)</summary>
        <p className="adi-lead">Niet elke conversie is even veel waard. Een reservering of aankoop levert meer op dan een klik op je menu. Geef per conversieactie (zoals in Google Ads) een gemiddelde waarde in euro; Mavix houdt daar rekening mee.</p>
        {rows.map(([k, v], i) => (
          <div key={i} className="adi-value-row">
            <input aria-label="Conversieactie" placeholder="Bijv. Reservering" value={k} maxLength={80} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
            <input aria-label="Waarde in euro" inputMode="decimal" placeholder="€" value={v} onChange={(e) => setRows((r) => r.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
            <button type="button" className="ui-icon-button" aria-label="Verwijderen" onClick={() => setRows((r) => r.filter((_, j) => j !== i))}>
              <X size={14} />
            </button>
          </div>
        ))}
        <div className="adi-value-actions">
          <button type="button" className="rvl-link" onClick={() => setRows((r) => (r.length < 20 ? [...r, ["", ""]] : r))}>
            <Plus size={13} aria-hidden="true" /> Conversieactie toevoegen
          </button>
          <button type="button" className="button secondary" onClick={() => void saveValues()}>
            Opslaan
          </button>
        </div>
      </details>

      {result && (
        <section aria-labelledby="adi-result">
          <h2 id="adi-result">{IDEA_FOCUS[result.focus].label}</h2>
          <p className={"adi-basis" + (result.based_on.ads_data ? "" : " is-warn")}>
            {result.based_on.ads_data ? `Gebaseerd op je Google Ads-gegevens (${result.based_on.period}), je Brand Hub en Google Ads-richtlijnen.` : "Geen Google Ads-account gekoppeld: deze ideeën zijn gebaseerd op je Brand Hub en Google Ads-richtlijnen, niet op resultaten. De zekerheid is daarom lager."}
          </p>
          {result.summary && <p>{result.summary}</p>}
          {result.missing_data.length > 0 && (
            <div className="rvb-warn">
              <AlertTriangle size={15} aria-hidden="true" />
              <div>
                <strong>Wat ontbreekt voor beter advies</strong>
                <ul>
                  {result.missing_data.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="adi-cards">
            {result.ideas.map((idea) => (
              <IdeaCard key={idea.title} idea={idea} onSave={() => void saveIdea(idea)} saved={savedTitles.includes(idea.title)} />
            ))}
          </div>
        </section>
      )}

      {savedIdeas.length > 0 && (
        <section aria-labelledby="adi-saved">
          <h2 id="adi-saved">Opgeslagen ideeën</h2>
          <ul className="adi-saved">
            {savedIdeas.map((s) => (
              <li key={s.id}>
                <details>
                  <summary>
                    <strong>{s.idea.title}</strong>
                    <span className={"adi-status is-" + s.status}>{STATUS[s.status]}</span>
                    <small>{new Date(s.createdAt).toLocaleDateString("nl-NL")}</small>
                  </summary>
                  <IdeaCard idea={s.idea} />
                  <p className="adi-history">
                    Geschiedenis: {s.history.map((h) => `${STATUS[h.status]} (${new Date(h.at).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })})`).join(" → ")}
                  </p>
                  <div className="adi-saved-actions">
                    {s.status !== "toegepast" && (
                      <button type="button" className="button secondary" onClick={() => void setStatus(s.id, "toegepast")}>
                        Markeer als toegepast
                      </button>
                    )}
                    {s.status !== "afgewezen" && (
                      <button type="button" className="button secondary" onClick={() => void setStatus(s.id, "afgewezen")}>
                        Afwijzen
                      </button>
                    )}
                    <button type="button" className="rvl-link is-danger" onClick={() => void remove(s.id)}>
                      <Trash2 size={13} aria-hidden="true" /> Verwijderen
                    </button>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
