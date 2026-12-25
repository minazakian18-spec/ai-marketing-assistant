"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { Fragment, useCallback, useEffect, useState } from "react";
import { ArrowRight, Code2, FileInput, Globe, Pause, Play, Plus, RefreshCw, Sheet, Unplug } from "lucide-react";
import { Menu } from "@/components/menu";
import { CtDialog } from "./ct-dialog";
import { NewsletterForms } from "./newsletter-forms";
import { mafixFields, mafixFieldLabel, sheetRef, type MafixField } from "@/lib/contact-import";

// Contacten → Bronnen: linked sources that keep the contacts up to date.
// Live: /api/contacts/sources (+ hourly cron /api/cron/contacts). Test mode:
// sources live in this browser only and a sync fetches nothing.

type Frequency = "daily" | "weekly";
export type SourceView = {
  id: string;
  kind: "google_sheet" | "webform";
  name: string;
  frequency: Frequency;
  active: boolean;
  publicKey: string | null;
  sheetId: string | null;
  mapping: Record<string, MafixField | ""> | null;
  newsletterFormId?: string | null;
  nextSyncAt: string;
  lastSyncAt: string | null;
  lastStatus: "ok" | "error" | "running" | null;
  lastError: string | null;
  lastResult: { added: number; updated: number; skipped: number } | null;
  createdAt: string;
};
type Form = { id: string; name: string; consent_text: string; double_opt_in: boolean };

const DEMO_KEY = "mafix.demo.contactSources";
const KIND: Record<SourceView["kind"], string> = { google_sheet: "Google Sheet", webform: "Websiteformulier" };
const when = (iso: string) => new Date(iso).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = !init ? await apiFetch(url) : await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Er ging iets mis. Probeer het opnieuw.");
  return d as T;
}

function embedCode(intake: string, key: string, form: Form | null) {
  const consent = form
    ? `
  <label>
    <input type="checkbox" name="consent" value="yes">
    ${form.consent_text.replace(/</g, "&lt;")}
  </label>`
    : "";
  return `<form action="${intake}" method="post">
  <input type="hidden" name="source" value="${key}">
  <label>Naam <input name="name" autocomplete="name"></label>
  <label>E-mailadres <input type="email" name="email" required autocomplete="email"></label>
  <label>Telefoon <input type="tel" name="phone" autocomplete="tel"></label>${consent}
  <!-- Laat dit veld leeg: het houdt spam tegen. -->
  <input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
  <button type="submit">Versturen</button>
</form>`;
}
const webhookCode = (intake: string, key: string) => `fetch("${intake}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    source: "${key}",
    email: "klant@voorbeeld.nl",
    name: "Voornaam Achternaam",
    phone: "0612345678",
    consent: false // true alleen als de bezoeker zelf het vinkje voor marketing aanzette
  })
});`;

export function SourcesPanel({ demo, business, onSynced, onMessage }: { demo: boolean; business: string; onSynced: () => void; onMessage: (m: string) => void }) {
  const [sources, setSources] = useState<SourceView[] | null>(() => lastAnswer<{ sources: SourceView[] }>("/api/contacts/sources")?.sources ?? null);
  const [intake, setIntake] = useState(() => lastAnswer<{ intake: string }>("/api/contacts/sources")?.intake || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState<"google_sheet" | "webform" | null>(null);
  const [embedFor, setEmbedFor] = useState<SourceView | null>(null);
  const [formsOpen, setFormsOpen] = useState(false);
  const [forms, setForms] = useState<Form[]>([]);

  // Functional updates: a sync right after linking must see the new source.
  const persistDemo = (update: (list: SourceView[]) => SourceView[]) =>
    setSources((prev) => {
      const next = update(prev || []);
      try {
        localStorage.setItem(DEMO_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  const load = useCallback(async () => {
    if (demo) {
      let list: SourceView[] = [];
      try {
        list = JSON.parse(localStorage.getItem(DEMO_KEY) || "[]");
      } catch {
        /* ignore */
      }
      setSources(Array.isArray(list) ? list : []);
      setIntake(window.location.origin + "/api/contacts/intake");
      return;
    }
    try {
      const d = await api<{ sources: SourceView[]; intake: string }>("/api/contacts/sources");
      setSources(d.sources);
      setIntake(d.intake);
      setError("");
    } catch (e) {
      setSources([]);
      setError((e as Error).message);
    }
  }, [demo]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (demo) return;
    apiFetch("/api/newsletter/forms")
      .then((r) => (r.ok ? r.json() : { forms: [] }))
      .then((d) => setForms((d.forms || []) as Form[]))
      .catch(() => {});
  }, [demo, formsOpen]);

  const replace = (s: SourceView) => setSources((list) => (list || []).map((x) => (x.id === s.id ? s : x)));

  async function syncNow(s: SourceView) {
    setBusy(s.id);
    try {
      if (demo) {
        const now = new Date().toISOString();
        persistDemo((list) => list.map((x) => (x.id === s.id ? { ...x, lastSyncAt: now, lastStatus: "ok", lastError: null, lastResult: { added: 0, updated: 0, skipped: 0 }, nextSyncAt: new Date(Date.now() + (x.frequency === "daily" ? 1 : 7) * 86400000).toISOString() } : x)));
        onMessage("Testmodus: er is niets opgehaald. Met een echt account haalt Mafix hier de nieuwe contacten op.");
        return;
      }
      const d = await api<{ result: SourceView["lastResult"]; source: SourceView }>(`/api/contacts/sources/${s.id}/sync`, { method: "POST" });
      replace(d.source);
      const r = d.result!;
      onMessage(`${s.name} gesynchroniseerd: ${r.added} toegevoegd, ${r.updated} bijgewerkt, ${r.skipped} overgeslagen.`);
      if (r.added || r.updated) onSynced();
    } catch (e) {
      onMessage((e as Error).message);
      void load();
    } finally {
      setBusy(null);
    }
  }
  async function patch(s: SourceView, body: Partial<Pick<SourceView, "frequency" | "active">>) {
    if (demo) return persistDemo((list) => list.map((x) => (x.id === s.id ? { ...x, ...body } : x)));
    try {
      replace((await api<{ source: SourceView }>(`/api/contacts/sources/${s.id}`, { method: "PATCH", body: JSON.stringify(body) })).source);
    } catch (e) {
      onMessage((e as Error).message);
    }
  }
  async function remove(s: SourceView) {
    if (!window.confirm(`${s.name} ontkoppelen? Mafix synchroniseert deze bron dan niet meer. Contacten die al zijn toegevoegd blijven staan.`)) return;
    if (demo) return persistDemo((list) => list.filter((x) => x.id !== s.id));
    try {
      await api(`/api/contacts/sources/${s.id}`, { method: "DELETE" });
      setSources((list) => (list || []).filter((x) => x.id !== s.id));
      onMessage(`${s.name} is ontkoppeld. Bestaande contacten zijn bewaard.`);
    } catch (e) {
      onMessage((e as Error).message);
    }
  }
  async function created(s: SourceView) {
    setAdding(null);
    if (demo) persistDemo((list) => [...list, s]);
    else setSources((list) => [...(list || []), s]);
    if (s.kind === "webform") setEmbedFor(s);
    else await syncNow(s);
  }

  return (
    <div className="ct-sources">
      <section className="ct-card">
        <header className="ct-card-head">
          <div>
            <h2>Gekoppelde bronnen</h2>
            <p>Mafix haalt nieuwe contacten automatisch op, standaard één keer per week. Nieuwe contacten krijgen de status &ldquo;Niet bevestigd&rdquo;: marketingmails gaan alleen naar mensen die zelf toestemming gaven.</p>
          </div>
        </header>
        {error && <p className="ct-alert">{error}</p>}
        {sources === null ? (
          <p className="ct-muted ct-pad">Bronnen laden…</p>
        ) : sources.length === 0 ? (
          <div className="ct-empty">
            <strong>Nog geen bronnen gekoppeld</strong>
            <p>Koppel hieronder een Google Sheet of het contactformulier van je website.</p>
          </div>
        ) : (
          <ul className="ct-source-list">
            {sources.map((s) => {
              const status = !s.active ? ["Gepauzeerd", "is-off"] : s.lastStatus === "error" ? ["Fout", "is-error"] : s.lastStatus === "running" || busy === s.id ? ["Bezig", "is-busy"] : s.lastSyncAt ? ["Actief", "is-ok"] : ["Wacht op eerste sync", "is-off"];
              return (
                <li key={s.id} className="ct-source-row">
                  <span className={"ct-source-icon kind-" + s.kind} aria-hidden="true">
                    {s.kind === "google_sheet" ? <Sheet size={18} /> : <Globe size={18} />}
                  </span>
                  <div className="ct-source-main">
                    <div className="ct-source-title">
                      <strong>{s.name}</strong>
                      <span className="ct-source-kind">{KIND[s.kind]}</span>
                      <span className={"ct-pill " + status[1]}>{status[0]}</span>
                    </div>
                    <p className="ct-source-meta">
                      {s.lastSyncAt ? `Laatste sync ${when(s.lastSyncAt)}` : "Nog niet gesynchroniseerd"}
                      {s.lastResult && s.lastStatus !== "error" && ` · ${s.lastResult.added} toegevoegd, ${s.lastResult.updated} bijgewerkt, ${s.lastResult.skipped} overgeslagen`}
                      {s.active && ` · volgende ${when(s.nextSyncAt)}`}
                    </p>
                    {s.lastStatus === "error" && s.lastError && <p className="ct-source-error">{s.lastError}</p>}
                  </div>
                  <label className="ct-select ct-source-freq">
                    <span className="sr-only">Synchronisatie van {s.name}</span>
                    <select value={s.frequency} onChange={(e) => void patch(s, { frequency: e.target.value as Frequency })}>
                      <option value="weekly">Wekelijks</option>
                      <option value="daily">Dagelijks</option>
                    </select>
                  </label>
                  <button type="button" className="button secondary" disabled={busy === s.id || !s.active} onClick={() => void syncNow(s)}>
                    <RefreshCw size={15} className={busy === s.id ? "ct-spin" : undefined} aria-hidden="true" />
                    {busy === s.id ? "Bezig…" : "Nu synchroniseren"}
                  </button>
                  <Menu
                    label={"Meer acties voor " + s.name}
                    className="ct-row-menu"
                    trigger={<span aria-hidden="true">⋯</span>}
                    items={[
                      ...(s.kind === "webform" ? [{ label: "Embed-code tonen", icon: <Code2 size={15} />, onSelect: () => setEmbedFor(s) }] : []),
                      s.active ? { label: "Pauzeren", icon: <Pause size={15} />, onSelect: () => void patch(s, { active: false }) } : { label: "Hervatten", icon: <Play size={15} />, onSelect: () => void patch(s, { active: true }) },
                      { type: "separator" as const },
                      { label: "Ontkoppelen", icon: <Unplug size={15} />, danger: true, onSelect: () => void remove(s) },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="ct-card">
        <header className="ct-card-head">
          <div>
            <h2>Bron toevoegen</h2>
            <p>Mafix leest alleen bronnen die van jou zijn. Contactgegevens van andere websites worden nooit verzameld.</p>
          </div>
        </header>
        <div className="ct-add-grid">
          <button type="button" className="ct-add-card" onClick={() => setAdding("google_sheet")}>
            <span className="ct-source-icon kind-google_sheet" aria-hidden="true">
              <Sheet size={18} />
            </span>
            <strong>Google Sheet</strong>
            <span>Een sheet met klanten die je bijhoudt. Mafix leest hem met de deellink.</span>
            <span className="ct-add-link">
              Koppelen <ArrowRight size={14} aria-hidden="true" />
            </span>
          </button>
          <button type="button" className="ct-add-card" onClick={() => setAdding("webform")}>
            <span className="ct-source-icon kind-webform" aria-hidden="true">
              <Globe size={18} />
            </span>
            <strong>Contactformulier op je website</strong>
            <span>Mafix maakt een formulier of webhook. Inzendingen komen vanzelf bij je contacten.</span>
            <span className="ct-add-link">
              Koppelen <ArrowRight size={14} aria-hidden="true" />
            </span>
          </button>
          <button type="button" className="ct-add-card" onClick={() => setFormsOpen(true)}>
            <span className="ct-source-icon kind-newsletter" aria-hidden="true">
              <FileInput size={18} />
            </span>
            <strong>Nieuwsbriefaanmelding</strong>
            <span>Aanmeldformulier met toestemming en bevestiging per e-mail. Aanmeldingen zijn direct zichtbaar.</span>
            <span className="ct-add-link">
              Formulieren beheren <ArrowRight size={14} aria-hidden="true" />
            </span>
          </button>
          <div className="ct-add-card is-soon" aria-disabled="true">
            <span className="ct-source-icon" aria-hidden="true">
              <Plus size={18} />
            </span>
            <strong>Meer bronnen</strong>
            <span>Later kun je hier ook andere systemen koppelen, zoals je kassa of webshop.</span>
            <span className="ct-pill is-off">Binnenkort</span>
          </div>
        </div>
      </section>

      {adding === "google_sheet" && <SheetDialog demo={demo} onClose={() => setAdding(null)} onCreated={created} />}
      {adding === "webform" && <WebformDialog demo={demo} forms={forms} onClose={() => setAdding(null)} onCreated={created} />}
      {embedFor && (
        <EmbedDialog
          source={embedFor}
          intake={intake}
          form={forms.find((f) => f.id === embedFor.newsletterFormId) || null}
          onClose={() => setEmbedFor(null)}
        />
      )}
      {formsOpen && <NewsletterForms business={business} canEdit onClose={() => setFormsOpen(false)} />}
    </div>
  );
}

function demoSource(kind: SourceView["kind"], name: string, frequency: Frequency, mapping: SourceView["mapping"] = null): SourceView {
  return {
    id: "demo-" + crypto.randomUUID(),
    kind,
    name,
    frequency,
    active: true,
    publicKey: kind === "webform" ? "demo" + crypto.randomUUID().replace(/-/g, "") : null,
    sheetId: null,
    mapping,
    nextSyncAt: new Date().toISOString(),
    lastSyncAt: null,
    lastStatus: null,
    lastError: null,
    lastResult: null,
    createdAt: new Date().toISOString(),
  };
}

function SheetDialog({ demo, onClose, onCreated }: { demo: boolean; onClose: () => void; onCreated: (s: SourceView) => void }) {
  const [step, setStep] = useState<"link" | "map">("link");
  const [name, setName] = useState("Google Sheet");
  const [url, setUrl] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [preview, setPreview] = useState<{ headers: string[]; rows: number; mapping: Record<string, MafixField | ""> } | null>(null);
  const [mapping, setMapping] = useState<Record<string, MafixField | "">>({});
  const [permission, setPermission] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function readColumns() {
    setError("");
    if (!sheetRef(url)) return setError("Plak de link van een Google Sheet (docs.google.com/spreadsheets/…).");
    setBusy(true);
    try {
      const p = demo
        ? { headers: ["Voornaam", "Achternaam", "E-mail", "Telefoon"], rows: 0, mapping: { Voornaam: "firstName", Achternaam: "lastName", "E-mail": "email", Telefoon: "phone" } as Record<string, MafixField | ""> }
        : await api<{ headers: string[]; rows: number; mapping: Record<string, MafixField | ""> }>("/api/contacts/sources/preview", { method: "POST", body: JSON.stringify({ url }) });
      setPreview(p);
      setMapping(p.mapping);
      setStep("map");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setError("");
    if (!Object.values(mapping).includes("email")) return setError("Koppel minimaal één kolom aan E-mailadres.");
    if (!permission) return setError("Bevestig dat je deze contactgegevens mag gebruiken.");
    setBusy(true);
    try {
      if (demo) return onCreated(demoSource("google_sheet", name.trim() || "Google Sheet", frequency, mapping));
      const d = await api<{ source: SourceView }>("/api/contacts/sources", { method: "POST", body: JSON.stringify({ kind: "google_sheet", name: name.trim() || "Google Sheet", url, mapping, frequency, permission: true }) });
      onCreated(d.source);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <CtDialog
      open
      onClose={onClose}
      title="Google Sheet koppelen"
      description={step === "link" ? "Stap 1 van 2 · Link van je sheet" : "Stap 2 van 2 · Kolommen en toestemming"}
      footer={
        <>
          <button type="button" className="button secondary" onClick={step === "map" ? () => setStep("link") : onClose}>
            {step === "map" ? "Terug" : "Annuleren"}
          </button>
          <button type="button" className="button primary" disabled={busy} onClick={() => void (step === "link" ? readColumns() : save())}>
            {busy ? "Bezig…" : step === "link" ? "Kolommen ophalen" : "Koppelen en synchroniseren"}
          </button>
        </>
      }
    >
      {step === "link" ? (
        <div className="ct-form">
          <label>
            Naam van deze bron
            <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Bijv. Klantenlijst" />
          </label>
          <label>
            Link naar de Google Sheet
            <input value={url} inputMode="url" onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" />
          </label>
          <ol className="ct-steps">
            <li>Open je sheet en klik op <strong>Delen</strong>.</li>
            <li>Kies bij Algemene toegang: <strong>Iedereen met de link</strong> · Lezer.</li>
            <li>Zet in de eerste rij kolomnamen, zoals Voornaam, Achternaam, E-mail en Telefoon.</li>
          </ol>
          <p className="ct-muted">Mafix leest alleen het eerste tabblad van de link (of het tabblad in de link) en wijzigt niets in je sheet.</p>
          {demo && <p className="ct-muted">Testmodus: Mafix leest de sheet niet echt en toont voorbeeldkolommen.</p>}
        </div>
      ) : (
        <div className="ct-form">
          <p className="ct-muted">{demo ? "Voorbeeldkolommen in de testmodus." : `${preview?.rows ?? 0} rijen gevonden.`} Koppel elke kolom aan een Mafix-veld.</p>
          <div className="ct-mapping">
            {preview?.headers.map((h) => (
              <Fragment key={h}>
                <span className="ct-mapping-col">{h || "(zonder naam)"}</span>
                <ArrowRight size={14} aria-hidden="true" />
                <select aria-label={"Koppeling voor kolom " + h} value={mapping[h] || ""} onChange={(e) => setMapping({ ...mapping, [h]: e.target.value as MafixField | "" })}>
                  <option value="">Niet gebruiken</option>
                  {mafixFields.map((f) => (
                    <option key={f} value={f}>
                      {mafixFieldLabel[f]}
                    </option>
                  ))}
                </select>
              </Fragment>
            ))}
          </div>
          <label>
            Synchroniseren
            <select value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
              <option value="weekly">Wekelijks (aanbevolen)</option>
              <option value="daily">Dagelijks</option>
            </select>
          </label>
          <label className="ct-check">
            <input type="checkbox" checked={permission} onChange={(e) => setPermission(e.target.checked)} />
            <span>
              Ik bevestig dat ik deze contactgegevens mag gebruiken: de mensen in deze sheet hebben hun gegevens zelf aan ons bedrijf gegeven. Ze krijgen de status &ldquo;Niet bevestigd&rdquo; en ontvangen geen marketingmails zonder eigen toestemming.
            </span>
          </label>
        </div>
      )}
      {error && <p className="ct-alert">{error}</p>}
    </CtDialog>
  );
}

function WebformDialog({ demo, forms, onClose, onCreated }: { demo: boolean; forms: Form[]; onClose: () => void; onCreated: (s: SourceView) => void }) {
  const [name, setName] = useState("Contactformulier website");
  const [frequency, setFrequency] = useState<Frequency>("weekly");
  const [formId, setFormId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    setError("");
    try {
      if (demo) return onCreated(demoSource("webform", name.trim() || "Websiteformulier", frequency));
      const d = await api<{ source: SourceView }>("/api/contacts/sources", { method: "POST", body: JSON.stringify({ kind: "webform", name: name.trim() || "Websiteformulier", frequency, ...(formId ? { newsletterFormId: formId } : {}) }) });
      onCreated(d.source);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <CtDialog
      open
      onClose={onClose}
      title="Contactformulier van je website"
      description="Mafix maakt een formulier en een webhook. Plaats een van beide op je eigen website."
      footer={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            Annuleren
          </button>
          <button type="button" className="button primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Bezig…" : "Code maken"}
          </button>
        </>
      }
    >
      <div className="ct-form">
        <label>
          Naam van deze bron
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Nieuwe inzendingen verwerken
          <select value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
            <option value="weekly">Wekelijks (aanbevolen)</option>
            <option value="daily">Dagelijks</option>
          </select>
        </label>
        <label>
          Vinkje voor marketingtoestemming
          <select value={formId} onChange={(e) => setFormId(e.target.value)}>
            <option value="">Geen vinkje: alleen contactgegevens</option>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                Toestemming via aanmeldformulier &ldquo;{f.name}&rdquo;
              </option>
            ))}
          </select>
        </label>
        <p className="ct-muted">
          Met een vinkje legt Mafix de toestemming vast zoals bij een nieuwsbriefaanmelding{forms.length ? "" : " (maak daarvoor eerst een aanmeldformulier)"}. Zonder vinkje krijgen inzenders geen marketingmails.
        </p>
      </div>
      {error && <p className="ct-alert">{error}</p>}
    </CtDialog>
  );
}

function EmbedDialog({ source, intake, form, onClose }: { source: SourceView; intake: string; form: Form | null; onClose: () => void }) {
  const [tab, setTab] = useState<"html" | "webhook">("html");
  const [copied, setCopied] = useState(false);
  const code = tab === "html" ? embedCode(intake, source.publicKey || "", form) : webhookCode(intake, source.publicKey || "");
  return (
    <CtDialog
      open
      wide
      onClose={onClose}
      title={"Code voor " + source.name}
      description="Plaats het formulier op je website, of stuur inzendingen van je eigen formulier door met de webhook."
      footer={
        <>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(code).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              });
            }}
          >
            {copied ? "Gekopieerd" : "Code kopiëren"}
          </button>
          <button type="button" className="button primary" onClick={onClose}>
            Klaar
          </button>
        </>
      }
    >
      <div className="ct-seg-switch" role="tablist" aria-label="Soort code">
        <button type="button" role="tab" aria-selected={tab === "html"} onClick={() => setTab("html")}>
          HTML-formulier
        </button>
        <button type="button" role="tab" aria-selected={tab === "webhook"} onClick={() => setTab("webhook")}>
          Webhook
        </button>
      </div>
      <pre className="ct-code">
        <code>{code}</code>
      </pre>
      <p className="ct-muted">
        Webhook-adres: <code>{intake}</code>. Velden: source, email (verplicht), name of first_name en last_name, phone, company en consent. Inzendingen verschijnen bij de volgende synchronisatie in Contacten.
      </p>
      <p className="ct-muted">Ontkoppel je deze bron, dan werkt de code niet meer.</p>
    </CtDialog>
  );
}
