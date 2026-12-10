import "server-only";
import { HttpError } from "./access";
import { voiceModel } from "../media-models";

// ElevenLabs text to speech (https://elevenlabs.io/docs). Server only; the
// key never reaches the browser. Only the default (premade) voices are
// offered: they are licensed for commercial use on a paid ElevenLabs plan.
// No voice cloning, no music, no dubbing.

const BASE = "https://api.elevenlabs.io";
/**
 * Voice-overs are switched off until the owner decides otherwise ("Integreer
 * ElevenLabs nog niet"): the code stays, but nothing calls ElevenLabs unless
 * MEDIA_VOICE=on is set next to the key. Video Studio then hides voice tabs.
 */
export const voiceEnabled = () => process.env.MEDIA_VOICE === "on";
export const elevenConfigured = () => voiceEnabled() && !!process.env.ELEVENLABS_API_KEY;
export const VOICE_ID = /^[A-Za-z0-9]{10,40}$/;

function key() {
  const k = voiceEnabled() ? process.env.ELEVENLABS_API_KEY : "";
  if (!k) throw new HttpError(503, "Voice Studio is nog niet ingericht: de ElevenLabs-sleutel ontbreekt op de server.");
  return k;
}

export function elevenMessage(status: number, code = "") {
  if (status === 401 || status === 403) return "De stemprovider weigert de sleutel van Mavix. Er is niets afgeschreven.";
  if (status === 402 || /insufficient|quota/i.test(code)) return "Het tegoed van Mavix bij de stemprovider is op. Er is niets afgeschreven; probeer het later opnieuw.";
  if (status === 404) return "Deze stem bestaat niet meer. Kies een andere stem.";
  if (status === 422 || status === 400) return "Deze tekst of instelling wordt niet geaccepteerd door de stemprovider.";
  if (status === 429) return "De stemprovider is even druk. Probeer het over een minuut opnieuw.";
  if (status === 504) return "De stemprovider reageerde niet op tijd.";
  return "De stemprovider is tijdelijk niet bereikbaar.";
}

export type Voice = { id: string; name: string; description: string; gender: string; accent: string; age: string; useCase: string; languages: string[]; preview: string | null };
let voiceCache: { at: number; voices: Voice[] } | null = null;

/** Default voices, cached one hour per server process. */
export async function listVoices(): Promise<Voice[]> {
  if (voiceCache && Date.now() - voiceCache.at < 3600_000) return voiceCache.voices;
  const r = await fetch(BASE + "/v2/voices?" + new URLSearchParams({ page_size: "100", voice_type: "default" }), { headers: { "xi-api-key": key() }, cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r?.ok) throw new HttpError(503, elevenMessage(r?.status || 503));
  const d = (await r.json().catch(() => ({}))) as { voices?: Record<string, unknown>[] };
  const voices = (d.voices || [])
    .map((v) => {
      const labels = (v.labels as Record<string, string> | undefined) || {};
      const langs = Array.isArray(v.verified_languages) ? (v.verified_languages as { language?: string }[]).map((l) => String(l.language || "")).filter(Boolean) : [];
      return {
        id: String(v.voice_id || ""),
        name: String(v.name || "").slice(0, 80),
        description: String(v.description || "").slice(0, 200),
        gender: labels.gender || "",
        accent: labels.accent || "",
        age: labels.age || "",
        useCase: labels.use_case || labels.usecase || "",
        languages: [...new Set(langs)],
        preview: typeof v.preview_url === "string" ? v.preview_url : null,
      };
    })
    .filter((v) => VOICE_ID.test(v.id) && v.name);
  voiceCache = { at: Date.now(), voices };
  return voices;
}

export type SpeechSettings = { stability: number; similarityBoost: number; style: number; speed: number; speakerBoost: boolean };
export const DEFAULT_SPEECH: SpeechSettings = { stability: 0.5, similarityBoost: 0.75, style: 0, speed: 1, speakerBoost: true };

export function speechSettingsError(s: SpeechSettings) {
  const r = (n: unknown, a: number, b: number) => typeof n === "number" && Number.isFinite(n) && n >= a && n <= b;
  if (!r(s.stability, 0, 1) || !r(s.similarityBoost, 0, 1) || !r(s.style, 0, 1) || !r(s.speed, 0.7, 1.2) || typeof s.speakerBoost !== "boolean") return "Ongeldige steminstellingen.";
  return null;
}

/** One voice-over as MP3 (44.1 kHz, 128 kbps: available on every paid plan). */
export async function synthesize(o: { voiceId: string; modelId: string; text: string; language: "nl" | "en"; settings: SpeechSettings }) {
  const m = voiceModel(o.modelId);
  if (!m || !VOICE_ID.test(o.voiceId)) throw new HttpError(400, "Kies een stem en een model.");
  const body = {
    text: o.text,
    model_id: m.id,
    ...(m.languageCode ? { language_code: o.language } : {}),
    voice_settings: { stability: o.settings.stability, similarity_boost: o.settings.similarityBoost, style: o.settings.style, use_speaker_boost: o.settings.speakerBoost, speed: o.settings.speed },
  };
  const r = await fetch(BASE + "/v1/text-to-speech/" + o.voiceId + "?output_format=mp3_44100_128", {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  }).catch((e) => (e?.name === "TimeoutError" ? "timeout" : null));
  if (r === "timeout") return { ok: false as const, status: 504, message: elevenMessage(504) };
  if (!r) return { ok: false as const, status: 503, message: elevenMessage(503) };
  if (!r.ok) {
    const d = (await r.json().catch(() => ({}))) as { detail?: { code?: string; status?: string } };
    console.error(JSON.stringify({ event: "elevenlabs_error", status: r.status, code: d.detail?.code || d.detail?.status || "" }));
    return { ok: false as const, status: r.status, message: elevenMessage(r.status, d.detail?.code || d.detail?.status || "") };
  }
  const type = (r.headers.get("content-type") || "").split(";")[0];
  const data = Buffer.from(await r.arrayBuffer());
  if (!type.startsWith("audio/") || data.length < 100) return { ok: false as const, status: 502, message: "De stemprovider gaf geen geluid terug." };
  return { ok: true as const, data };
}
