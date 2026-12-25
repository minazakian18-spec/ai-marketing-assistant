"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Search, ShieldCheck } from "lucide-react";
import { EmptyState, Badge } from "@/components/ui";
import { PageLayout } from "@/components/page-layout";
import { ApplicationsAdmin } from "@/components/admin/applications-admin";
import { WorkspaceDetail } from "@/components/admin/workspace-detail";
import { MediaAdmin } from "@/components/admin/media-admin";
import { PLANS } from "@/lib/plans";
import type { AccessState } from "@/lib/access-state";
import { ACCESS_LABEL, ACCESS_TONE } from "@/components/admin/access-label";
import { Retry } from "@/components/retry";

// Mafix administration (public.platform_admins only; the server refuses
// everyone else). Overview first; details of a customer (subscription,
// price, tokens, invoices, events and access) open after a click.
type Row = {
  id: string;
  name: string;
  state: AccessState;
  lastDay: string | null;
  pendingMembers: number;
  aiLimit: number | null;
  priceCents?: number | null;
  plan?: string | null;
  unpaidInvoices?: number;
  createdAt: string;
  ownerEmail: string | null;
  tokensThisMonth: number;
  costUsdThisMonth?: number;
  billing?: string;
  integrations?: { connected: string[]; attention: string[] };
};
const BILLING: Record<string, string> = { beta: "Beta", active: "Actief", trialing: "Proefperiode", past_due: "Betaling mislukt", incomplete: "Niet afgerond", canceled: "Opgezegd" };
const waits = (r: Row) => r.state === "pending" || r.pendingMembers > 0;
const date = (day: string) => new Date(day + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
const fmt = new Intl.NumberFormat("nl-NL");
const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export default function AdminPage() {
  const [rows, setRows] = useState<Row[] | null>(() => lastAnswer<{ workspaces: Row[] }>("/api/admin/workspaces")?.workspaces ?? null);
  const [error, setError] = useState("");
  const [denied, setDenied] = useState(false);
  const [diagnostics, setDiagnostics] = useState<{ event: string; at: string }[]>(() => lastAnswer<{ webhookDiagnostics?: { event: string; at: string }[] }>("/api/admin/workspaces")?.webhookDiagnostics || []);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "waiting" | "attention" | "unpaid">("all");
  const load = useCallback(async () => {
    const r = await apiFetch("/api/admin/workspaces");
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(r.status === 403 ? "Deze pagina is alleen voor Mafix-beheerders." : body.error || "Laden is niet gelukt.");
      setDenied(r.status === 403);
      setRows([]);
      return;
    }
    setError("");
    setRows(body.workspaces);
    setDiagnostics(body.webhookDiagnostics || []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const price = (r: Row) => (r.priceCents != null ? r.priceCents / 100 : r.plan && PLANS[r.plan as keyof typeof PLANS] ? PLANS[r.plan as keyof typeof PLANS].monthlyPrice : 0);
  const stats = useMemo(() => {
    const list = rows || [];
    return {
      customers: list.filter((r) => r.state === "active").length,
      pending: list.filter(waits).length,
      unpaid: list.reduce((s, r) => s + (r.unpaidInvoices || 0), 0),
      mrr: list.filter((r) => r.state === "active" && r.billing !== "beta").reduce((s, r) => s + price(r), 0),
    };
  }, [rows]);
  // Who waits for a decision comes first.
  const shown = [...(rows || [])].sort((a, b) => Number(waits(b)) - Number(waits(a))).filter((r) => {
    const q = query.trim().toLowerCase();
    if (q && !(r.name + " " + (r.ownerEmail || "")).toLowerCase().includes(q)) return false;
    if (filter === "waiting") return waits(r);
    if (filter === "attention") return waits(r) || !!r.integrations?.attention.length || r.billing === "past_due";
    if (filter === "unpaid") return (r.unpaidInvoices || 0) > 0;
    return true;
  });

  return (
    <PageLayout title="Beheer" subtitle="Aanvragen, toegang, abonnementen en facturen op één plek." className="admin-page adm">
      {error && (
        <p className="form-error" role="alert">
          {error} {!denied && <Retry onRetry={load} />}
        </p>
      )}

      {!error && (
        <ul className="adm-stats">
          <li>
            <span>Actieve klanten</span>
            <strong>{rows ? stats.customers : <span className="ui-skeleton adm-stat-skeleton" />}</strong>
          </li>
          <li>
            <span>Wacht op goedkeuring</span>
            <strong>{rows ? stats.pending : <span className="ui-skeleton adm-stat-skeleton" />}</strong>
          </li>
          <li className={stats.unpaid ? "is-warn" : ""}>
            <span>Openstaande facturen</span>
            <strong>{rows ? stats.unpaid : <span className="ui-skeleton adm-stat-skeleton" />}</strong>
          </li>
          <li>
            <span>Omzet per maand</span>
            <strong>{rows ? euro.format(stats.mrr) : <span className="ui-skeleton adm-stat-skeleton" />}</strong>
          </li>
        </ul>
      )}

      {!error && <ApplicationsAdmin onOpenAccount={setSelected} refresh={rows} />}

      {rows === null ? (
        <div className="admin-skeleton" aria-busy="true" aria-label="Laden" />
      ) : !rows.length ? (
        !error && <EmptyState icon={<ShieldCheck size={18} />} title="Nog geen klanten" />
      ) : (
        <section className="ui-card admin-card">
          <header className="admin-card-head adm-list-head">
            <h2>Klanten</h2>
            <div className="adm-filters">
              <label className="adm-search">
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Zoek een klant</span>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Zoek op naam of e-mail" />
              </label>
              <select aria-label="Filter" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
                <option value="all">Alle klanten</option>
                <option value="waiting">Wacht op goedkeuring</option>
                <option value="attention">Heeft aandacht nodig</option>
                <option value="unpaid">Factuur open</option>
              </select>
            </div>
          </header>
          <ul className="adm-customers">
            {shown.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setSelected(r.id)}>
                  <span className="adm-avatar" aria-hidden="true">
                    {r.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="adm-who">
                    <strong>{r.name}</strong>
                    <small>{r.ownerEmail || "Eigenaar onbekend"}</small>
                  </span>
                  <span className="adm-plan">
                    {r.plan ? PLANS[r.plan as keyof typeof PLANS]?.name || r.plan : "Beta"}
                    <small>
                      {BILLING[r.billing || "beta"]}
                      {price(r) ? " · " + euro.format(price(r)) + "/mnd" : ""}
                    </small>
                  </span>
                  <span className="adm-usage">
                    {fmt.format(r.tokensThisMonth)}
                    <small>tokens deze maand</small>
                  </span>
                  <span className="adm-badges">
                    <Badge tone={ACCESS_TONE[r.state]}>{ACCESS_LABEL[r.state] + (r.state === "active" && r.lastDay ? " t/m " + date(r.lastDay) : "")}</Badge>
                    {r.pendingMembers > 0 && <Badge tone="warn">{r.pendingMembers === 1 ? "Collega wacht" : r.pendingMembers + " collega's wachten"}</Badge>}
                    {(r.unpaidInvoices || 0) > 0 && <Badge tone="warn">{r.unpaidInvoices} open</Badge>}
                    {!!r.integrations?.attention.length && <Badge tone="warn">Koppeling</Badge>}
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className="adm-chevron" />
                </button>
              </li>
            ))}
            {!shown.length && <li className="adm-none">Geen klanten gevonden.</li>}
          </ul>
        </section>
      )}

      {!error && rows !== null && <MediaAdmin workspaces={rows.map((r) => ({ id: r.id, name: r.name }))} />}

      {!error && rows !== null && (
        <details className="ui-card admin-card adm-diag">
          <summary>Meta-webhooks (diagnose)</summary>
          {diagnostics.length ? (
            <ul className="admin-audit">
              {diagnostics.map((d, i) => (
                <li key={i}>
                  <time dateTime={d.at}>{new Date(d.at).toLocaleString("nl-NL", { dateStyle: "short", timeStyle: "medium" })}</time>
                  <code>{d.event}</code>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nog geen webhook van Meta ontvangen sinds de diagnose actief is.</p>
          )}
        </details>
      )}

      {selected && <WorkspaceDetail id={selected} onClose={() => setSelected(null)} onChanged={() => void load()} />}
    </PageLayout>
  );
}
