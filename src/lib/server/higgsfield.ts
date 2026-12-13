import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./access";
import { videoModel, type VideoInput } from "../media-models";

// Higgsfield API client (https://docs.higgsfield.ai). Server only: the key
// never reaches the browser. Auth "Key KEY_ID:KEY_SECRET"; requests are
// asynchronous (submit -> queued / in_progress -> completed | failed | nsfw |
// canceled). Failed, nsfw and canceled requests are not charged by
// Higgsfield. Results are kept 7 days by Higgsfield, so Mafix copies them to
// the Bibliotheek right away.

const BASE = "https://api.higgsfield.ai";
const TIMEOUT = 30_000;

export const higgsfieldConfigured = () => !!(process.env.HF_API_KEY_ID && process.env.HF_API_KEY_SECRET);

function authHeader() {
  const id = process.env.HF_API_KEY_ID;
  const secret = process.env.HF_API_KEY_SECRET;
  if (!id || !secret) throw new HttpError(503, "Video Studio is nog niet ingericht: de Higgsfield-sleutel ontbreekt op de server.");
  return "Key " + id + ":" + secret;
}

type HfError = { status: number; detail: string };
async function call(path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: HfError }> {
  const headers: Record<string, string> = { Authorization: authHeader(), Accept: "application/json" };
  if (init.body) headers["Content-Type"] = "application/json";
  if (init.idempotencyKey) headers["Idempotency-Key"] = init.idempotencyKey;
  const r = await fetch(BASE + path, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) }).catch((e) => (e?.name === "TimeoutError" ? "timeout" : null));
  if (r === "timeout") return { ok: false, error: { status: 504, detail: "timeout" } };
  if (!r) return { ok: false, error: { status: 503, detail: "unreachable" } };
  const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) {
    const detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail ?? "").slice(0, 300);
    console.error(JSON.stringify({ event: "higgsfield_error", status: r.status }));
    return { ok: false, error: { status: r.status, detail } };
  }
  return { ok: true, data };
}

/** Safe Dutch message for a provider error (no internals). */
export function higgsfieldMessage(e: HfError) {
  if (e.status === 401 || e.status === 403) return e.detail.toLowerCase().includes("balance") ? "Het tegoed van Mafix bij de videoprovider is op. Er is niets afgeschreven; probeer het later opnieuw." : "De videoprovider weigert de sleutel van Mafix. Er is niets afgeschreven.";
  if (e.status === 422 || e.status === 400) return "Deze combinatie van instellingen wordt niet ondersteund door dit model.";
  if (e.status === 429) return "De videoprovider is even druk. Probeer het over een paar minuten opnieuw.";
  if (e.status === 504) return "De videoprovider reageerde niet op tijd.";
  return "De videoprovider is tijdelijk niet bereikbaar.";
}

/** The request body exactly as the model's published schema describes it. */
export function providerBody(input: VideoInput, urls: { image?: string; images?: string[]; video?: string }): Record<string, unknown> {
  const m = videoModel(input.model);
  if (!m) throw new HttpError(400, "Kies een ondersteund model.");
  const prompt = input.prompt.trim();
  if (m.mode === "motion-transfer") return { ...(prompt ? { prompt } : {}), video_url: urls.video, image_urls: urls.images, resolution: input.resolution };
  const body: Record<string, unknown> = { prompt, duration: input.duration };
  if (m.needsImage) body.image_url = urls.image;
  if (m.cfgScale && input.cfgScale !== undefined) body.cfg_scale = input.cfgScale;
  if (m.negativePrompt && input.negativePrompt) body.negative_prompt = input.negativePrompt;
  if (m.promptOptimizer && input.promptOptimizer !== undefined) body.prompt_optimizer = input.promptOptimizer;
  if (m.resolutions) body.resolution = input.resolution;
  if (m.aspectRatios) body.aspect_ratio = input.aspectRatio;
  if (m.audio) body.generate_audio = !!input.audio;
  if (m.camera && input.cameraMovement) body.camera_movement = input.cameraMovement;
  if (m.camera && input.cameraLens) body.camera_lens = input.cameraLens;
  if (m.camera && input.pacing) body.pacing = input.pacing;
  return body;
}

/**
 * Price from Higgsfield's estimate endpoint (also validates the settings).
 * null = no answer (then Mafix reserves a safe ceiling); refused = the
 * settings are not accepted (then nothing is reserved or started).
 */
export async function estimateUsd(path: string, body: Record<string, unknown>): Promise<{ usd: number | null; refused?: string }> {
  const r = await call("/estimate/" + path, { method: "POST", body: JSON.stringify(body) });
  if (!r.ok) return r.error.status === 422 || r.error.status === 400 ? { usd: null, refused: higgsfieldMessage(r.error) } : { usd: null };
  const usd = Number(r.data.usd);
  return { usd: Number.isFinite(usd) && usd > 0 ? usd : null };
}

export async function submitVideo(path: string, body: Record<string, unknown>, idempotencyKey: string, webhookUrl?: string) {
  const q = webhookUrl ? "?" + new URLSearchParams({ hf_webhook: webhookUrl }) : "";
  const r = await call("/" + path + q, { method: "POST", body: JSON.stringify(body), idempotencyKey });
  if (!r.ok) return { ok: false as const, status: r.error.status, message: higgsfieldMessage(r.error) };
  const id = String(r.data.request_id || "");
  if (!/^[\w-]{1,200}$/.test(id)) return { ok: false as const, status: 502, message: "De videoprovider gaf een onverwacht antwoord." };
  return { ok: true as const, requestId: id };
}

export type HfStatus = { status: "queued" | "in_progress" | "completed" | "failed" | "nsfw" | "canceled"; videoUrl?: string; error?: string };
export function parseStatus(d: Record<string, unknown>): HfStatus | null {
  const s = String(d.status || "");
  if (!["queued", "in_progress", "completed", "failed", "nsfw", "canceled"].includes(s)) return null;
  const payload = (d.payload as Record<string, unknown> | undefined) || d;
  const video = (payload.video as { url?: unknown } | undefined)?.url;
  return { status: s as HfStatus["status"], ...(typeof video === "string" ? { videoUrl: video } : {}), ...(typeof d.error === "string" ? { error: d.error.slice(0, 200) } : {}) };
}

export async function videoStatus(requestId: string): Promise<HfStatus | null> {
  const r = await call("/requests/" + encodeURIComponent(requestId) + "/status");
  if (!r.ok) return null;
  return parseStatus(r.data);
}

/** Only while queued; returns false when Higgsfield already started. */
export async function cancelVideo(requestId: string) {
  const r = await call("/requests/" + encodeURIComponent(requestId) + "/cancel", { method: "POST" });
  return r.ok;
}

/**
 * Removes a finished request (prompt and files) from Higgsfield right away
 * instead of after their 7-day retention. Only after Mafix has its own copy
 * in the Bibliotheek; Higgsfield refuses (409) while a request still runs.
 * Best effort: a failure only means Higgsfield deletes it after 7 days.
 */
export async function deleteRequest(requestId: string) {
  const r = await call("/requests/" + encodeURIComponent(requestId), { method: "DELETE" });
  return r.ok;
}

/** Uploads a reference file (image or video) and returns its public URL for the request. */
export async function uploadReference(bytes: Buffer, contentType: string) {
  const r = await call("/files/generate-upload-url", { method: "POST", body: JSON.stringify({ content_type: contentType }) });
  if (!r.ok) throw new HttpError(502, higgsfieldMessage(r.error));
  const uploadUrl = String(r.data.upload_url || "");
  const publicUrl = String(r.data.public_url || "");
  if (!uploadUrl.startsWith("https://") || !publicUrl.startsWith("https://")) throw new HttpError(502, "De videoprovider gaf een onverwacht antwoord.");
  const extra = (r.data.upload_headers as Record<string, string> | undefined) || {};
  const put = await fetch(uploadUrl, { method: "PUT", body: new Uint8Array(bytes), headers: { "Content-Type": contentType, ...extra }, signal: AbortSignal.timeout(120_000) }).catch(() => null);
  if (!put?.ok) throw new HttpError(502, "Je bestand kon niet naar de videoprovider worden gestuurd.");
  return publicUrl;
}

/**
 * Standard Webhooks signature check (webhook-id, webhook-timestamp,
 * webhook-signature "v1,<base64>" list; HMAC-SHA256 over id.timestamp.body
 * with the base64 secret after "whsec_"; 5 minutes tolerance).
 */
export function verifyWebhook(rawBody: string, h: { id: string | null; timestamp: string | null; signature: string | null }, secret: string, now = Date.now()) {
  if (!h.id || !h.timestamp || !h.signature || !secret.startsWith("whsec_")) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > 300) return false;
  const key = Buffer.from(secret.slice(6), "base64");
  const expected = createHmac("sha256", key).update(`${h.id}.${h.timestamp}.${rawBody}`).digest();
  return h.signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}
