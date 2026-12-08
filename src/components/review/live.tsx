"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, X } from "lucide-react";
import { Mavi } from "@/components/mavi";
import { BrandIcon } from "@/components/brand-icon";
import { API_ACCESS_TEXT } from "@/components/account/google-integration-card";
import { DEFAULT_QUERY, filterReviews, isDefaultQuery, type BusinessLocation, type GoogleReview, type ReviewQuery, type ReviewsPage } from "@/lib/reviews/google";
import { LiveReviewCard } from "./live-card";
import { ReviewStatsView } from "./review-stats";
import { BulkReply } from "./bulk-reply";

type Status = {
  status: string;
  connected: boolean;
  accountEmail: string | null;
  location: { name: string; address: string } | null;
  apiMessage?: string | null;
  apiKind?: "disabled" | "quota" | "project" | null;
};
type AllData = ReviewsPage & { complete: boolean; fetchedAt: string };
/** Reviews shown at once in the list; the rest with "Meer reviews tonen". */
const PAGE = 25;
type Check = { state: string; message?: string; locations?: BusinessLocation[]; location?: { name: string; address: string } };

// A short pause and one retry when Mavix or Google says "too many requests",
// so a busy moment never shows up as an error.
async function withRetry(send: () => Promise<Response>) {
  let r = await send();
  for (let i = 0; i < 2 && r.status === 429; i++) {
    await new Promise((ok) => setTimeout(ok, 2500 * (i + 1)));
    r = await send();
  }
  return r;
}
const CACHE = "mavix.reviews.";
function cached<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(CACHE + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function remember(key: string, value: unknown) {
  try {
    window.sessionStorage.setItem(CACHE + key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: no cache */
  }
}
async function get<T>(url: string): Promise<T> {
  const r = await withRetry(() => fetch(url, { cache: "no-store" }));
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Er ging iets mis. Probeer het opnieuw.");
  return d as T;
}
async function post<T>(url: string, body: unknown = {}): Promise<T> {
  const r = await withRetry(() => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Er ging iets mis. Probeer het opnieuw.");
  return d as T;
}

/** Title and text per connection state; only a missing or expired login needs Google consent again. */
export function gateContent(s: Status): { title: string; text: string; check: boolean; connect: string | null } {
  switch (s.status) {
    case "selection_required":
      return { title: "Google-account gekoppeld — locatie kiezen", text: "Kies welke bedrijfslocatie Mavix beheert. Daarna laden je reviews.", check: true, connect: null };
    case "api_access_required":
      return {
        title: s.apiKind === "disabled" ? "Google API nog niet ingeschakeld" : s.apiKind === "project" ? "Verkeerd Google Cloud-project" : "Google heeft nog geen API-quota beschikbaar",
        text: s.apiMessage || API_ACCESS_TEXT,
        check: true,
        connect: null,
      };
    case "reconnect_required":
    case "error":
      return { title: "Koppeling verlopen — opnieuw verbinden", text: "Google accepteert de opgeslagen toegang niet meer. Verbind je Google-account opnieuw; je locatiekeuze blijft bewaard.", check: false, connect: "Opnieuw verbinden" };
    case "permission_missing":
      return { title: "Toestemming ontbreekt — opnieuw verbinden", text: "Mavix mist de toestemming om je bedrijfsprofiel te beheren. Verbind opnieuw en vink de toestemming voor Google Bedrijfsprofiel aan.", check: false, connect: "Opnieuw verbinden" };
    default:
      return { title: "Koppel Google Bedrijfsprofiel", text: "Beheer je bedrijfsprofiel en reviews rechtstreeks vanuit Mavix. Met één koppeling zie en beantwoord je al je Google-reviews.", check: false, connect: "Koppelen" };
  }
}

// Connection states shown instead of reviews (never sample data). Existing
// connections are checked again with the stored access ("Opnieuw
// controleren"); Google consent is only asked for when it is really needed.
function Gate({ status, onConnected }: { status: Status; onConnected: () => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Check | null>(null);
  const [error, setError] = useState("");
  const [choice, setChoice] = useState("");
  const content = gateContent(status);
  const base = "/api/integrations/google_business/";

  async function run(fn: () => Promise<Check>) {
    setBusy(true);
    setError("");
    try {
      const r = await fn();
      setResult(r);
      if (r.state === "connected") onConnected();
      else if (r.locations?.length) setChoice(r.locations.length === 1 ? r.locations[0].location : "");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const check = () => run(() => post<Check>(base + "check"));
  const choose = () => {
    const pick = result?.locations?.find((l) => l.location === choice);
    if (!pick) return setError("Kies eerst een locatie.");
    void run(() => post<Check>(base + "select", { account: pick.account, location: pick.location }));
  };
  // The latest check wins over the stored status text.
  const title =
    result?.state === "api_access_required" || result?.state === "location_access" || result?.state === "no_locations"
      ? result.state === "location_access"
        ? "Geen toegang tot deze bedrijfslocatie"
        : result.state === "no_locations"
          ? "Geen bedrijfslocatie gevonden"
          : content.title
      : content.title;
  const text = result?.message || content.text;

  return (
    <section className="ui-card rvl-gate" aria-busy={busy}>
      <span className="rvl-gate-icon" aria-hidden="true">
        <BrandIcon brand="google_business" size={24} />
      </span>
      <h2>{busy ? "Google-koppeling controleren…" : title}</h2>
      <p>{text}</p>
      {(status.accountEmail || status.location) && (
        <p className="rvl-gate-meta">
          {status.accountEmail && <span>Google-account: {status.accountEmail}</span>}
          {status.location && <span>Locatie: {status.location.name}</span>}
        </p>
      )}
      {result?.locations && result.locations.length > 0 && (
        <fieldset className="rvl-gate-picker">
          <legend>Kies je bedrijfslocatie</legend>
          {result.locations.map((l) => (
            <label key={l.location}>
              <input type="radio" name="gbp-location" value={l.location} checked={choice === l.location} onChange={() => setChoice(l.location)} disabled={busy} />
              <span>
                <strong>{l.title}</strong>
                {l.address && <small>{l.address}</small>}
                {l.closed && <small>Gesloten</small>}
              </span>
            </label>
          ))}
          <button type="button" className="button primary" onClick={choose} disabled={busy || !choice}>
            Deze locatie gebruiken
          </button>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="rvl-error">
          {error}
        </p>
      )}
      <div className="rvl-gate-actions">
        {content.check && !result?.locations?.length && (
          <button type="button" className="button primary" onClick={() => void check()} disabled={busy}>
            <RefreshCw size={14} aria-hidden="true" />
            {busy ? "Controleren…" : status.status === "selection_required" ? "Locaties ophalen" : "Opnieuw controleren"}
          </button>
        )}
        {content.connect && (
          <Link className="button primary" href="/account/integraties">
            {content.connect}
          </Link>
        )}
        {content.check && (
          <Link className="button secondary" href="/account/integraties">
            Koppeling bekijken
          </Link>
        )}
      </div>
    </section>
  );
}

// Real Google reviews of the selected location (Google is the source of truth).
// Overzicht shows statistics only; Reviews shows every review with combinable
// filters. All reviews come in one request (/api/reviews/all, server cache).
export function LiveReviews({ tab }: { tab: "overview" | "inbox" }) {
  // The last list (this browser tab) shows instantly; fresh data replaces it.
  const [status, setStatus] = useState<Status | null>(() => cached<Status>("status"));
  const [statusError, setStatusError] = useState("");
  const [data, setData] = useState<AllData | null>(() => cached<AllData>("all"));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState<ReviewQuery>(DEFAULT_QUERY);
  const [limit, setLimit] = useState(PAGE);
  const [bulkOpen, setBulkOpen] = useState(false);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setError("");
    try {
      const d = await get<AllData>("/api/reviews/all" + (force ? "?refresh=1" : ""));
      setData(d);
      remember("all", d);
    } catch (e) {
      setError((e as Error).message);
      get<Status>("/api/integrations/google_business/status").then(setStatus, () => {});
    } finally {
      setLoading(false);
    }
  }, []);

  // Status and the reviews load at the same time (not one after the other).
  const refresh = useCallback(() => {
    void load();
    get<Status>("/api/integrations/google_business/status")
      .then((s) => {
        setStatus(s);
        remember("status", s);
      })
      .catch((e) => setStatusError((e as Error).message));
  }, [load]);
  useEffect(() => refresh(), [refresh]);

  const reviews = useMemo(() => data?.reviews || [], [data]);
  const shown = useMemo(() => filterReviews(reviews, query), [reviews, query]);
  const update = useCallback((next: GoogleReview) => {
    setData((d) => {
      const out = d ? { ...d, reviews: d.reviews.map((r) => (r.id === next.id ? next : r)) } : d;
      if (out) remember("all", out);
      return out;
    });
  }, []);
  const set = (patch: Partial<ReviewQuery>) => {
    setQuery((q) => ({ ...q, ...patch }));
    setLimit(PAGE);
  };

  if (statusError)
    return (
      <p role="alert" className="rvl-error rvl-page-error">
        {statusError}
      </p>
    );
  if (!status)
    return (
      <div className="rvl-skeleton" role="status" aria-label="Reviews laden">
        <span />
        <span />
        <span />
      </div>
    );
  if (!status.connected) return <Gate status={status} onConnected={refresh} />;

  const errorBox = error && (
    <div className={"rvl-banner" + (error === API_ACCESS_TEXT ? " is-warn" : " is-error")} role="alert">
      <p>{error}</p>
      <button type="button" className="button secondary" onClick={() => void load(true)} disabled={loading}>
        <RefreshCw size={14} aria-hidden="true" />
        Opnieuw proberen
      </button>
    </div>
  );
  const scope = (
    <p className="rvl-scope">
      <BrandIcon brand="google_business" size={13} />
      {status.location?.name}
      {data ? (data.complete ? ` · alle ${reviews.length} reviews` : ` · ${reviews.length} van ${data.totalReviewCount ?? "?"} reviews geladen`) : ""}
      {data?.fetchedAt ? " · bijgewerkt " + new Date(data.fetchedAt).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" }) : ""}
      <button type="button" className="rvl-link" onClick={() => void load(true)} disabled={loading}>
        <RefreshCw size={13} aria-hidden="true" className={loading ? "int-spin" : undefined} /> {loading ? "Bijwerken…" : "Vernieuwen"}
      </button>
    </p>
  );

  if (tab === "overview")
    return (
      <>
        {errorBox}
        {!data && loading ? (
          <div className="rvl-skeleton" role="status" aria-label="Statistieken laden">
            <span />
            <span />
          </div>
        ) : (
          <ReviewStatsView reviews={reviews} googleAverage={data?.averageRating ?? null} googleTotal={data?.totalReviewCount ?? null} complete={!!data?.complete} />
        )}
        {scope}
      </>
    );

  const unansweredWithText = reviews.filter((r) => !r.reply && r.comment.trim()).length;
  const quick = query.reply === "unanswered" && query.text === "with";
  return (
    <>
      {errorBox}
      <div className="rvl-toolbar">
        <label className="rvl-search">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Zoek in reviews</span>
          <input type="search" placeholder="Zoek op tekst of naam" value={query.search} maxLength={100} onChange={(e) => set({ search: e.target.value })} />
        </label>
        <button type="button" className="button ai" onClick={() => setBulkOpen(true)} disabled={!data || !reviews.some((r) => !r.reply)}>
          <Mavi size={15} /> Beantwoord met Mavix
        </button>
      </div>
      <div className="rvl-filterbar" role="group" aria-label="Filters">
        <button type="button" className="rvl-quick" aria-pressed={quick} onClick={() => set(quick ? { reply: "all", text: "all" } : { reply: "unanswered", text: "with" })}>
          Onbeantwoord met tekst <span>{unansweredWithText}</span>
        </button>
        <Select label="Antwoord" value={query.reply} onChange={(v) => set({ reply: v as ReviewQuery["reply"] })} options={[["all", "Alle reviews"], ["answered", "Beantwoord"], ["unanswered", "Niet beantwoord"]]} />
        <Select label="Inhoud" value={query.text} onChange={(v) => set({ text: v as ReviewQuery["text"] })} options={[["all", "Alle reviews"], ["with", "Met tekst"], ["without", "Zonder tekst"]]} />
        <Select label="Sterren" value={String(query.stars)} onChange={(v) => set({ stars: v === "all" ? "all" : (Number(v) as 1) })} options={[["all", "Alle beoordelingen"], ["5", "5 sterren"], ["4", "4 sterren"], ["3", "3 sterren"], ["2", "2 sterren"], ["1", "1 ster"]]} />
        <Select label="Periode" value={query.period} onChange={(v) => set({ period: v as ReviewQuery["period"] })} options={[["all", "Alle perioden"], ["7", "Afgelopen 7 dagen"], ["30", "Afgelopen 30 dagen"], ["90", "Afgelopen 90 dagen"], ["custom", "Aangepaste periode"]]} />
        {query.period === "custom" && (
          <span className="rvl-range">
            <label>
              <span className="sr-only">Vanaf</span>
              <input type="date" value={query.from || ""} onChange={(e) => set({ from: e.target.value })} />
            </label>
            –
            <label>
              <span className="sr-only">Tot en met</span>
              <input type="date" value={query.to || ""} onChange={(e) => set({ to: e.target.value })} />
            </label>
          </span>
        )}
        <Select label="Sorteren" value={query.sort} onChange={(v) => set({ sort: v as ReviewQuery["sort"] })} options={[["newest", "Nieuwste eerst"], ["oldest", "Oudste eerst"], ["highest", "Hoogste beoordeling"], ["lowest", "Laagste beoordeling"]]} />
      </div>
      <p className="rvl-matches" role="status">
        {data ? `${shown.length} ${shown.length === 1 ? "review" : "reviews"}` : ""}
        {!isDefaultQuery(query) && (
          <button type="button" className="rvl-link" onClick={() => set({ ...DEFAULT_QUERY })}>
            <X size={13} aria-hidden="true" /> Alle filters wissen
          </button>
        )}
      </p>
      <section className="rvl-list" aria-busy={loading}>
        {!data && loading ? (
          <div className="rvl-skeleton" role="status" aria-label="Reviews laden">
            <span />
            <span />
            <span />
          </div>
        ) : shown.length ? (
          <>
            {shown.slice(0, limit).map((r) => (
              <LiveReviewCard key={r.id} review={r} onChange={update} />
            ))}
            {shown.length > limit && (
              <button type="button" className="button secondary rvl-more" onClick={() => setLimit((l) => l + PAGE)}>
                Meer reviews tonen ({shown.length - limit})
              </button>
            )}
          </>
        ) : (
          <p className="rvl-empty">{reviews.length ? "Geen reviews met deze filters." : "Er zijn nog geen reviews voor deze locatie."}</p>
        )}
      </section>
      {scope}
      {bulkOpen && data && <BulkReply reviews={reviews} filtered={shown} location={status.location?.name || ""} filtersActive={!isDefaultQuery(query)} onUpdate={update} onClose={() => setBulkOpen(false)} />}
    </>
  );
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <label className="rvl-select">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
