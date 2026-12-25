"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useCallback, useEffect, useRef, useState } from "react";
import { CardTable } from "@/components/mobile/card-table";
import { AlertTriangle, Check, Clapperboard, X } from "lucide-react";
import { Badge } from "@/components/ui";
import { ColumnChart } from "@/components/ads/ads-chart";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { DEFAULT_MEDIA_SETTINGS, MEDIA_PLAN_LABEL, settingsError, type MediaSettings } from "@/lib/media-pricing";
import { VIDEO_MODELS, VOICE_MODELS } from "@/lib/media-models";
import "@/app/ads-module.css";
import "@/app/media-studio.css";
import { Retry } from "@/components/retry";

// Beheer → Video & Voice: provisional settings, provider keys (set or not,
// never the value), costs per provider / model / customer, credits, open
// reservations, failures and warnings. Registered data only.

type Overview = {
  ready: boolean;
  settings: MediaSettings & { ready: boolean };
  keys: { higgsfield: boolean; elevenlabs: boolean; webhook: boolean; ffmpeg: boolean };
  totals?: { revenueEur: number; mediaUsd: number; textUsd: number; costEur: number; contributionEur: number; credits: number; jobs: number; failed: number; budgetUsedPct: number | null; usdPerCreditActual: number | null };
  providers: { provider: string; usd: number; jobs: number }[];
  models?: { model: string; provider: string; usd: number; jobs: number; credits: number; failed: number }[];
  days?: { date: string; usd: number; credits: number; jobs: number }[];
  open?: { count: number; credits: number; maxUsd: number; oldest: string | null };
  failed?: { id: string; workspace: string; model: string; error: string | null; at: string }[];
  customers?: { id: string; name: string; revenueEur: number; mediaUsd: number; textUsd: number; costEur: number; contributionEur: number; credits: number; jobs: number; warnings: string[] }[];
};

const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
const usd = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const num = new Intl.NumberFormat("nl-NL");
const MODEL = Object.fromEntries([...VIDEO_MODELS.map((m) => [m.id, m.label + " (" + m.mode.replace(/-/g, " ") + ")"]), ...VOICE_MODELS.map((m) => [m.id, "ElevenLabs " + m.label])]);

const settingsOf = (d: Overview): MediaSettings => {
  const { ready: _ready, ...settings } = d.settings;
  void _ready;
  return settings;
};

export function MediaAdmin({ workspaces }: { workspaces: { id: string; name: string }[] }) {
  const [data, setData] = useState<Overview | null>(() => lastAnswer<Overview>("/api/admin/media") ?? null);
  const [error, setError] = useState("");
  const [form, setForm] = useState<MediaSettings>(() => (data ? settingsOf(data) : DEFAULT_MEDIA_SETTINGS));
  const typed = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [confirmOn, setConfirmOn] = useState(false);
  const [adj, setAdj] = useState({ workspaceId: "", amount: "", note: "" });
  const [adjMsg, setAdjMsg] = useState("");

  const edit = (next: MediaSettings) => {
    typed.current = true;
    setForm(next);
  };
  const load = useCallback(async () => {
    const r = await apiFetch("/api/admin/media");
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(body.error || "Laden is niet gelukt.");
      return;
    }
    setError("");
    setData(body);
    // Refreshed behind a form that is already on screen: never over what was typed.
    if (!typed.current) setForm(settingsOf(body));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function save(next = form) {
    const err = settingsError(next);
    if (err) {
      setSaved(err);
      return;
    }
    setSaving(true);
    setSaved("");
    const r = await fetch("/api/admin/media", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
    const body = await r.json().catch(() => ({}));
    setSaving(false);
    setSaved(r.ok ? "Opgeslagen." : body.error || "Opslaan is niet gelukt.");
    if (!r.ok) return;
    typed.current = false;
    void load();
  }
  async function adjust() {
    setAdjMsg("");
    const r = await fetch("/api/admin/media/adjust", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId: adj.workspaceId, amount: Number(adj.amount), note: adj.note }) });
    const body = await r.json().catch(() => ({}));
    setAdjMsg(r.ok ? `Aangepast. Nieuw saldo: ${body.balance} credits.` : body.error || "Aanpassen is niet gelukt.");
    if (r.ok) setAdj({ workspaceId: adj.workspaceId, amount: "", note: "" });
  }
  const num2 = (k: keyof MediaSettings) => (e: React.ChangeEvent<HTMLInputElement>) => edit({ ...form, [k]: e.target.value === "" ? NaN : Number(e.target.value.replace(",", ".")) });

  if (error)
    return (
      <section className="ui-card admin-card">
        <h2>Video &amp; Voice</h2>
        <p className="form-error">
          {error} <Retry onRetry={load} />
        </p>
      </section>
    );
  if (!data) return <div className="admin-skeleton" aria-busy="true" aria-label="Video & Voice laden" />;
  const t = data.totals;

  return (
    <section className="ui-card admin-card mdx-admin" aria-labelledby="mdx-admin-title">
      <header className="admin-card-head">
        <h2 id="mdx-admin-title">
          <Clapperboard size={16} aria-hidden="true" /> Video &amp; Voice
        </h2>
        <Badge tone={data.settings.enabled ? "success" : "neutral"}>{data.settings.enabled ? "Aan" : "Uit"}</Badge>
      </header>

      <ul className="mdx-keys" aria-label="Koppelingen op de server">
        {(
          [
            ["Higgsfield-sleutel", data.keys.higgsfield],
            ["ElevenLabs-sleutel", data.keys.elevenlabs],
            ["Higgsfield-webhookgeheim", data.keys.webhook],
            ["FFmpeg (samenvoegen)", data.keys.ffmpeg],
            ["Database-update", data.ready],
          ] as const
        ).map(([label, on]) => (
          <li key={label} className={on ? "is-on" : ""}>
            {on ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />} {label}
            <span className="sr-only">{on ? " ingesteld" : " ontbreekt"}</span>
          </li>
        ))}
      </ul>

      {!data.ready ? (
        <p className="muted">Voer eerst migratie 20261211090000_media_credits.sql uit (eerst op staging). Tot die tijd kan niemand video of voice maken en wordt er niets afgeschreven.</p>
      ) : (
        <>
          {t && (
            <ul className="adm-stats mdx-admin-stats">
              <li>
                <span>Omzet abonnementen (maand)</span>
                <strong>{eur.format(t.revenueEur)}</strong>
              </li>
              <li>
                <span>API-kosten deze maand</span>
                <strong>{eur.format(t.costEur)}</strong>
                <small>
                  Media {usd.format(t.mediaUsd)} · tekst {usd.format(t.textUsd)}
                </small>
              </li>
              <li className={t.contributionEur < 0 ? "is-warn" : ""}>
                <span>Bijdrage na API-kosten</span>
                <strong>{eur.format(t.contributionEur)}</strong>
              </li>
              <li>
                <span>Media-credits verbruikt</span>
                <strong>{num.format(t.credits)}</strong>
                <small>
                  {t.jobs} klaar · {t.failed} mislukt
                  {t.usdPerCreditActual !== null ? ` · ${usd.format(t.usdPerCreditActual)} per credit` : ""}
                </small>
              </li>
              <li className={(t.budgetUsedPct || 0) >= 80 ? "is-warn" : ""}>
                <span>Maandbudget media</span>
                <strong>{t.budgetUsedPct !== null ? t.budgetUsedPct.toLocaleString("nl-NL") + "%" : "—"}</strong>
                <small>van {usd.format(data.settings.globalMonthlyBudgetUsd)}</small>
              </li>
              <li className={data.open?.count ? "is-warn" : ""}>
                <span>Open reserveringen</span>
                <strong>{data.open?.count || 0}</strong>
                <small>
                  {data.open?.credits || 0} credits · max. {usd.format(data.open?.maxUsd || 0)}
                </small>
              </li>
            </ul>
          )}

          {data.days && (
            <div className="mdx-admin-block">
              <h3>Media-kosten per dag (30 dagen, USD)</h3>
              <ColumnChart label="Media-kosten per dag" points={data.days.map((d) => ({ key: d.date, label: new Date(d.date).toLocaleDateString("nl-NL", { day: "numeric", month: "short" }), value: d.usd }))} format={(v) => usd.format(v)} axisFormat={(v) => "$" + v.toFixed(v < 1 ? 2 : 0)} height={180} />
            </div>
          )}

          <div className="mdx-admin-grid">
            <div className="mdx-admin-block">
              <h3>Per provider en model (deze maand)</h3>
              {data.models?.length ? (
                <div className="mdx-table-wrap">
                  <CardTable className="mdx-table">
                    <thead>
                      <tr>
                        <th scope="col">Model</th>
                        <th scope="col" className="is-num">
                          Klaar
                        </th>
                        <th scope="col" className="is-num">
                          Mislukt
                        </th>
                        <th scope="col" className="is-num">
                          Credits
                        </th>
                        <th scope="col" className="is-num">
                          Kosten
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.models.map((m) => (
                        <tr key={m.model}>
                          <td>
                            {MODEL[m.model] || m.model}
                            <small className="mdx-sub">{m.provider}</small>
                          </td>
                          <td className="is-num">{m.jobs}</td>
                          <td className="is-num">{m.failed}</td>
                          <td className="is-num">{m.credits}</td>
                          <td className="is-num">{usd.format(m.usd)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </CardTable>
                </div>
              ) : (
                <p className="muted">Nog geen opdrachten deze maand.</p>
              )}
            </div>
            <div className="mdx-admin-block">
              <h3>Mislukt (laatste)</h3>
              {data.failed?.length ? (
                <ul className="admin-audit">
                  {data.failed.slice(0, 8).map((f) => (
                    <li key={f.id}>
                      <time dateTime={f.at}>{new Date(f.at).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                      <span>
                        {f.workspace} · {MODEL[f.model] || f.model}: {f.error || "onbekend"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Geen mislukte opdrachten deze maand.</p>
              )}
            </div>
          </div>

          <div className="mdx-admin-block">
            <h3>Per klant (deze maand)</h3>
            {data.customers?.length ? (
              <div className="mdx-table-wrap">
                <CardTable className="mdx-table">
                  <thead>
                    <tr>
                      <th scope="col">Klant</th>
                      <th scope="col" className="is-num">
                        Omzet
                      </th>
                      <th scope="col" className="is-num">
                        API-kosten
                      </th>
                      <th scope="col" className="is-num">
                        Bijdrage
                      </th>
                      <th scope="col" className="is-num">
                        Credits
                      </th>
                      <th scope="col" className="is-text">Let op</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.customers.map((c) => (
                      <tr key={c.id}>
                        <td>{c.name}</td>
                        <td className="is-num">{eur.format(c.revenueEur)}</td>
                        <td className="is-num">{eur.format(c.costEur)}</td>
                        <td className={"is-num" + (c.contributionEur < 0 ? " is-bad" : "")}>{eur.format(c.contributionEur)}</td>
                        <td className="is-num">{c.credits}</td>
                        <td className="is-text">
                          {c.warnings.length ? (
                            <span className="mdx-warn">
                              <AlertTriangle size={13} aria-hidden="true" /> {c.warnings.join(" · ")}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </CardTable>
              </div>
            ) : (
              <p className="muted">Nog geen klanten met omzet of kosten deze maand.</p>
            )}
            <p className="mdx-hint">Omzet = maandprijs volgens het abonnement (jaarlijks: met korting per maand); proefperiodes tellen als € 0. API-kosten = geregistreerde kosten van media én tekst-AI, omgerekend met de koers uit de instellingen.</p>
          </div>
        </>
      )}

      <details className="mdx-admin-block mdx-admin-settings">
        <summary>Instellingen (voorlopig, niet definitief)</summary>
        <p className="mdx-hint">Wijzig hier geen prijsplannen: dit zijn alleen de media-credits per plan en de rekenregels. Betaalde generatie staat uit tot je hem hier aanzet.</p>
        <div className="mdx-admin-form">
          {(["starter", "growth", "autopilot"] as const).map((p) => (
            <label key={p}>
              Credits per maand · {MEDIA_PLAN_LABEL[p]}
              <input type="number" min={0} step={1} value={Number.isNaN(form.planCredits[p]) ? "" : form.planCredits[p]} onChange={(e) => edit({ ...form, planCredits: { ...form.planCredits, [p]: Number(e.target.value) } })} />
            </label>
          ))}
          <label>
            Doel: API-kosten per credit (€)
            <input type="number" min={0.001} step={0.005} value={form.eurPerCredit} onChange={num2("eurPerCredit")} />
          </label>
          <label>
            Veiligheidsmarge (× providerprijs)
            <input type="number" min={1} max={3} step={0.05} value={form.safetyMargin} onChange={num2("safetyMargin")} />
          </label>
          <label>
            Wisselkoers (€ per $)
            <input type="number" min={0.1} step={0.01} value={form.eurPerUsd} onChange={num2("eurPerUsd")} />
          </label>
          <label>
            Daglimiet per klant (credits, 0 = geen)
            <input type="number" min={0} step={1} value={form.dailyCreditLimit} onChange={num2("dailyCreditLimit")} />
          </label>
          <label>
            Maandbudget alle klanten ($)
            <input type="number" min={0} step={1} value={form.globalMonthlyBudgetUsd} onChange={num2("globalMonthlyBudgetUsd")} />
          </label>
          <label>
            Plafond bij onbekende prijs ($/sec)
            <input type="number" min={0.01} step={0.05} value={form.unknownUsdPerSecond} onChange={num2("unknownUsdPerSecond")} />
          </label>
          <label>
            Gelijktijdige opdrachten per klant
            <input type="number" min={1} max={20} step={1} value={form.maxActiveJobs} onChange={num2("maxActiveJobs")} />
          </label>
        </div>
        <div className="mdx-admin-actions">
          <button type="button" className="button secondary" disabled={saving} onClick={() => void save()}>
            Instellingen opslaan
          </button>
          {form.enabled ? (
            <button type="button" className="button secondary" disabled={saving} onClick={() => void save({ ...form, enabled: false })}>
              Betaalde generatie uitzetten
            </button>
          ) : (
            <button type="button" className="button primary" disabled={saving || !data.ready} onClick={() => setConfirmOn(true)}>
              Betaalde generatie aanzetten
            </button>
          )}
          {saved && <small role="status">{saved}</small>}
        </div>
      </details>

      <details className="mdx-admin-block">
        <summary>Credits van een klant corrigeren</summary>
        <div className="mdx-admin-form">
          <label>
            Werkruimte
            <select value={adj.workspaceId} onChange={(e) => setAdj({ ...adj, workspaceId: e.target.value })}>
              <option value="">Kies…</option>
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Aantal (bijv. 25 of -10)
            <input type="number" step={1} value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} />
          </label>
          <label>
            Reden
            <input type="text" maxLength={200} value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} placeholder="Bijv. compensatie mislukte video" />
          </label>
        </div>
        <div className="mdx-admin-actions">
          <button type="button" className="button secondary" disabled={!adj.workspaceId || !Number(adj.amount) || adj.note.trim().length < 3 || !data.ready} onClick={() => void adjust()}>
            Credits aanpassen
          </button>
          {adjMsg && <small role="status">{adjMsg}</small>}
        </div>
      </details>

      <ConfirmDialog
        open={confirmOn}
        title="Betaalde generatie aanzetten?"
        confirmLabel="Aanzetten"
        onClose={() => setConfirmOn(false)}
        onConfirm={() => {
          setConfirmOn(false);
          void save({ ...form, enabled: true });
        }}
      >
        Klanten kunnen dan video&apos;s en voice-overs maken. Elke opdracht kost Mafix echt geld bij Higgsfield of ElevenLabs, tot het maandbudget van {usd.format(form.globalMonthlyBudgetUsd)}. Zet dit pas aan na een test met een vastgesteld testbudget.
      </ConfirmDialog>
    </section>
  );
}
