"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { invalidateConnections } from "@/lib/connections-client";
import { GoogleMark } from "@/components/auth/google-button";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Circle, AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { isBrowserDemo } from "@/lib/demo";
import { Loading, Retry } from "@/components/retry";

// One Google account for all of Mafix: one consent screen (minimal scopes),
// per service a tick and its status, one disconnect that also revokes the
// access at Google. Server: src/lib/server/google-account.ts.

type Service = { provider: string; label: string; purpose: string; href: string; status: string; granted: boolean };
type Status = { connected: boolean; email: string | null; services: Service[] };

const LABEL: Record<string, string> = {
  connected: "Werkt",
  selection_required: "Kies een locatie",
  api_access_required: "Wacht op Google",
  reconnect_required: "Opnieuw verbinden",
  permission_missing: "Geen toestemming",
  error: "Fout",
  disconnected: "Niet verbonden",
};

export function GoogleAccountCard({ onNotice, openManage = false }: { onNotice: (message: string) => void; openManage?: boolean }) {
  const demo = isBrowserDemo();
  const [status, setStatus] = useState<Status | null>(() => lastAnswer<Status>("/api/integrations/google/status") ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "connect" | "disconnect">("");
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    if (demo) return setStatus({ connected: false, email: null, services: [] });
    const r = await apiFetch("/api/integrations/google/status");
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setError(d.error || "De Google-koppeling kon niet worden geladen.");
    setError("");
    setStatus(d);
  }, [demo]);
  useEffect(() => {
    void load();
  }, [load]);

  async function connect() {
    setBusy("connect");
    setError("");
    const r = await fetch("/api/integrations/google/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) {
      setBusy("");
      return setError(d.error || "Koppelen is niet gelukt. Probeer het opnieuw.");
    }
    window.location.assign(d.url);
  }

  async function disconnect() {
    setConfirm(false);
    setBusy("disconnect");
    setError("");
    const r = await fetch("/api/integrations/google/disconnect", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setError(d.error || "Ontkoppelen is niet gelukt.");
    invalidateConnections();
    onNotice("Google is ontkoppeld. Mafix heeft de toegang ook bij Google ingetrokken.");
    void load();
  }

  const [manage, setManage] = useState(false);
  // Opened from the dashboard ("Opnieuw verbinden"): show the actions at once.
  useEffect(() => {
    if (!openManage || !status?.connected) return;
    setManage(true);
    document.querySelector(".int-google")?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [openManage, status?.connected]);
  const needsAttention = status?.services.some((s) => ["reconnect_required", "permission_missing", "error"].includes(s.status));
  return (
    <li className="int-row int-google">
      <span className="int-logo">
        <BrandIcon brand="google_business" size={24} />
      </span>
      <div className="int-info">
        <strong>Google-account</strong>
        <p>Eén koppeling voor je Bedrijfsprofiel en reviews, Agenda, Search Console en e-mail versturen. Mafix leest je e-mail niet.</p>
        {status?.email && <small>{status.email}</small>}
        {!status && !demo && !error && (
          <div className="int-google-services" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <span key={i} className="ui-skeleton int-google-skeleton" />)}
          </div>
        )}
        {status && status.services.length > 0 && (
          <ul className="int-google-services" aria-label="Google-diensten">
            {status.services.map((s) => {
              const ok = s.status === "connected";
              const off = s.status === "disconnected";
              const Icon = ok ? CheckCircle2 : off ? Circle : AlertTriangle;
              return (
                <li key={s.provider} className={ok ? "is-ok" : off ? "is-off" : "is-warn"}>
                  <Icon size={14} aria-hidden="true" />
                  <span>
                    <strong>{s.label}</strong> <small>{s.purpose}</small>
                  </span>
                  <span className={"int-google-state" + (["reconnect_required", "permission_missing"].includes(s.status) ? " mb-only" : "")}>{LABEL[s.status] || s.status}</span>
                  {s.status === "selection_required" || s.status === "api_access_required" ? (
                    <Link href={s.href} className="text-link">
                      {s.status === "selection_required" ? "Locatie kiezen" : "Bekijken"}
                    </Link>
                  ) : ["reconnect_required", "permission_missing", "error"].includes(s.status) ? (
                    // The repair is always the same: one new Google consent for the whole account.
                    <button type="button" className="text-link int-google-fix" disabled={demo || !!busy} onClick={() => void connect()}>
                      {s.status === "permission_missing" ? "Toestemming geven" : "Opnieuw verbinden"}
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {manage && status?.connected && (
          <div className="int-manage">
            <button type="button" className="button secondary" disabled={demo || !!busy} onClick={() => void connect()}>
              {busy === "connect" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
              {busy === "connect" ? "Doorsturen…" : "Opnieuw verbinden"}
            </button>
            <button type="button" className="button danger-text" disabled={!!busy} onClick={() => setConfirm(true)}>
              {busy === "disconnect" ? "Ontkoppelen…" : "Ontkoppelen"}
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="int-error int-inline-error">
            {error} {!status && <Retry onRetry={load} />}
          </p>
        )}
      </div>
      <span className={"int-state is-" + (!status ? "loading" : status.connected ? (needsAttention ? "reconnect" : "connected") : "disconnected")}>
        {!status ? <Loading failed={!!error} /> : status.connected ? (needsAttention ? "Actie vereist" : "Verbonden") : "Niet verbonden"}
      </span>
      {status?.connected ? (
        <button type="button" className="button secondary" aria-expanded={manage} disabled={demo} onClick={() => setManage((m) => !m)}>
          Beheren
        </button>
      ) : (
        <button type="button" className="button google-btn" disabled={demo || !!busy || !status} onClick={() => void connect()}>
          {busy === "connect" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <GoogleMark />}
          {busy === "connect" ? "Doorsturen…" : "Koppelen"}
        </button>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Google ontkoppelen?" confirmLabel="Ontkoppelen" onConfirm={() => void disconnect()}>
        Mafix trekt de toegang bij Google in en wist de opgeslagen sleutels voor alle Google-diensten. Je reviews, agenda en zoekcijfers zijn daarna niet meer zichtbaar in Mafix. In je Google-account zelf wordt niets verwijderd.
      </ConfirmDialog>
    </li>
  );
}
