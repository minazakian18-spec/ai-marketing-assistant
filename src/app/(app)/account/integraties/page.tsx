"use client";
import { extraOff } from "@/lib/google-extras";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { invalidateConnections } from "@/lib/connections-client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { RefreshCw, X } from "lucide-react";
import { IconButton } from "@/components/ui";
import { BrandIcon, type Brand } from "@/components/brand-icon";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { GoogleAccountCard } from "@/components/account/google-account-card";
import { FacebookPageCard } from "@/components/account/facebook-page-card";
import { isBrowserDemo } from "@/lib/demo";
import { usePanel } from "@/components/mobile/use-panel";
import { Loading, Retry } from "@/components/retry";

type Connection = {
  provider: string;
  display_name: string | null;
  status: string;
  scopes?: string[];
  last_synced_at?: string | null;
  expires_at?: string | null;
  metadata?: { authMode?: string; messaging?: boolean; messagingMissing?: string[]; messagingIssue?: string } | null;
};
type Group = "recommended" | "communication" | "productivity" | "other";
type Integration = {
  id: string; // provider key in integration_connections, or a planned one
  brand: Brand;
  name: string;
  description: string;
  group: Group;
  provider?: string; // backend provider (aliases share one connection)
  planned?: boolean;
  /** Connected on its own page (Google Ads, Analytics). */
  href?: string;
};

// One list, in the order people need them.
const INTEGRATIONS: Integration[] = ([
  { id: "instagram", brand: "instagram", name: "Instagram", description: "Instagram-berichten (DM's) in de Inbox. Vereist een professioneel account.", group: "recommended", provider: "instagram" },
  { id: "facebook", brand: "facebook", name: "Facebook-pagina", description: "Posts op je Facebook-pagina.", group: "recommended", provider: "facebook" },
  { id: "google", brand: "google_business", name: "Google-account", description: "Bedrijfsprofiel en reviews, Agenda, Search Console en e-mail versturen, met één koppeling.", group: "recommended", provider: "google" },
  { id: "google_ads", brand: "google_ads", name: "Google Ads", description: "Campagneresultaten, zoektermen en voorstellen van Mafix.", group: "recommended", href: "/ads" },
  { id: "google_analytics", brand: "google_business", name: "Google Analytics", description: "Websitebezoekers en waar ze vandaan komen.", group: "productivity", href: "/inzichten" },
  { id: "meta_ads", brand: "meta_ads", name: "Meta Ads", description: "Resultaten van Facebook- en Instagram-advertenties.", group: "other", planned: true },
] as Integration[]).filter((i) => !extraOff(i.id));
const SCOPE_LABEL: Record<string, string> = {
  openid: "Je Google-account herkennen",
  email: "Je e-mailadres bekijken",
  "https://www.googleapis.com/auth/gmail.send": "E-mails versturen namens jou",
  "https://www.googleapis.com/auth/calendar.events": "Afspraken bekijken en wijzigen",
  "https://www.googleapis.com/auth/business.manage": "Bedrijfsprofiel en reviews beheren",
  instagram_business_basic: "Basisgegevens van je Instagram-account",
  instagram_business_manage_messages: "Instagram-berichten lezen en beantwoorden",
  instagram_basic: "Basisgegevens van je Instagram-account",
  instagram_manage_messages: "Instagram-berichten lezen en beantwoorden",
  instagram_content_publish: "Posts publiceren",
  pages_read_engagement: "Gegevens van je Facebook-pagina lezen",
  business_management: "Pagina's in je Meta Business Portfolio vinden",
  pages_show_list: "Je Facebook-pagina's bekijken",
  pages_manage_posts: "Posts op je Facebook-pagina plaatsen",
  pages_manage_metadata: "Berichtmeldingen voor je pagina instellen",
};
const NOTICES: Record<string, string> = {
  "connected=instagram": "Instagram is verbonden.",
  "connected=gmail": "Gmail is gekoppeld. Je kunt nu e-mails versturen vanaf je eigen adres.",
  "error=offline_access": "Google gaf geen blijvende toegang. Koppel opnieuw; trek zo nodig eerst de toegang van Mafix in je Google-account in.",
  "error=expired": "De koppelpoging is verlopen of al gebruikt. Probeer het opnieuw.",
  "error=failed": "Koppelen is niet gelukt. Probeer het later opnieuw.",
  "select=instagram": "Kies welk Instagram-account je wilt koppelen.",
  "error=no_instagram_account":
    "Er is geen professioneel Instagram-account gevonden. Koppel je Instagram Business- of Creator-account aan een Facebook-pagina die je beheert en probeer opnieuw.",
  "error=instagram_taken": "Dit Instagram-account is al gekoppeld aan een andere Mafix-werkruimte. Ontkoppel het daar eerst.",
  "error=token_type": "Instagram kan nog niet worden gekoppeld: de Meta-configuratie van Mafix is onjuist ingesteld. Neem contact op met de beheerder.",
  "error=denied": "Je hebt geen toestemming gegeven. Er is niets gekoppeld.",
  "error=permission": "Niet alle benodigde toestemmingen zijn gegeven. Verbind opnieuw en sta alle gevraagde toegang toe.",
  "error=no_pages": "Er is geen Facebook-pagina gevonden waarop je berichten mag beheren.",
  "error=state_cookie":
    "De koppeling kon niet worden afgerond: je kwam in een andere browser terug dan waar je op Koppelen klikte (bijvoorbeeld via de Facebook- of Instagram-app), of je browser blokkeerde de beveiligingscookie. Klik opnieuw op Koppelen en rond de toestemming af in hetzelfde browservenster.",
  "error=state": "Deze koppelpoging is verlopen, al gebruikt of hoort niet bij jouw sessie. Klik opnieuw op Koppelen en rond de toestemming binnen 10 minuten af.",
  "error=session": "Je was niet meer ingelogd bij Mafix toen Meta je terugstuurde. Log in en klik opnieuw op Koppelen.",
  "error=meta": "Meta heeft de koppeling afgebroken. Controleer of je de juiste Facebook-pagina en het Instagram-account hebt geselecteerd en probeer het opnieuw. Blijft dit gebeuren, neem dan contact op met de beheerder.",
  "connected=facebook": "Je Facebook-pagina is gekoppeld. Je kunt nu per post kiezen voor Instagram, Facebook of allebei.",
  "select=facebook": "Kies hieronder welke Facebook-pagina Mafix gebruikt.",
  "pending=facebook": "Goedkeuring van Meta vereist. Meta gaf de machtigingen voor Facebook-pagina's niet vrij, omdat Mafix daarvoor nog geen goedkeuring heeft (App Review). Er is niets gekoppeld en er is niets misgegaan.",
  "error=permission&provider=facebook": "Niet alle gevraagde machtigingen voor je Facebook-pagina zijn gegeven. Koppel opnieuw en sta alle toegang toe.",
  "error=no_pages&provider=facebook": "Er is geen Facebook-pagina gevonden waarop je mag publiceren. Je hebt de rol Beheerder of Redacteur van de pagina nodig.",
  "error=facebook_taken&provider=facebook": "Deze Facebook-pagina is al gekoppeld aan een andere Mafix-werkruimte. Ontkoppel hem daar eerst.",
  "error=setup&provider=facebook": "De Facebook-koppeling wordt nog ingericht in Mafix. Probeer het later opnieuw.",
  "error=denied&provider=facebook": "Je hebt geen toestemming gegeven. Er is geen Facebook-pagina gekoppeld.",
  "error=state&provider=facebook": "Deze koppelpoging is verlopen of hoort niet bij jouw sessie. Klik opnieuw op Koppelen bij Facebook-pagina.",
  "error=failed&provider=facebook": "Facebook koppelen is niet gelukt. Probeer het later opnieuw.",
  "error=meta&provider=facebook": "Meta heeft de koppeling met je Facebook-pagina afgebroken. Probeer het opnieuw.",
  "connected=google": "Google is gekoppeld. Elke dienst toont hieronder of hij werkt.",
  "connected=google_business": "Google Bedrijfsprofiel is gekoppeld. Je reviews staan nu onder Reviews.",
  "select=google_business": "Google-account gekoppeld. Kies hieronder je bedrijfslocatie.",
  "error=location_access": "Google-account gekoppeld, maar dit account mag de reviews van de gekozen locatie niet lezen. Kies een andere locatie of koppel het account dat eigenaar of beheerder is.",
  "error=no_locations":"Google-account gekoppeld, maar er is geen bedrijfslocatie gevonden die je mag beheren.",
  "error=api_access": "Google-account gekoppeld, maar Google geeft het project van Mafix nog geen toegang tot de Business Profile API. De reden staat hieronder bij Google Bedrijfsprofiel.",
};

type State = "connected" | "disconnected" | "reconnect" | "permission" | "selection" | "error" | "planned";
// One vocabulary for every integration: Verbonden, Niet verbonden, Actie
// vereist, Opnieuw verbinden or Binnenkort. The detail behind "Actie vereist"
// is spelled out in the management panel.
const STATE_TEXT: Record<State, string> = {
  connected: "Verbonden",
  disconnected: "Niet verbonden",
  reconnect: "Opnieuw verbinden",
  permission: "Onvoldoende machtigingen",
  selection: "Kies een account",
  error: "Actie vereist",
  planned: "Binnenkort",
};
const STATE_DETAIL: Record<State, string> = {
  ...STATE_TEXT,
  permission: "Onvoldoende machtigingen: geef opnieuw toestemming",
  selection: "Kies een account of locatie",
  error: "Actie vereist: de koppeling geeft een fout",
};

function stateOf(item: Integration, c?: Connection): State {
  if (item.planned) return "planned";
  if (!c || c.status === "disconnected") return "disconnected";
  if (c.status === "reconnect_required") return "reconnect";
  if (c.status === "permission_missing") return "permission";
  if (c.status === "selection_required") return "selection";
  if (c.status !== "connected") return "error";
  return "connected";
}

const dateTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("nl-NL", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const linked = (id: string) => {
  const d = lastAnswer<{ connected?: boolean; status?: string }>("/api/integrations/" + id + "/status");
  return d ? !!d.connected && d.status === "connected" : null;
};

export default function IntegrationsPage() {
  const [demo, setDemo] = useState(false);
  const [connections, setConnections] = useState<Connection[]>(() => lastAnswer<{ connections: Connection[] }>("/api/integrations")?.connections || []);
  // Google Ads and Analytics have their own connect flow on their own page;
  // here only their status, to show Beheren or Koppelen like the other rows.
  const [linkedPages, setLinkedPages] = useState<Record<string, boolean | null>>(() => ({ google_ads: linked("google_ads"), google_analytics: linked("google_analytics") }));
  useEffect(() => {
    let live = true;
    for (const id of ["google_ads", "google_analytics"].filter((p) => !extraOff(p)))
      apiFetch("/api/integrations/" + id + "/status")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => live && setLinkedPages((m) => ({ ...m, [id]: !!d?.connected && d?.status === "connected" })))
        .catch(() => live && setLinkedPages((m) => ({ ...m, [id]: false })));
    return () => {
      live = false;
    };
  }, []);
  const [loaded, setLoaded] = useState(() => !!lastAnswer("/api/integrations"));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [manage, setManage] = useState<Integration | null>(null);
  usePanel(!!manage, () => setManage(null));
  /** Card to open for management right after loading (from ?beheer=). */
  const [focus, setFocus] = useState("");
  // After OAuth with several locations: open the Google Bedrijfsprofiel picker.
  const [gbpPicker, setGbpPicker] = useState(false);
  const [fbPicker, setFbPicker] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [locations, setLocations] = useState<{ id: string; account: string; name: string }[] | null>(null);
  const [igAccounts, setIgAccounts] = useState<{ id: string; username: string; name: string; pageName: string }[] | null>(null);
  const [test, setTest] = useState({ to: "", subject: "", body: "", result: "" });

  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const r = await apiFetch("/api/integrations");
    const d = await r.json();
    if (!r.ok) throw Error(d.error);
    setConnections(d.connections);
    setFailed(false);
    setLoaded(true);
    return d.connections as Connection[];
  }, []);

  useEffect(() => {
    const isDemo = isBrowserDemo();
    setDemo(isDemo);
    const q = new URLSearchParams(window.location.search);
    const pairs = [...q.entries()].map(([k, v]) => k + "=" + v);
    const fbKey = q.get("provider") === "facebook" ? pairs.map((k) => k + "&provider=facebook").find((k) => NOTICES[k]) : undefined;
    const key = fbKey || pairs.find((k) => NOTICES[k]);
    // Which Meta permissions were not granted (names only, from our own callback).
    const missing = (q.get("missing") || "").split(",").filter((s) => /^[a-z_]{3,60}$/.test(s));
    if (key) setNoticeError(key.startsWith("error="));
    if (key) setNotice(NOTICES[key] + (key === "error=permission" && missing.length ? " Ontbrekende Meta-toestemming: " + missing.join(", ") + "." : "") + (key === "connected=instagram" ? (q.get("messaging") === "off" ? " Let op: berichten in de Inbox zijn nog niet ingeschakeld. Daarvoor is extra Meta-toestemming nodig; bij Instagram zie je welke. Je account blijft gewoon gekoppeld." : " Nieuwe berichten verschijnen in de Inbox.") : ""));
    if (q.get("select") === "google_business") setGbpPicker(true);
    if (q.get("select") === "facebook") setFbPicker(true);
    // The dashboard links straight to the card that needs attention.
    const beheer = q.get("beheer");
    if (beheer && /^[a-z_]{3,40}$/.test(beheer)) setFocus(beheer);
    // Back from an OAuth flow: every tab reloads its connection list.
    if (key || q.get("select")) invalidateConnections();
    if (q.toString()) window.history.replaceState(null, "", "/account/integraties");
    if (isDemo) {
      setLoaded(true);
      return;
    }
    void load()
      .then((list) => {
        const beheerItem = INTEGRATIONS.find((i) => i.id === q.get("beheer"));
        if (beheerItem && !beheerItem.planned && list.some((c) => c.provider === beheerItem.provider)) setManage(beheerItem);
        if (list.some((c) => c.provider === "instagram" && c.status === "selection_required") && q.get("select") === "instagram")
        {
          setManage(INTEGRATIONS.find((i) => i.id === "instagram")!);
          void fetch("/api/integrations/instagram/accounts").then(async (r) => {
            const d = await r.json();
            if (r.ok) setIgAccounts(d.accounts);
            else setError(d.error);
          });
        }
      })
      .catch((e) => {
        setError(e.message);
        setFailed(true);
        setLoaded(true);
      });
  }, [load]);

  const conn = (item: Integration) => connections.find((c) => c.provider === item.provider);

  async function call(provider: string, act: string, body?: object) {
    setBusy(true);
    setError("");
    try {
      const get = act === "locations" || act === "pages" || act === "accounts";
      const r = await fetch(`/api/integrations/${provider}/${act}`, {
        method: get ? "GET" : "POST",
        ...(!get ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) } : {}),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      if (d.url) window.location.assign(d.url);
      if (!get && !d.url) invalidateConnections();
      await load();
      return d;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Probeer het opnieuw.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function open(item: Integration) {
    setError("");
    setLocations(null);
    setIgAccounts(null);
    setManage(item);
    const c = conn(item);
    if (item.provider === "instagram" && c?.status === "selection_required") void call("instagram", "accounts").then((d) => d && setIgAccounts(d.accounts));
  }

  async function sendTest(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await fetch("/api/integrations/gmail/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: test.to, subject: test.subject, body: test.body }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setTest({ ...test, result: "Verzonden via Gmail." });
    } catch (err) {
      setTest({ ...test, result: err instanceof Error ? err.message : "Versturen is niet gelukt." });
    } finally {
      setBusy(false);
    }
  }

  const m = manage;
  const mc = m ? conn(m) : undefined;
  const ms = m ? stateOf(m, mc) : "disconnected";

  return (
    <div className="int">
      {notice && (
        <p role={noticeError ? "alert" : "status"} className={noticeError ? "int-notice int-error" : "int-notice"}>
          {notice}
          <IconButton label="Melding sluiten" onClick={() => setNotice("")}>
            <X size={14} />
          </IconButton>
        </p>
      )}
      {demo && <p className="int-notice">In de testmodus kun je geen integraties koppelen. Je ziet hier welke diensten beschikbaar zijn.</p>}
      {error && !manage && (
        <p role="alert" className="int-error">
          {error} {failed && <Retry onRetry={() => load().then(() => setError(""), (e) => setError(e.message))} />}
        </p>
      )}
      <ul className="int-list int-one ui-card">
        {INTEGRATIONS.map((item) => {
          if (item.id === "google") return <GoogleAccountCard key="google" onNotice={setNotice} openManage={focus === "google"} />;
          if (item.id === "facebook") return <FacebookPageCard key="facebook" onNotice={(t) => (setNoticeError(false), setNotice(t))} openPicker={fbPicker} />;
          const c = conn(item);
          const pageLinked = item.href ? linkedPages[item.id] : null;
          const state: State | null = item.href ? (pageLinked == null ? null : pageLinked ? "connected" : "disconnected") : loaded || item.planned ? stateOf(item, c) : null;
          const linked = !item.planned && !item.href && !!state && state !== "disconnected";
          return (
            <li key={item.id} className="int-row">
              <span className="int-logo">
                <BrandIcon brand={item.brand} size={24} />
              </span>
              <div className="int-info">
                <strong>{item.name}</strong>
                <p>{item.description}</p>
                {linked && c?.display_name && <small>{c.display_name}</small>}
                {item.provider === "instagram" && state === "connected" && c?.metadata?.messaging === false && (
                  <small className="int-limited">
                    Berichten in de Inbox: nog niet ingeschakeld (
                    {c.metadata.messagingMissing?.length
                      ? "Meta-toestemming " + c.metadata.messagingMissing.join(", ") + " ontbreekt"
                      : c.metadata.messagingIssue === "webhook_subscription_failed"
                        ? "Meta weigerde berichtmeldingen voor de gekoppelde Facebook-pagina"
                        : "extra Meta-toestemming nodig"}
                    )
                  </small>
                )}
              </div>
              <span className={"int-state is-" + (state || "loading")}>{failed && !item.href && !item.planned ? <Loading failed phone={STATE_TEXT.disconnected} /> : state ? STATE_TEXT[state] : "Laden…"}</span>
              {item.href ? (
                <Link href={item.href} className="button secondary">
                  {pageLinked ? "Beheren" : demo ? "Bekijken" : "Koppelen"}
                </Link>
              ) : item.planned ? (
                <button type="button" className="button secondary" disabled>
                  Binnenkort
                </button>
              ) : linked ? (
                <button type="button" className="button secondary" onClick={() => open(item)} disabled={demo}>
                  Beheren
                </button>
              ) : (
                <button type="button" className="button secondary" disabled={demo || busy || !state} onClick={() => void call(item.provider!, "connect")}>
                  Koppelen
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {m && (
        <>
          <div className="int-scrim" onClick={() => setManage(null)} aria-hidden="true" />
          <div className="int-modal" role="dialog" aria-modal="true" aria-labelledby="int-modal-title">
            <header>
              <BrandIcon brand={m.brand} size={26} />
              <div>
                <h2 id="int-modal-title">{m.name}</h2>
                <span className={"int-state is-" + ms}>{STATE_TEXT[ms]}</span>
              </div>
              <IconButton label="Sluiten" onClick={() => setManage(null)}>
                <X size={16} />
              </IconButton>
            </header>
            <div className="int-modal-body">
              {error && (
                <p role="alert" className="int-error">
                  {error}
                </p>
              )}
              {mc && ms !== "disconnected" && (
                <dl className="int-details">
                  <dt>Account</dt>
                  <dd>{mc.display_name || "—"}</dd>
                  <dt>Status</dt>
                  <dd>{STATE_DETAIL[ms]}</dd>
                  <dt>Laatst gesynchroniseerd</dt>
                  <dd>{dateTime(mc.last_synced_at)}</dd>
                  {mc.expires_at && m.provider === "instagram" && (
                    <>
                      <dt>Toegang geldig tot</dt>
                      <dd>
                        {dateTime(mc.expires_at)}
                        {mc.metadata?.authMode === "facebook" ? " (verbind daarna opnieuw)" : " (wordt automatisch verlengd)"}
                      </dd>
                    </>
                  )}
                  <dt>Rechten</dt>
                  <dd>
                    {mc.scopes?.length ? (
                      <ul className="int-scopes">
                        {mc.scopes
                          .filter((s) => SCOPE_LABEL[s] && s !== "openid")
                          .map((s) => (
                            <li key={s}>{SCOPE_LABEL[s]}</li>
                          ))}
                      </ul>
                    ) : (
                      "—"
                    )}
                  </dd>
                </dl>
              )}
              {m.provider === "gmail" && ms === "permission" && (
                <p className="int-hint">Mafix heeft leestoegang nodig om klantmails in de Inbox te tonen. Versturen blijft werken.</p>
              )}
              {m.provider === "gmail" && ms === "connected" && <p className="int-hint">De Inbox haalt e-mail ongeveer elke minuut op (geen realtime).</p>}

              {m.provider === "google_business" && mc && (
                <div className="int-section">
                  <h3>Bedrijfslocatie</h3>
                  {locations === null ? (
                    <button type="button" className="button secondary" disabled={busy} onClick={() => void call("google_business", "locations").then((d) => d && setLocations(d.locations))}>
                      Locatie kiezen
                    </button>
                  ) : locations.length ? (
                    <div className="int-choices">
                      {locations.map((l) => (
                        <button key={l.account + l.id} type="button" className="button secondary" disabled={busy} onClick={() => void call("google_business", "select", { location: l.id, account: l.account }).then(() => setLocations(null))}>
                          {l.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="int-hint">Geen locaties gevonden voor dit Google-account.</p>
                  )}
                </div>
              )}

              {m.provider === "instagram" && mc?.metadata?.authMode === "facebook" && (
                <div className="int-section">
                  <h3>Instagram-account</h3>
                  {igAccounts === null ? (
                    <button type="button" className="button secondary" disabled={busy} onClick={() => void call("instagram", "accounts").then((d) => d && setIgAccounts(d.accounts))}>
                      {ms === "selection" ? "Account kiezen" : "Ander account kiezen"}
                    </button>
                  ) : igAccounts.length ? (
                    <div className="int-choices">
                      {igAccounts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className="button secondary"
                          disabled={busy}
                          onClick={() => void call("instagram", "select", { account: a.id }).then((d) => d && (setIgAccounts(null), setNotice("Instagram is verbonden. Nieuwe berichten verschijnen in de Inbox.")))}
                        >
                          {a.username ? "@" + a.username : a.name}
                          {a.pageName && <small className="int-sub"> via {a.pageName}</small>}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="int-hint">Geen professioneel Instagram-account gevonden dat aan een van je Facebook-pagina&apos;s is gekoppeld.</p>
                  )}
                </div>
              )}

              {m.provider === "gmail" && mc?.status === "connected" && (
                <details className="int-section">
                  <summary>Testmail versturen</summary>
                  <form className="int-form" onSubmit={(e) => void sendTest(e)}>
                    <label>
                      Aan
                      <input type="email" required value={test.to} onChange={(e) => setTest({ ...test, to: e.target.value })} />
                    </label>
                    <label>
                      Onderwerp
                      <input required maxLength={200} value={test.subject} onChange={(e) => setTest({ ...test, subject: e.target.value })} />
                    </label>
                    <label>
                      Bericht
                      <textarea required maxLength={5000} rows={3} value={test.body} onChange={(e) => setTest({ ...test, body: e.target.value })} />
                    </label>
                    <button type="submit" className="button secondary" disabled={busy}>
                      Verstuur testmail
                    </button>
                    {test.result && <p role="status">{test.result}</p>}
                  </form>
                </details>
              )}
            </div>
            <footer>
              {mc && ms !== "disconnected" && (
                <button type="button" className="button danger-text" onClick={() => setConfirmRemove(true)} disabled={busy}>
                  Verbinding verwijderen
                </button>
              )}
              {(
                <button type="button" className="button primary" disabled={busy} onClick={() => void call(m.provider!, "connect")}>
                  <RefreshCw size={14} />
                  {ms === "permission" ? "Toestemming geven" : ms === "disconnected" ? "Koppelen" : "Opnieuw verbinden"}
                </button>
              )}
            </footer>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={"Verbinding met " + (m?.name || "") + " verwijderen?"}
        confirmLabel="Verwijderen"
        danger
        onConfirm={async () => {
          if (!m?.provider) return;
          setConfirmRemove(false);
          if (await call(m.provider, "disconnect")) {
            setManage(null);
            setNotice(m.name + " is ontkoppeld.");
          }
        }}
      >
        <p>Mafix verwijdert de opgeslagen toegang. Je kunt later opnieuw koppelen.</p>
      </ConfirmDialog>
    </div>
  );
}
