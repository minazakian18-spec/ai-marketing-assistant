"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Loader2, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { ConfirmDialog } from "@/components/account/confirm-dialog";
import type { ReviewAutoReplySettings } from "@/lib/review-model";
import type { WorkflowStatus } from "@/lib/automation";
import { RatingRulesEditor, directSummary } from "./rating-rules";
import { Loading, Retry } from "@/components/retry";

// Automatic replies on real Google reviews. One switch (the server-side
// permission in automation_permissions, confirmed here) plus rules per star
// rating in the review settings: on/off and "direct plaatsen" or "eerst ter
// goedkeuring" (default for 1–3 stars). Sensitive reviews always wait.

type Run = { at: string; status: "ok" | "failed" | "skipped"; detail?: string };
const WORKFLOW = "review_auto_reply";

export function ReviewAutoReplyLive({ settings, onChange }: { settings: ReviewAutoReplySettings; onChange: (s: ReviewAutoReplySettings) => Promise<void> | void }) {
  const [status, setStatus] = useState<WorkflowStatus | null>(() => lastAnswer<{ workflows: WorkflowStatus[] }>("/api/automation")?.workflows.find((w) => w.id === WORKFLOW) || null);
  const [role, setRole] = useState(() => lastAnswer<{ role: string }>("/api/automation")?.role || "MEMBER");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await apiFetch("/api/automation");
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "De status kon niet worden geladen.");
    setStatus((d.workflows as WorkflowStatus[]).find((w) => w.id === WORKFLOW) || null);
    setRole(d.role);
    setError("");
  }
  const reload = () => load().catch((e) => setError((e as Error).message));
  useEffect(() => void reload(), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle() {
    setConfirm(false);
    setBusy(true);
    setError("");
    const r = await fetch("/api/automation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workflow: WORKFLOW, enabled: !status?.configured, confirm: true }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setError(d.error || "Wijzigen is niet gelukt.");
    setStatus((d.workflows as WorkflowStatus[]).find((w) => w.id === WORKFLOW) || null);
  }


  const on = !!status?.configured;
  const running = status?.state === "running";
  const canSwitch = role === "OWNER" || role === "ADMIN";
  const lastRun = status?.lastRun as Run | null | undefined;

  return (
    <section className="rvl-auto" aria-labelledby="rvl-auto-title">
      <div className="ui-card rvl-auto-card">
        <div className="rvl-auto-head">
          <span className="rvl-auto-icon" aria-hidden="true">
            <Sparkles size={20} />
          </span>
          <div>
            <h2 id="rvl-auto-title">Reviews automatisch beantwoorden</h2>
            <p>Mafix beantwoordt nieuwe reviews in jouw toon. Per sterrenaantal kies je of het antwoord direct op Google komt of eerst bij jou ter goedkeuring klaarstaat.</p>
          </div>
          <span className={"rvl-auto-state" + (running ? " is-on" : on ? " is-waiting" : "")}>{!status ? <Loading failed={!!error} /> : running ? "Actief" : on ? "Wacht op koppeling" : "Uit"}</span>
        </div>

        <div className="rvl-auto-rules">
          <RatingRulesEditor settings={settings} onChange={onChange} />
          <ul className="rvl-auto-guard" aria-label="Wat Mafix nooit zelf doet">
            <li>
              <ShieldCheck size={14} aria-hidden="true" /> Voorstellen ter goedkeuring zie je bij Reviews en in &quot;Beantwoord met Mafix&quot;.
            </li>
            <li>
              <ShieldCheck size={14} aria-hidden="true" /> Klachten, allergieën, gezondheid, geld terug en andere gevoelige onderwerpen: altijd eerst ter goedkeuring.
            </li>
            <li>
              <ShieldCheck size={14} aria-hidden="true" /> Reviews die al een antwoord hebben worden overgeslagen.
            </li>
          </ul>
          <p className="rvl-auto-tone">
            Toon en ondertekening: <Link href="/reviews?tab=settings">instellingen</Link>. Mafix gebruikt je Brand Hub voor de bedrijfsnaam en merkstem.
          </p>
        </div>

        {status && (
          <ul className="au-reqs rvl-auto-reqs" aria-label="Voorwaarden">
            {status.requirements.map((r) => (
              <li key={r.label} className={r.met ? "is-met" : ""}>
                {r.met ? <CheckCircle2 size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
                {r.label}
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p role="alert" className="rvl-error">
            {error} {!status && <Retry onRetry={reload} />}
          </p>
        )}
        <div className="rvl-auto-bar">
          <small>
            {lastRun ? `Laatst: ${new Date(lastRun.at).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" })} · ${lastRun.status === "ok" ? "beantwoord" : lastRun.status === "failed" ? "mislukt" : "aan jou gelaten"}${lastRun.detail ? " · " + lastRun.detail : ""}` : "Nog geen automatische antwoorden."}
          </small>
          {canSwitch ? (
            <button type="button" className={"button " + (on ? "secondary" : "primary")} disabled={busy || !status} onClick={() => setConfirm(true)}>
              {busy ? <Loader2 size={14} className="int-spin" aria-hidden="true" /> : <Zap size={14} aria-hidden="true" />}
              {on ? "Uitzetten" : "Aanzetten"}
            </button>
          ) : (
            <small>Alleen een eigenaar of beheerder kan dit aan- of uitzetten.</small>
          )}
        </div>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title={on ? "Automatisch beantwoorden uitzetten?" : "Reviews automatisch laten beantwoorden?"} confirmLabel={on ? "Uitzetten" : "Aanzetten"} onConfirm={() => void toggle()}>
        {on
          ? "Mafix plaatst daarna geen antwoorden meer uit zichzelf. Je kunt reviews nog steeds zelf beantwoorden, met of zonder voorstel van Mafix."
          : confirmText(settings)}
      </ConfirmDialog>
    </section>
  );
}

function confirmText(settings: ReviewAutoReplySettings) {
  const { direct, approve } = directSummary(settings);
  const parts = [
    direct ? `Op nieuwe reviews met ${direct} plaatst Mafix zelf een antwoord; die staan direct op Google.` : "Mafix plaatst niets direct op Google.",
    approve ? `Voor ${approve} zet Mafix een voorstel klaar dat jij goedkeurt.` : "",
    "Gevoelige reviews wachten altijd op jou. Elk antwoord kost 1 credit. Je kunt dit altijd weer uitzetten.",
  ];
  return parts.filter(Boolean).join(" ");
}
