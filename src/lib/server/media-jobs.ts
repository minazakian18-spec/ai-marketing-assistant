import "server-only";
import { adminClient, appUrl } from "./supabase";
import { HttpError } from "./access";
import { createHash } from "node:crypto";
import { ensureGrant, mediaSettings, reserveCredits, settleCredits } from "./media-credits";
import { cancelVideo, deleteRequest, estimateUsd, higgsfieldConfigured, providerBody, submitVideo, uploadReference, videoStatus } from "./higgsfield";
import { DEFAULT_SPEECH, elevenConfigured, speechSettingsError, synthesize, type SpeechSettings } from "./elevenlabs";
import { downloadMedia } from "./media-download";
import { mergeAvailable, mergeVoiceOver } from "./media-merge";
import { previewUrl, readLibraryFile, storeGenerated } from "./library";
import { LIBRARY_MAX_BYTES } from "../library/shared";
import { videoInputError, videoModel, voiceModel, type VideoInput } from "../media-models";
import { chargeFor, creditsFor, videoEstimate, voiceEstimate, type Estimate, type MediaSettings } from "../media-pricing";

// Video and voice jobs. One row per request in media_jobs; the life cycle:
//   queued -> processing -> completed | failed | cancelled
// 1. a job row is inserted first: the unique (workspace, idempotency key)
//    makes a double click or a retried request return the same job;
// 2. the price is estimated, credits are reserved (database function, row
//    lock), and only then is the provider called;
// 3. completion (webhook, polling by the open studio page, or the cron job)
//    copies the result to the Bibliotheek and settles: at most the reserved
//    credits are charged, the rest and every failed job are refunded.
// A short lease on next_poll_at makes sure only one process handles a job.

const db = () => adminClient();
type Ctx = { workspaceId: string; userId: string };

export type JobRow = {
  id: string;
  workspace_id: string;
  user_id: string | null;
  kind: "video" | "voice" | "merge";
  provider: "higgsfield" | "elevenlabs" | "local";
  model: string;
  status: "queued" | "processing" | "completed" | "failed" | "cancelled";
  title: string | null;
  input: Record<string, unknown>;
  estimate: Partial<Estimate>;
  estimate_usd: number | string;
  max_usd: number | string;
  reserved_credits: number;
  charged_credits: number | null;
  actual_usd: number | string | null;
  provider_request_id: string | null;
  idempotency_key: string;
  parent_id: string | null;
  file_id: string | null;
  error: string | null;
  polls: number;
  next_poll_at: string | null;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
};

const IDEMPOTENCY = /^[\w-]{8,120}$/;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const REF_IMAGE_BYTES = 10 * 1024 * 1024;
const REF_VIDEO_BYTES = 50 * 1024 * 1024;
const STALE_SUBMIT_MS = 20 * 60_000;
const DAY_MS = 24 * 3600_000;
const MAX_VIDEO_AGE_MS = 6 * 3600_000;
const LEASE_MS = 3 * 60_000;

export async function videoForKey(workspaceId: string, key: string): Promise<JobRow | null> {
  if (!IDEMPOTENCY.test(key)) throw new HttpError(400, "Ongeldige aanvraag.");
  const { data, error } = await db().from("media_jobs").select("*").eq("workspace_id", workspaceId).eq("idempotency_key", key).maybeSingle();
  if (error) throw new HttpError(503, "De video-opdracht kon niet worden gecontroleerd.");
  if (data && data.kind !== "video") throw new HttpError(409, "Deze aanvraagcode is al gebruikt.");
  return (data as JobRow) || null;
}

async function ready(kind: "video" | "voice") {
  const s = await mediaSettings();
  if (!s.ready) throw new HttpError(503, "Video en voice worden nog ingericht (database-update ontbreekt).");
  if (!s.enabled) throw new HttpError(503, "Video en voice staan nog uit. Een beheerder van Mafix zet ze aan zodra alles is getest.");
  if (kind === "video" && !higgsfieldConfigured()) throw new HttpError(503, "Video Studio is nog niet ingericht: de sleutel van de videoprovider ontbreekt.");
  if (kind === "voice" && !elevenConfigured()) throw new HttpError(503, "Voice Studio is nog niet ingericht: de sleutel van de stemprovider ontbreekt.");
  return s;
}

/** Inserts the job; with an idempotency key that was used before, returns that job instead. */
async function insertJob(ctx: Ctx, row: Partial<JobRow> & Pick<JobRow, "kind" | "provider" | "model" | "idempotency_key">): Promise<{ job: JobRow; existing: boolean }> {
  if (!IDEMPOTENCY.test(row.idempotency_key)) throw new HttpError(400, "Ongeldige aanvraag.");
  const { data, error } = await db()
    .from("media_jobs")
    .insert({ ...row, workspace_id: ctx.workspaceId, user_id: ctx.userId, status: "queued" })
    .select("*")
    .single();
  if (!error && data) return { job: data as JobRow, existing: false };
  if (error?.code === "23505") {
    const { data: prev } = await db().from("media_jobs").select("*").eq("workspace_id", ctx.workspaceId).eq("idempotency_key", row.idempotency_key).maybeSingle();
    if (prev) return { job: prev as JobRow, existing: true };
  }
  throw new HttpError(503, "De opdracht kon niet worden opgeslagen. Er is niets afgeschreven.");
}

/** Ends a job that never reserved credits (nothing to refund). */
async function failUnreserved(jobId: string, message: string) {
  await settleCredits({ jobId, status: "failed", charge: 0, actualUsd: 0, basis: null, error: message }).catch(() => {});
}

// ---------------------------------------------------------------- video

/** Uploads the chosen library files to Higgsfield (references for the request). */
async function referenceUrls(ctx: Ctx, input: VideoInput) {
  const m = videoModel(input.model)!;
  const urls: { image?: string; images?: string[]; video?: string } = {};
  if (m.needsImage && input.imageFileId) {
    const f = await readLibraryFile(ctx.workspaceId, input.imageFileId, IMAGE_TYPES, REF_IMAGE_BYTES);
    urls.image = await uploadReference(f.data, f.mime);
  }
  if (m.needsImages && input.imageFileIds?.length) {
    urls.images = [];
    for (const id of input.imageFileIds) {
      const f = await readLibraryFile(ctx.workspaceId, id, IMAGE_TYPES, REF_IMAGE_BYTES);
      urls.images.push(await uploadReference(f.data, f.mime));
    }
  }
  if (m.needsVideo && input.videoFileId) {
    // Higgsfield accepts MP4 for reference videos.
    const f = await readLibraryFile(ctx.workspaceId, input.videoFileId, ["video/mp4"], REF_VIDEO_BYTES);
    urls.video = await uploadReference(f.data, f.mime);
  }
  return urls;
}

/** Only the settings of the model's schema, nothing else from the request. */
export function cleanVideoInput(raw: Record<string, unknown>): VideoInput {
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
  const ids = Array.isArray(raw.imageFileIds) ? raw.imageFileIds.filter((x): x is string => typeof x === "string").slice(0, 9) : undefined;
  const out: VideoInput = { model: String(raw.model || ""), prompt: str(raw.prompt, 2001) || "" };
  if (raw.duration !== undefined) out.duration = Number(raw.duration);
  if (raw.resolution !== undefined) out.resolution = str(raw.resolution, 10);
  if (raw.aspectRatio !== undefined) out.aspectRatio = str(raw.aspectRatio, 5) as VideoInput["aspectRatio"];
  if (raw.audio !== undefined) out.audio = raw.audio === true;
  if (raw.cfgScale !== undefined) out.cfgScale = Number(raw.cfgScale);
  if (raw.negativePrompt) out.negativePrompt = str(raw.negativePrompt, 501);
  if (raw.promptOptimizer !== undefined) out.promptOptimizer = raw.promptOptimizer === true;
  if (raw.imageFileId) out.imageFileId = str(raw.imageFileId, 36);
  if (ids?.length) out.imageFileIds = ids;
  if (raw.videoFileId) out.videoFileId = str(raw.videoFileId, 36);
  if (raw.cameraMovement) out.cameraMovement = str(raw.cameraMovement, 80) as VideoInput["cameraMovement"];
  if (raw.cameraLens) out.cameraLens = str(raw.cameraLens, 80) as VideoInput["cameraLens"];
  if (raw.pacing) out.pacing = str(raw.pacing, 80) as VideoInput["pacing"];
  return out;
}

/** Estimate shown before starting (free: Higgsfield's estimate endpoint). */
export async function estimateVideo(input: VideoInput) {
  const s = await ready("video");
  const err = videoInputError(input);
  if (err) throw new HttpError(400, err);
  const m = videoModel(input.model)!;
  // References are not uploaded for an estimate; the price depends on the
  // settings, so placeholders keep the body complete.
  const placeholder = "https://example.com/reference";
  const body = providerBody(input, { image: placeholder, images: (input.imageFileIds || []).map(() => placeholder), video: placeholder });
  const r = await estimateUsd(m.path, body);
  if (r.refused) throw new HttpError(422, r.refused);
  const e = r.usd === null ? null : videoEstimate(input, r.usd, s);
  if (!e) throw new HttpError(503, "De prijs van dit model kan nu niet worden opgevraagd. Probeer het zo opnieuw of kies een ander model.");
  return e;
}

export async function startVideo(ctx: Ctx, input: VideoInput, idempotencyKey: string, title?: string, confirmedCredits?: number) {
  const s = await ready("video");
  const err = videoInputError(input);
  if (err) throw new HttpError(400, err);
  const m = videoModel(input.model)!;
  await ensureGrant(ctx.workspaceId, s);
  const { job, existing } = await insertJob(ctx, {
    kind: "video",
    provider: "higgsfield",
    model: m.id,
    title: (title || input.prompt).trim().slice(0, 120) || m.label,
    input: { ...input },
    next_poll_at: new Date(Date.now() + STALE_SUBMIT_MS).toISOString(),
    idempotency_key: idempotencyKey,
  });
  if (existing) return job;

  let body: Record<string, unknown>;
  try {
    body = providerBody(input, await referenceUrls(ctx, input));
  } catch (e) {
    await failUnreserved(job.id, e instanceof HttpError ? e.message : "Referentiebestand kon niet worden gebruikt.");
    throw e;
  }
  const quote = await estimateUsd(m.path, body);
  if (quote.refused) {
    await failUnreserved(job.id, quote.refused);
    throw new HttpError(422, quote.refused);
  }
  const estimate = quote.usd === null ? null : videoEstimate(input, quote.usd, s);
  if (!estimate) {
    await failUnreserved(job.id, "Prijs niet op te vragen.");
    throw new HttpError(503, "De prijs van dit model kan nu niet worden opgevraagd. Er is niets afgeschreven.");
  }
  if (confirmedCredits !== undefined && estimate.reserveCredits > confirmedCredits) {
    await failUnreserved(job.id, "De providerprijs is gewijzigd.");
    throw new HttpError(409, "De prijs is gestegen. Vraag een nieuwe prijsopgave aan en bevestig die opnieuw.");
  }
  // Persist the accepted estimate before the irreversible provider call.
  const saved = await db()
    .from("media_jobs")
    .update({ estimate, estimate_usd: estimate.usd, max_usd: estimate.maxUsd })
    .eq("id", job.id)
    .eq("status", "queued")
    .select("id")
    .maybeSingle();
  if (saved.error || !saved.data) throw new HttpError(503, "De prijsopgave kon niet worden opgeslagen. De video is niet gestart.");
  try {
    await reserveCredits({ workspaceId: ctx.workspaceId, jobId: job.id, credits: estimate.reserveCredits, maxUsd: estimate.maxUsd }, s);
  } catch (e) {
    await failUnreserved(job.id, e instanceof HttpError ? e.message : "Reserveren mislukt.");
    throw e;
  }
  const hook = process.env.HF_WEBHOOK_SECRET && appUrl().startsWith("https://") ? appUrl() + "/api/media/webhooks/higgsfield" : undefined;
  const providerKey = createHash("sha256").update(ctx.workspaceId + ":" + job.idempotency_key).digest("hex");
  const sent = await submitVideo(m.path, body, providerKey, hook).catch(() => ({
    ok: false as const, status: 503, message: "Het is nog onbekend of de videoprovider de opdracht heeft ontvangen.",
  }));
  const pending = async () => {
    const message = "Ontvangst bij de videoprovider is onzeker. Mafix controleert de kosten voordat credits worden vrijgegeven.";
    const { data } = await db().from("media_jobs").update({ status: "processing", error: message })
      .eq("id", job.id).in("status", ["queued", "processing"]).select("*").maybeSingle();
    return (data as JobRow) || { ...job, estimate, reserved_credits: estimate.reserveCredits, status: "processing" as const, error: message };
  };
  if (!sent.ok) {
    if (sent.status >= 500 || [408, 409].includes(sent.status)) return pending();
    await settleCredits({ jobId: job.id, status: "failed", charge: 0, actualUsd: 0, basis: null, error: sent.message });
    throw new HttpError(sent.status === 429 ? 429 : 422, sent.message + " Je credits zijn teruggezet.");
  }
  const { data } = await db()
    .from("media_jobs")
    .update({ provider_request_id: sent.requestId, next_poll_at: new Date(Date.now() + 15_000).toISOString(), updated_at: new Date().toISOString() })
    .eq("id", job.id)
    .select("*")
    .single();
  return (data as JobRow) || pending();
}

/** Takes the job for this process for a few minutes; false when another process has it. */
async function lease(job: JobRow, now = Date.now()) {
  const { data } = await db()
    .from("media_jobs")
    .update({ next_poll_at: new Date(now + LEASE_MS).toISOString() })
    .eq("id", job.id)
    .in("status", ["queued", "processing"])
    .or(`next_poll_at.is.null,next_poll_at.lte.${new Date(now).toISOString()}`)
    .select("id");
  return !!data?.length;
}

const backoff = (polls: number) => Math.min(120_000, 10_000 * Math.pow(1.5, Math.min(polls, 8)));

/** Charge for a completed video: the provider's price for these settings, never more than reserved. */
async function videoCharge(job: JobRow, s: MediaSettings) {
  const basis = job.estimate?.basis;
  if (basis === "provider_estimate") return { charge: chargeFor(Number(job.estimate_usd), job.reserved_credits, s), usd: Number(job.estimate_usd) };
  const m = videoModel(job.model);
  const request = job.input?.request as Record<string, unknown> | undefined;
  if (m && request) {
    const again = await estimateUsd(m.path, request).catch(() => ({ usd: null }));
    if (again.usd) return { charge: chargeFor(again.usd, job.reserved_credits, s), usd: again.usd };
  }
  return { charge: job.reserved_credits, usd: Number(job.max_usd) };
}

const FAILED_TEXT: Record<string, string> = {
  failed: "De videoprovider kon deze video niet maken. Er is niets afgeschreven.",
  nsfw: "De video is tegengehouden door het inhoudsfilter van de provider. Er is niets afgeschreven.",
  canceled: "De video is geannuleerd. Er is niets afgeschreven.",
};

/** Moves one video job forward (status check, download, settle). */
export async function advanceVideo(job: JobRow, now = Date.now()): Promise<void> {
  if (job.kind !== "video" || !["queued", "processing"].includes(job.status)) return;
  if (!(await lease(job, now))) return;
  const s = await mediaSettings();
  if (!job.provider_request_id) {
    if (now - Date.parse(job.created_at) >= STALE_SUBMIT_MS) {
      if (!job.reserved_credits) {
        await settleCredits({ jobId: job.id, status: "failed", charge: 0, actualUsd: 0, basis: null, error: "De video is niet gestart." });
      } else {
        await db().from("media_jobs").update({
          status: "processing",
          next_poll_at: new Date(now + DAY_MS).toISOString(),
          error: "Provideropdracht niet bevestigd. Kosten en reservering worden gecontroleerd.",
        }).eq("id", job.id).in("status", ["queued", "processing"]);
      }
    }
    return;
  }
  const st = await videoStatus(job.provider_request_id);
  const reschedule = (status?: string, delay = backoff(job.polls), error?: string) =>
    db()
      .from("media_jobs")
      .update({ ...(status ? { status } : {}), ...(error ? { error } : {}), polls: job.polls + 1, next_poll_at: new Date(now + delay).toISOString(), updated_at: new Date(now).toISOString() })
      .eq("id", job.id).in("status", ["queued", "processing"]);
  if (!st || st.status === "queued" || st.status === "in_progress") {
    if (now - Date.parse(job.created_at) > MAX_VIDEO_AGE_MS) {
      await reschedule("processing", 3600_000, "De providerstatus is onzeker. Mafix controleert opnieuw en houdt de waarde gereserveerd.");
      console.error(JSON.stringify({ event: "media_job_timeout", job: job.id }));
      return;
    }
    await reschedule(st?.status === "in_progress" ? "processing" : undefined);
    return;
  }
  if (st.status !== "completed") {
    await settleCredits({ jobId: job.id, status: st.status === "canceled" ? "cancelled" : "failed", charge: 0, actualUsd: 0, basis: null, error: FAILED_TEXT[st.status] });
    return;
  }
  if (!st.videoUrl) {
    await reschedule("processing");
    return;
  }
  try {
    if (!job.file_id) {
      const v = await downloadMedia(st.videoUrl, { maxBytes: LIBRARY_MAX_BYTES, accept: /^video\/mp4$|^application\/octet-stream$/ });
      const id = await storeGenerated({ workspaceId: job.workspace_id, userId: job.user_id }, v.data, { kind: "video", mime: "video/mp4", name: "AI-video " + (job.title || "").slice(0, 80) });
      await db().from("media_jobs").update({ file_id: id }).eq("id", job.id);
    }
    const c = await videoCharge(job, s);
    await settleCredits({ jobId: job.id, status: "completed", charge: c.charge, actualUsd: c.usd, basis: "estimate" });
    // The video is safely in the Bibliotheek: remove the prompt and files at Higgsfield now (privacy).
    if (job.provider_request_id && !(await deleteRequest(job.provider_request_id))) console.error(JSON.stringify({ event: "higgsfield_delete_failed", job: job.id }));
  } catch (e) {
    // Storage full or download failed: Higgsfield keeps the video 7 days, so try again later.
    console.error(JSON.stringify({ event: "media_store_failed", job: job.id, code: e instanceof HttpError ? e.status : 0 }));
    if (e instanceof HttpError && e.status === 413) {
      await settleCredits({ jobId: job.id, status: "failed", charge: 0, actualUsd: Number(job.estimate_usd), basis: "estimate", error: e.message + " Er is niets afgeschreven." });
      return;
    }
    await reschedule("processing");
  }
}

export async function cancelJob(ctx: Ctx, id: string) {
  const job = await getJobRow(ctx.workspaceId, id);
  if (!["queued", "processing"].includes(job.status)) throw new HttpError(409, "Deze opdracht is al afgerond.");
  if (job.kind !== "video" || !job.provider_request_id) throw new HttpError(409, "Deze opdracht kan niet worden gestopt.");
  const ok = await cancelVideo(job.provider_request_id);
  if (!ok) throw new HttpError(409, "De video wordt al gemaakt en kan niet meer worden gestopt.");
  await settleCredits({ jobId: job.id, status: "cancelled", charge: 0, actualUsd: 0, basis: null, error: "Geannuleerd. Er is niets afgeschreven." });
  return getJobRow(ctx.workspaceId, id);
}

// ---------------------------------------------------------------- voice

export type VoiceInput = { text: string; voiceId: string; voiceName?: string; model: string; language: "nl" | "en"; settings?: SpeechSettings; parentId?: string };

export function voiceInputError(i: VoiceInput) {
  const m = voiceModel(i.model);
  if (!m) return "Kies een ondersteund stemmodel.";
  const text = (i.text || "").trim();
  if (text.length < 2) return "Schrijf eerst de tekst die moet worden ingesproken.";
  if (text.length > m.maxChars) return `Gebruik maximaal ${m.maxChars.toLocaleString("nl-NL")} tekens per opname.`;
  if (!/^[A-Za-z0-9]{10,40}$/.test(i.voiceId || "")) return "Kies een stem.";
  if (i.language !== "nl" && i.language !== "en") return "Kies Nederlands of Engels.";
  if (i.settings && speechSettingsError(i.settings)) return speechSettingsError(i.settings);
  return null;
}

export function estimateVoice(i: VoiceInput, s: MediaSettings) {
  return voiceEstimate(i.model, i.text.trim().length, s);
}

/** Text to speech runs within the request; the MP3 goes straight to the Bibliotheek. */
export async function createVoice(ctx: Ctx, i: VoiceInput, idempotencyKey: string) {
  const s = await ready("voice");
  const err = voiceInputError(i);
  if (err) throw new HttpError(400, err);
  const text = i.text.trim();
  await ensureGrant(ctx.workspaceId, s);
  const estimate = estimateVoice(i, s);
  const { job, existing } = await insertJob(ctx, {
    kind: "voice",
    provider: "elevenlabs",
    model: i.model,
    title: text.slice(0, 120),
    input: { voiceId: i.voiceId, voiceName: (i.voiceName || "").slice(0, 80), language: i.language, characters: text.length, settings: i.settings || DEFAULT_SPEECH },
    estimate,
    estimate_usd: estimate.usd,
    max_usd: estimate.maxUsd,
    idempotency_key: idempotencyKey,
    ...(i.parentId && /^[0-9a-f-]{36}$/.test(i.parentId) ? { parent_id: i.parentId } : {}),
  });
  if (existing) return job;
  try {
    await reserveCredits({ workspaceId: ctx.workspaceId, jobId: job.id, credits: estimate.reserveCredits, maxUsd: estimate.maxUsd }, s);
  } catch (e) {
    await failUnreserved(job.id, e instanceof HttpError ? e.message : "Reserveren mislukt.");
    throw e;
  }
  await db().from("media_jobs").update({ status: "processing" }).eq("id", job.id);
  const r = await synthesize({ voiceId: i.voiceId, modelId: i.model, text, language: i.language, settings: i.settings || DEFAULT_SPEECH });
  if (!r.ok) {
    await settleCredits({ jobId: job.id, status: "failed", charge: 0, actualUsd: 0, basis: null, error: r.message });
    throw new HttpError(r.status === 429 ? 429 : r.status >= 500 || r.status === 402 ? 503 : 422, r.message + " Je credits zijn teruggezet.");
  }
  try {
    const id = await storeGenerated({ workspaceId: ctx.workspaceId, userId: ctx.userId }, r.data, { kind: "audio", mime: "audio/mpeg", name: "Voice-over " + text.slice(0, 60) });
    await db().from("media_jobs").update({ file_id: id }).eq("id", job.id);
  } catch (e) {
    // The provider was paid but the customer got nothing: refund, keep the real cost for the admin overview.
    await settleCredits({ jobId: job.id, status: "failed", charge: 0, actualUsd: estimate.usd, basis: "estimate", error: e instanceof HttpError ? e.message : "Opslaan is niet gelukt." });
    throw e;
  }
  await settleCredits({ jobId: job.id, status: "completed", charge: creditsFor(estimate.usd, s), actualUsd: estimate.usd, basis: "estimate" });
  return getJobRow(ctx.workspaceId, job.id);
}

// ---------------------------------------------------------------- merge

export type MergeInput = { videoFileId: string; audioFileId: string; keepOriginal: boolean; voiceVolume: number; title?: string };

/** Voice-over under a video (FFmpeg on the server): no provider, no credits. */
export async function createMerge(ctx: Ctx, i: MergeInput, idempotencyKey: string) {
  if (!mergeAvailable()) throw new HttpError(503, "Samenvoegen is op deze server nog niet ingericht. Download de video en de voice-over los.");
  const s = await mediaSettings();
  if (!s.ready) throw new HttpError(503, "Video en voice worden nog ingericht (database-update ontbreekt).");
  const { job, existing } = await insertJob(ctx, {
    kind: "merge",
    provider: "local",
    model: "ffmpeg",
    title: (i.title || "Video met voice-over").slice(0, 120),
    input: { videoFileId: i.videoFileId, audioFileId: i.audioFileId, keepOriginal: !!i.keepOriginal, voiceVolume: i.voiceVolume },
    idempotency_key: idempotencyKey,
  });
  if (existing) return job;
  try {
    await db().from("media_jobs").update({ status: "processing" }).eq("id", job.id);
    const video = await readLibraryFile(ctx.workspaceId, i.videoFileId, ["video/mp4"], LIBRARY_MAX_BYTES);
    const audio = await readLibraryFile(ctx.workspaceId, i.audioFileId, ["audio/mpeg"], 20 * 1024 * 1024);
    const out = await mergeVoiceOver(video.data, audio.data, { keepOriginal: !!i.keepOriginal, voiceVolume: Number(i.voiceVolume) || 1, maxBytes: LIBRARY_MAX_BYTES });
    const id = await storeGenerated({ workspaceId: ctx.workspaceId, userId: ctx.userId }, out, { kind: "video", mime: "video/mp4", name: (i.title || "Video met voice-over").slice(0, 120) });
    await db().from("media_jobs").update({ file_id: id }).eq("id", job.id);
    await settleCredits({ jobId: job.id, status: "completed", charge: 0, actualUsd: 0, basis: null });
  } catch (e) {
    await failUnreserved(job.id, e instanceof HttpError ? e.message : "Samenvoegen is niet gelukt.");
    throw e;
  }
  return getJobRow(ctx.workspaceId, job.id);
}

// ---------------------------------------------------------------- reading

async function getJobRow(workspaceId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, "Opdracht niet gevonden.");
  const { data } = await db().from("media_jobs").select("*").eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Opdracht niet gevonden.");
  return data as JobRow;
}

export type PublicJob = {
  id: string;
  kind: JobRow["kind"];
  model: string;
  status: JobRow["status"];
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

/** What the studio may see: no provider ids, URLs or USD amounts. */
export async function publicJob(job: JobRow): Promise<PublicJob> {
  const settings = { ...job.input };
  delete settings.request;
  return {
    id: job.id,
    kind: job.kind,
    model: job.model,
    status: job.status,
    title: job.title || "",
    settings,
    estimateCredits: Number(job.estimate?.credits || 0),
    reservedCredits: job.reserved_credits,
    chargedCredits: job.charged_credits,
    error: job.error,
    fileId: job.file_id,
    url: job.file_id ? await previewUrl(job.workspace_id, job.file_id).catch(() => null) : null,
    parentId: job.parent_id,
    createdAt: job.created_at,
    finishedAt: job.finished_at,
  };
}

/** One job; an open video job is moved forward first (the studio polls this). */
export async function readJob(workspaceId: string, id: string) {
  let job = await getJobRow(workspaceId, id);
  if (job.kind === "video" && ["queued", "processing"].includes(job.status) && (!job.next_poll_at || Date.parse(job.next_poll_at) <= Date.now())) {
    await advanceVideo(job).catch((e) => console.error(JSON.stringify({ event: "media_advance_failed", job: id, code: e instanceof HttpError ? e.status : 0 })));
    job = await getJobRow(workspaceId, id);
  }
  return publicJob(job);
}

export async function listJobs(workspaceId: string, kind?: "video" | "voice" | "merge", limit = 30) {
  let q = db().from("media_jobs").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(Math.min(100, limit));
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) throw new HttpError(503, ["42P01", "PGRST205"].includes(error.code || "") ? "Video en voice worden nog ingericht (database-update ontbreekt)." : "De geschiedenis kon niet worden geladen.");
  return Promise.all(((data || []) as JobRow[]).map(publicJob));
}

/**
 * Cron: open video jobs whose next check is due. Also without access: the video
 * was already ordered and paid with credits; this only fetches the result, so
 * the customer does not lose it. New videos are refused (workspace()).
 */
export async function advanceDueJobs(max = 5) {
  const { data, error } = await db()
    .from("media_jobs")
    .select("*")
    .eq("kind", "video")
    .in("status", ["queued", "processing"])
    .or(`next_poll_at.is.null,next_poll_at.lte.${new Date().toISOString()}`)
    .order("next_poll_at", { nullsFirst: true })
    .limit(max);
  if (error) return 0;
  let n = 0;
  for (const job of (data || []) as JobRow[]) {
    await advanceVideo(job).then(() => n++).catch(() => {});
  }
  return n;
}

/** Webhook: the provider says a request changed; check it now (the status API is the source of truth). */
export async function jobForProviderRequest(requestId: string) {
  const { data } = await db().from("media_jobs").select("*").eq("provider", "higgsfield").eq("provider_request_id", requestId).maybeSingle();
  return (data as JobRow) || null;
}
