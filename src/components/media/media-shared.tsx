"use client";
import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, AudioLines, CircleCheck, Clapperboard, Download, Loader2, Merge, PenLine, Square, X } from "lucide-react";
import { Mavi } from "@/components/mavi";
import { useWorkspace } from "@/components/workspace-provider";
import { mediaRef } from "@/lib/media-ref";
import type { Post } from "@/lib/types";
import { credits, isOpen, mediaApi, newKey, STATUS_LABEL, when, type Credits, type Estimate, type Job } from "./media-api";

/** Credits left this period, with the 80% / 100% warnings. */
export function CreditMeter({ c }: { c: Credits | null }) {
  if (!c || !c.ready) return null;
  const pct = c.granted ? Math.max(0, Math.min(100, (c.balance / c.granted) * 100)) : 0;
  const resets = c.resetsOn ? new Date(c.resetsOn).toLocaleDateString("nl-NL", { day: "numeric", month: "long" }) : "";
  return (
    <div className={"mdx-meter is-" + c.level} role="group" aria-label="Media-credits">
      <div className="mdx-meter-top">
        <span>Media-credits</span>
        <strong>
          {c.balance.toLocaleString("nl-NL")} <small>van {c.granted.toLocaleString("nl-NL")}</small>
        </strong>
      </div>
      <span className="mdx-meter-bar" aria-hidden="true">
        <span style={{ width: pct + "%" }} />
      </span>
      <small className="mdx-meter-note">{c.level === "empty" ? "Op voor deze periode" : c.level === "warn" ? "Nog minder dan 20% over" : "Vernieuwd op " + resets}</small>
    </div>
  );
}

/** A plain-language banner for credit warnings and set-up states. */
export function Notice({ tone = "info", children, action }: { tone?: "info" | "warn" | "danger"; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={"mdx-notice is-" + tone} role={tone === "info" ? "note" : "alert"}>
      {tone === "info" ? <CircleCheck size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
      <div>{children}</div>
      {action}
    </div>
  );
}

export function creditNotice(c: Credits | null) {
  if (!c?.ready) return null;
  if (c.level === "empty")
    return (
      <Notice tone="danger">
        <strong>Je media-credits zijn op.</strong> Nieuwe video&apos;s en voice-overs kunnen weer vanaf {c.resetsOn ? new Date(c.resetsOn).toLocaleDateString("nl-NL", { day: "numeric", month: "long" }) : "je volgende periode"}. Wat je al hebt gemaakt blijft in je Bibliotheek.
      </Notice>
    );
  if (c.level === "warn")
    return (
      <Notice tone="warn">
        <strong>Je hebt 80% van je media-credits gebruikt.</strong> Er zijn er nog {c.balance}. Een korte video kost meestal 8 tot 20 credits, een voice-over van een minuut 2 tot 3.
      </Notice>
    );
  return null;
}

export function Segmented<T extends string>({ label, value, options, onChange, disabled }: { label: string; value: T; options: { value: T; label: ReactNode; hint?: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="mdx-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} title={o.hint} disabled={disabled} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, children, hint }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; hint?: string }) {
  const id = useId();
  return (
    <label className="mdx-switch" htmlFor={id}>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" />
      <span className="mdx-switch-text">
        {children}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

/** Expected credits; always marked as an estimate. */
export function EstimateLine({ e, loading, error, blocked }: { e: Estimate | null; loading: boolean; error: string; blocked?: string }) {
  if (blocked) return <p className="mdx-estimate is-muted">{blocked}</p>;
  if (error) return <p className="mdx-estimate is-error">{error}</p>;
  if (loading && !e)
    return (
      <p className="mdx-estimate">
        <Loader2 size={14} className="mdx-spin" aria-hidden="true" /> Kosten berekenen…
      </p>
    );
  if (!e) return <p className="mdx-estimate is-muted">Vul de instellingen in om de kosten te zien.</p>;
  return (
    <p className="mdx-estimate" aria-live="polite">
      <strong>Verwacht: {credits(e.credits)}</strong>
      <span>
        {e.basis === "ceiling"
          ? `De prijs is nu niet op te vragen: Mavix reserveert maximaal ${credits(e.reserve)} en rekent na afloop af.`
          : "Schatting. Je betaalt nooit meer dan gereserveerd; mislukt het, dan krijg je alles terug."}
      </span>
    </p>
  );
}

export function StatusPill({ job }: { job: Job }) {
  return (
    <span className={"mdx-pill is-" + job.status}>
      {isOpen(job) && <Loader2 size={12} className="mdx-spin" aria-hidden="true" />}
      {STATUS_LABEL[job.status]}
    </span>
  );
}

/** Adds a finished video to Content Studio as a concept (also in the calendar once it has a date). Returns its id. */
function useToStudio() {
  const { data, save } = useWorkspace();
  return async (job: Job): Promise<string | null> => {
    if (!job.fileId) return null;
    // Used before: open the same concept instead of making a second one.
    const existing = data.posts.find((p) => p.videoMode === "Video Studio" && p.media?.[0] === mediaRef(job.fileId!));
    if (existing) return existing.id;
    const now = new Date().toISOString();
    const post: Post = {
      id: crypto.randomUUID(),
      prompt: job.title,
      title: job.title.slice(0, 80),
      caption: "",
      hashtags: "",
      status: "draft",
      date: "",
      createdAt: now,
      updatedAt: now,
      variant: 0,
      contentType: "Reel",
      source: "manual",
      media: [mediaRef(job.fileId)],
      videoMode: "Video Studio",
      ...(typeof job.settings.duration === "number" ? { duration: job.settings.duration } : {}),
    };
    return (await save({ ...data, posts: [post, ...data.posts] })) ? post.id : null;
  };
}

/** One result: preview, status, credits and the next steps. */
export function JobCard({ job, onChange, onVoiceOver, compact = false }: { job: Job; onChange: (j: Job) => void; onVoiceOver?: (j: Job) => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const toStudio = useToStudio();
  const router = useRouter();
  const Icon = job.kind === "voice" ? AudioLines : job.kind === "merge" ? Merge : Clapperboard;
  async function cancel() {
    setBusy(true);
    setMsg("");
    try {
      onChange(await mediaApi.cancel(job.id));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Stoppen is niet gelukt.");
    } finally {
      setBusy(false);
    }
  }
  async function openInStudio() {
    setBusy(true);
    const id = await toStudio(job);
    setBusy(false);
    if (id) router.push("/studio/maken?post=" + encodeURIComponent(id));
    else setMsg("Opslaan is niet gelukt. Probeer het opnieuw.");
  }
  return (
    <article className={"mdx-job" + (compact ? " is-compact" : "")} aria-label={job.title}>
      <div className={"mdx-job-media is-" + job.kind}>
        {job.status === "completed" && job.url ? (
          job.kind === "voice" ? (
            <div className="mdx-audio">
              <AudioLines size={22} aria-hidden="true" />
              <audio src={job.url} controls preload="metadata" />
            </div>
          ) : (
            <video src={job.url} controls playsInline preload="metadata" />
          )
        ) : (
          <div className="mdx-job-placeholder">
            {isOpen(job) ? <Loader2 size={22} className="mdx-spin" aria-hidden="true" /> : <Icon size={22} aria-hidden="true" />}
            <span>{isOpen(job) ? (job.kind === "video" ? "Video wordt gemaakt. Dit duurt meestal 1 tot 5 minuten; je kunt deze pagina gerust verlaten." : "Bezig…") : compact ? job.error || STATUS_LABEL[job.status] : STATUS_LABEL[job.status]}</span>
          </div>
        )}
      </div>
      <div className="mdx-job-body">
        <div className="mdx-job-head">
          <strong title={job.title}>{job.title || "Zonder titel"}</strong>
          <StatusPill job={job} />
        </div>
        <small className="mdx-job-meta">
          {when(job.createdAt)}
          {job.kind !== "merge" && (job.chargedCredits !== null ? ` · ${credits(job.chargedCredits)} afgeschreven` : job.reservedCredits ? ` · ${credits(job.reservedCredits)} gereserveerd` : "")}
        </small>
        {job.status === "failed" && job.error && !compact && <p className="mdx-job-error">{job.error}</p>}
        {msg && (
          <p className="mdx-job-msg" role="status">
            {msg}
          </p>
        )}
        <div className="mdx-job-actions">
          {job.status === "completed" && job.fileId && (
            <a className="button secondary small" href={`/api/library/files/${job.fileId}/download`}>
              <Download size={14} aria-hidden="true" /> Downloaden
            </a>
          )}
          {job.status === "completed" && job.fileId && job.kind !== "voice" && (
            <button type="button" className="button secondary small" disabled={busy} onClick={() => void openInStudio()}>
              <PenLine size={14} aria-hidden="true" /> In Content Studio
            </button>
          )}
          {job.status === "completed" && job.kind === "video" && onVoiceOver && (
            <button type="button" className="button secondary small" onClick={() => onVoiceOver(job)}>
              <AudioLines size={14} aria-hidden="true" /> Voice-over toevoegen
            </button>
          )}
          {job.kind === "video" && job.status === "queued" && (
            <button type="button" className="button secondary small" disabled={busy} onClick={() => void cancel()}>
              <Square size={13} aria-hidden="true" /> Stoppen
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/** "Schrijf met Mavix": a short brief becomes a script or a video prompt (one AI text). */
export function ScriptHelper({ kind, seconds, language, onText, disabled }: { kind: "voiceover" | "video"; seconds: number; language: "nl" | "en"; onText: (t: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useId();
  async function write() {
    setBusy(true);
    setError("");
    try {
      onText(await mediaApi.script(kind, brief, seconds, language, newKey()));
      setOpen(false);
      setBrief("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Schrijven is niet gelukt.");
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      <button type="button" className="button secondary small mdx-ai" disabled={disabled} onClick={() => setOpen(true)}>
        <Mavi size={14} /> Schrijf met Mavix
      </button>
    );
  return (
    <div className="mdx-helper" role="group" aria-labelledby={id}>
      <div className="mdx-helper-head">
        <strong id={id}>{kind === "voiceover" ? "Script laten schrijven" : "Beschrijving laten schrijven"}</strong>
        <button type="button" className="ui-icon-button" aria-label="Sluiten" onClick={() => setOpen(false)}>
          <X size={15} />
        </button>
      </div>
      <input type="text" value={brief} maxLength={1000} placeholder={kind === "voiceover" ? "Bijv. onze nieuwe lunchkaart, vrolijk en uitnodigend" : "Bijv. een cappuccino die wordt ingeschonken, warm ochtendlicht"} onChange={(e) => setBrief(e.target.value)} onKeyDown={(e) => e.key === "Enter" && brief.trim().length >= 3 && !busy && void write()} autoFocus />
      <small>Mavix gebruikt je Brand Hub en verzint geen prijzen of beloftes. Kost 1 AI-tekst, geen media-credits.</small>
      {error && (
        <p className="mdx-field-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="button primary small" disabled={brief.trim().length < 3 || busy} onClick={() => void write()}>
        {busy ? <Loader2 size={14} className="mdx-spin" aria-hidden="true" /> : <Mavi size={14} />} {busy ? "Schrijven…" : "Schrijf"}
      </button>
    </div>
  );
}
