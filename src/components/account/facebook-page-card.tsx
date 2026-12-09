"use client";
import { useCallback, useEffect, useState } from "react";
import { Clock, Loader2, RefreshCw } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import { isBrowserDemo } from "@/lib/demo";

// Facebook Page for Social media: connect via the Meta app (Facebook Login),
// choose which Page, see the status. Until Meta approved the Page permissions
// in App Review this says "Wacht op goedkeuring van Meta" instead of an error.
// Server: src/lib/server/facebook-page.ts.

type Status = {
  configured: boolean;
  approved: boolean;
  status: "not_configured" | "disconnected" | "awaiting_meta" | "selection_required" | "connected" | "reconnect_required";
  page?: { id: string; name: string };
  instagramPage?: string;
};
type Page = { id: string; name: string; category: string };

const STATE: Record<Status["status"], { label: string; className: string }> = {
  connected: { label: "Verbonden", className: "connected" },
  disconnected: { label: "Niet verbonden", className: "disconnected" },
  awaiting_meta: { label: "Wacht op Meta", className: "waiting" },
  selection_required: { label: "Actie vereist", className: "selection" },
  reconnect_required: { label: "Opnieuw verbinden", className: "reconnect" },
  not_configured: { label: "Binnenkort", className: "planned" },
};

export function FacebookPageCard({ onNotice, openPicker }: { onNotice: (message: string) => void; openPicker?: boolean }) {
  const demo = isBrowserDemo();
  const [status, setStatus] = useState<Status | null>(null);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "connect" | "disconnect" | "select" | "pages">("");
  const [confirm, setConfirm] = useState(false);
  const [manage, setManage] = useState(false);

  const loadPages = useCallback(async () => {
    setBusy("pages");
    const r = await fetch("/api/integrations/facebook/pages", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setError(d.error || "De Facebook-pagina's konden niet worden geladen.");
    setPages(d.pages);
  }, []);

  const load = useCallback(async () => {
    if (demo) return setStatus({ configured: true, approved: false, status: "disconnected" });
    const r = await fetch("/api/integrations/facebook/status", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setError(d.error || "De Facebook-koppeling kon niet worden geladen.");
    setStatus(d);
    if (d.status === "selection_required" && openPicker) void loadPages();
  }, [demo, openPicker, loadPages]);
  useEffect(() => {
    void load();
  }, [load]);

  async function post(action: string, body: object = {}) {
    const r = await fetch("/api/integrations/facebook/" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, d };
  }
  async function connect() {
    setBusy("connect");
    setError("");
    const { ok, d } = await post("connect");
    if (!ok || !d.url) {
      setBusy("");
      return setError(d.error || "Koppelen is niet gelukt. Probeer het opnieuw.");
    }
    window.location.assign(d.url);
  }
  async function select(page: Page) {
    setBusy("select");
    setError("");
    const { ok, d } = await post("select", { page: page.id });
    setBusy("");
    if (!ok) return setError(d.error || "Deze pagina kon niet worden gekoppeld.");
    setPages(null);
    onNotice("Facebook-pagina " + (d.name || page.name) + " is gekoppeld. Je kunt nu per post kiezen voor Instagram, Facebook of allebei.");
    void load();
  }
  async function disconnect() {
    setConfirm(false);
    setBusy("disconnect");
    setError("");
    const { ok, d } = await post("disconnect");
    setBusy("");
    if (!ok) return setError(d.error || "Ontkoppelen is niet gelukt.");
    setManage(false);
    onNotice("Je Facebook-pagina is ontkoppeld. Ingeplande Facebook-posts worden niet meer geplaatst.");
    void load();
  }

  const st = status ? STATE[status.status] : null;
  const s = status?.status;
  return (
    <li className="int-row int-facebook" id="facebook">
      <span className="int-logo">
        <BrandIcon brand="facebook" size={24} />
      </span>
      <div className="int-info">
        <strong>Facebook-pagina</strong>
        <p>Posts maken, inplannen en publiceren op je Facebook-pagina, naast of in plaats van Instagram.</p>
        {s === "connected" && status?.page && <small>{status.page.name}</small>}
        {s === "awaiting_meta" && (
          <p className="int-waiting" role="status">
            <Clock size={14} aria-hidden="true" />
            <span>
              <strong>Wacht op goedkeuring van Meta.</strong> Meta controleert nog of Mavix posts op Facebook-pagina&apos;s mag plaatsen. Je kunt Facebook-posts al maken en inplannen; publiceren werkt zodra Meta akkoord geeft.
              {status?.instagramPage ? " Tot die tijd gebruikt Mavix de pagina van je Instagram-koppeling (" + status.instagramPage + ")." : ""}
            </span>
          </p>
        )}
        {s === "disconnected" && status?.instagramPage && <small>Nu via je Instagram-koppeling: {status.instagramPage}. Koppel een eigen pagina om een andere te kiezen.</small>}
        {s === "not_configured" && !demo && <small>Wordt nog ingericht in Mavix.</small>}
        {s === "selection_required" && (
          <div className="int-section">
            <h3>Welke Facebook-pagina?</h3>
            {pages === null ? (
              <button type="button" className="button secondary" disabled={!!busy} onClick={() => void loadPages()}>
                {busy === "pages" ? "Laden…" : "Pagina kiezen"}
              </button>
            ) : pages.length ? (
              <div className="int-choices" role="group" aria-label="Kies een Facebook-pagina">
                {pages.map((p) => (
                  <button key={p.id} type="button" className="button secondary" disabled={!!busy} onClick={() => void select(p)}>
                    {p.name}
                    {p.category && <small className="int-sub"> · {p.category}</small>}
                  </button>
                ))}
              </div>
            ) : (
              <p className="int-hint">Geen Facebook-pagina gevonden waarop je mag publiceren. Je hebt de rol Beheerder of Redacteur nodig.</p>
            )}
          </div>
        )}
        {manage && s === "connected" && (
          <div className="int-manage">
            <button type="button" className="button secondary" disabled={demo || !!busy} onClick={() => void connect()}>
              {busy === "connect" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
              {busy === "connect" ? "Doorsturen…" : "Andere pagina kiezen"}
            </button>
            <button type="button" className="button danger-text" disabled={!!busy} onClick={() => setConfirm(true)}>
              {busy === "disconnect" ? "Ontkoppelen…" : "Ontkoppelen"}
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="int-error int-inline-error">
            {error}
          </p>
        )}
      </div>
      <span className={"int-state is-" + (st ? st.className : "loading")}>{st ? st.label : "Laden…"}</span>
      {s === "connected" ? (
        <button type="button" className="button secondary" aria-expanded={manage} disabled={demo} onClick={() => setManage((m) => !m)}>
          Beheren
        </button>
      ) : s === "not_configured" ? (
        <button type="button" className="button secondary" disabled>
          {demo ? "Koppelen" : "Binnenkort"}
        </button>
      ) : (
        <button type="button" className="button secondary" disabled={demo || !!busy || !status} onClick={() => void connect()}>
          {busy === "connect" ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : null}
          {busy === "connect" ? "Doorsturen…" : s === "reconnect_required" ? "Opnieuw verbinden" : s === "selection_required" ? "Opnieuw koppelen" : "Koppelen"}
        </button>
      )}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Facebook-pagina ontkoppelen?" confirmLabel="Ontkoppelen" onConfirm={() => void disconnect()}>
        Mavix wist de opgeslagen toegang tot je Facebook-pagina. Ingeplande Facebook-posts worden daarna niet meer geplaatst. Op Facebook zelf wordt niets verwijderd. Wil je Mavix ook in Facebook de toegang ontnemen, doe dat dan bij Instellingen › Zakelijke integraties.
      </ConfirmDialog>
    </li>
  );
}
