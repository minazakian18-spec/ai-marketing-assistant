"use client";
// Browser side of Video & Voice: typed calls to /api/media/*. Every paid
// request carries one idempotency key per click, so a double click or a
// retried request never starts (or charges) twice.

export type JobStatus = "queued" | "processing" | "completed" | "failed" | "cancelled";
export type Job = {
  id: string;
  kind: "video" | "voice" | "merge";
  model: string;
  status: JobStatus;
  title: string;
  settings: Record<string, unknown>;
  estimateCredits: number;
  reservedCredits: number;
  chargedCredits: number | null;
  error: string | null;
  fileId: string | null;
  url: string | null;
  parentId: string | null;
  createdAt: string;
  finishedAt: string | null;
};
export type Credits = {
  ready: boolean;
  enabled: boolean;
  balance: number;
  granted: number;
  used: number;
  level: "ok" | "warn" | "empty";
  resetsOn: string | null;
  todayUsed: number;
  dailyLimit: number;
};
export type MediaStatus = { credits: Credits; video: boolean; voice: boolean; merge: boolean };
export type Estimate = { credits: number; reserve: number; basis: "provider_estimate" | "price_table" | "ceiling"; final: false; quote?: string; expiresAt?: string };
export type Voice = { id: string; name: string; description: string; gender: string; accent: string; age: string; useCase: string; languages: string[]; preview: string | null };

export class MediaError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(url: string, init?: RequestInit & { key?: string }): Promise<T> {
  const headers: Record<string, string> = {};
  if (init?.body) headers["Content-Type"] = "application/json";
  if (init?.key) headers["Idempotency-Key"] = init.key;
  const r = await fetch(url, { ...init, headers, cache: "no-store" }).catch(() => null);
  if (!r) throw new MediaError(0, "Geen verbinding. Controleer je internet en probeer het opnieuw.");
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new MediaError(r.status, body.error || "Er ging iets mis. Probeer het opnieuw.");
  return body as T;
}

export const mediaApi = {
  status: () => call<MediaStatus>("/api/media/status"),
  jobs: (kind?: Job["kind"]) => call<{ jobs: Job[] }>("/api/media/jobs" + (kind ? "?kind=" + kind : "")).then((r) => r.jobs),
  job: (id: string) => call<{ job: Job }>("/api/media/jobs/" + encodeURIComponent(id)).then((r) => r.job),
  cancel: (id: string) => call<{ job: Job }>("/api/media/jobs/" + encodeURIComponent(id) + "/cancel", { method: "POST" }).then((r) => r.job),
  estimate: (kind: "video" | "voice", input: unknown) => call<Estimate>("/api/media/estimate", { method: "POST", body: JSON.stringify({ kind, input }) }),
  create: (kind: Job["kind"], input: unknown, key: string, title?: string, quote?: string) => call<{ job: Job }>("/api/media/jobs", { method: "POST", body: JSON.stringify({ kind, input, idempotencyKey: key, title, quote }) }).then((r) => r.job),
  voices: () => call<{ voices: Voice[] }>("/api/media/voices").then((r) => r.voices),
  script: (kind: "voiceover" | "video", brief: string, seconds: number, language: "nl" | "en", key: string) =>
    call<{ text: string }>("/api/media/script", { method: "POST", body: JSON.stringify({ kind, brief, seconds, language }), key }).then((r) => r.text),
};

export const STATUS_LABEL: Record<JobStatus, string> = {
  queued: "In de wachtrij",
  processing: "Wordt gemaakt",
  completed: "Klaar",
  failed: "Mislukt",
  cancelled: "Geannuleerd",
};
export const isOpen = (j: Job) => j.status === "queued" || j.status === "processing";
export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
export const credits = (n: number) => `${n.toLocaleString("nl-NL")} ${n === 1 ? "credit" : "credits"}`;
export const when = (iso: string) => new Date(iso).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
