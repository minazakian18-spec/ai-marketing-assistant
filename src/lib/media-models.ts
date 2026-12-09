// Video and voice models Mavix offers, shared by the studio UI and the server.
// Only models whose request schema is published by the provider are listed,
// and only with the settings that schema documents. Prices are never final:
// see media-pricing.ts (estimate first, reserve a safe maximum, settle after).
//
// Higgsfield (https://docs.higgsfield.ai, checked 9 Dec 2026):
//   kling-video/v2.5-turbo/pro/text-to-video   prompt, duration 5|10, cfg_scale 0-1, negative_prompt
//   kling-video/v2.5-turbo/pro/image-to-video  + image_url
//   minimax/hailuo-2.3/standard/text-to-video  prompt, duration 6|10, prompt_optimizer
//   minimax/hailuo-2.3/standard/image-to-video + image_url
//   higgsfield/genjutsu/motion-transfer/v1.0   prompt?, video_url, image_urls (1-8), resolution 480p|720p|1080p
//   bytedance/seedance-2.0/text-to-video       prompt, resolution, aspect_ratio, duration, generate_audio
//     (documented in the quick start and the model list: 4-15 s, up to 4K).
//     Every Seedance request is first sent to Higgsfield's estimate endpoint,
//     which validates the settings; nothing is reserved or charged when
//     Higgsfield refuses them.
// Not offered: models without a published schema (Seedance video edit /
// extend, Kling 3.0/4.0, Wan), because their settings cannot be verified.
//
// ElevenLabs (https://elevenlabs.io/docs, checked 9 Dec 2026): text to
// speech with the models below; Dutch and English both supported. No voice
// cloning, no music (licence limits resale), no dubbing (endpoint deprecated).

export type MediaProvider = "higgsfield" | "elevenlabs";
export type VideoMode = "text-to-video" | "image-to-video" | "motion-transfer";
export type AspectRatio = "16:9" | "9:16" | "1:1";

export type VideoModel = {
  id: string;
  provider: "higgsfield";
  kind: "video";
  label: string;
  description: string;
  mode: VideoMode;
  path: string;
  durations: number[];
  /** Fixed output length for models without a duration (motion transfer: the source video, max 30 s). */
  maxSeconds: number;
  resolutions?: string[];
  aspectRatios?: AspectRatio[];
  audio?: boolean;
  /** Extra documented options. */
  cfgScale?: boolean;
  negativePrompt?: boolean;
  promptOptimizer?: boolean;
  needsImage?: boolean;
  /** Reference images for motion transfer (1-8). */
  needsImages?: boolean;
  needsVideo?: boolean;
  promptRequired: boolean;
  /** Settings validated by Higgsfield's estimate endpoint before anything is reserved. */
  validatedByEstimate?: boolean;
};

export type VoiceModel = {
  id: string;
  provider: "elevenlabs";
  kind: "voice";
  label: string;
  description: string;
  /** USD per 1,000 characters (ElevenLabs API pricing). */
  usdPer1k: number;
  maxChars: number;
  /** language_code may be sent (not for multilingual v2, which detects it). */
  languageCode: boolean;
};

export const VIDEO_MODELS: VideoModel[] = [
  {
    id: "kling-2.5-turbo-t2v",
    provider: "higgsfield",
    kind: "video",
    label: "Kling 2.5 Turbo Pro",
    description: "Tekst naar video. Sterk in beweging en camerawerk.",
    mode: "text-to-video",
    path: "kling-video/v2.5-turbo/pro/text-to-video",
    durations: [5, 10],
    maxSeconds: 10,
    cfgScale: true,
    negativePrompt: true,
    promptRequired: true,
  },
  {
    id: "kling-2.5-turbo-i2v",
    provider: "higgsfield",
    kind: "video",
    label: "Kling 2.5 Turbo Pro",
    description: "Foto naar video: je productfoto of beeld komt tot leven. Formaat volgt je foto.",
    mode: "image-to-video",
    path: "kling-video/v2.5-turbo/pro/image-to-video",
    durations: [5, 10],
    maxSeconds: 10,
    cfgScale: true,
    negativePrompt: true,
    needsImage: true,
    promptRequired: true,
  },
  {
    id: "hailuo-2.3-t2v",
    provider: "higgsfield",
    kind: "video",
    label: "Hailuo 2.3",
    description: "Tekst naar video. Natuurlijke mensen en scènes.",
    mode: "text-to-video",
    path: "minimax/hailuo-2.3/standard/text-to-video",
    durations: [6, 10],
    maxSeconds: 10,
    promptOptimizer: true,
    promptRequired: true,
  },
  {
    id: "hailuo-2.3-i2v",
    provider: "higgsfield",
    kind: "video",
    label: "Hailuo 2.3",
    description: "Foto naar video met natuurlijke beweging. Formaat volgt je foto.",
    mode: "image-to-video",
    path: "minimax/hailuo-2.3/standard/image-to-video",
    durations: [6, 10],
    maxSeconds: 10,
    promptOptimizer: true,
    needsImage: true,
    promptRequired: true,
  },
  {
    id: "seedance-2.0-t2v",
    provider: "higgsfield",
    kind: "video",
    label: "Seedance 2.0",
    description: "Tekst naar video in het formaat van je kanaal, met of zonder geluid.",
    mode: "text-to-video",
    path: "bytedance/seedance-2.0/text-to-video",
    durations: [5, 10, 15],
    maxSeconds: 15,
    resolutions: ["720p", "1080p"],
    aspectRatios: ["9:16", "16:9", "1:1"],
    audio: true,
    promptRequired: true,
    validatedByEstimate: true,
  },
  {
    id: "genjutsu-motion-transfer",
    provider: "higgsfield",
    kind: "video",
    label: "Motion transfer",
    description: "Neem de beweging uit een video over op je eigen foto's (video naar video).",
    mode: "motion-transfer",
    path: "higgsfield/genjutsu/motion-transfer/v1.0",
    durations: [],
    maxSeconds: 30,
    resolutions: ["480p", "720p", "1080p"],
    needsImages: true,
    needsVideo: true,
    promptRequired: false,
  },
];

export const VOICE_MODELS: VoiceModel[] = [
  { id: "eleven_multilingual_v2", provider: "elevenlabs", kind: "voice", label: "Multilingual v2", description: "Natuurlijk en stabiel; de beste keuze voor voice-overs.", usdPer1k: 0.08, maxChars: 5000, languageCode: false },
  { id: "eleven_v4", provider: "elevenlabs", kind: "voice", label: "Eleven v4", description: "Het nieuwste model, meest expressief.", usdPer1k: 0.08, maxChars: 5000, languageCode: true },
  { id: "eleven_flash_v2_5", provider: "elevenlabs", kind: "voice", label: "Flash v2.5", description: "Snel en voordelig, iets minder expressief.", usdPer1k: 0.04, maxChars: 5000, languageCode: true },
];

export const videoModel = (id: string) => VIDEO_MODELS.find((m) => m.id === id) || null;
export const voiceModel = (id: string) => VOICE_MODELS.find((m) => m.id === id) || null;

export type VideoInput = {
  model: string;
  prompt: string;
  duration?: number;
  resolution?: string;
  aspectRatio?: AspectRatio;
  audio?: boolean;
  cfgScale?: number;
  negativePrompt?: string;
  promptOptimizer?: boolean;
  /** Library file ids (Mavix library), turned into provider URLs on the server. */
  imageFileId?: string;
  imageFileIds?: string[];
  videoFileId?: string;
};

/** Checks the input against the model's documented settings; returns an error in Dutch or null. */
export function videoInputError(i: VideoInput): string | null {
  const m = videoModel(i.model);
  if (!m) return "Kies een ondersteund model.";
  const prompt = (i.prompt || "").trim();
  if (m.promptRequired && prompt.length < 3) return "Beschrijf in een paar woorden wat er in de video moet gebeuren.";
  if (prompt.length > 2000) return "Gebruik maximaal 2.000 tekens voor de beschrijving.";
  if (m.durations.length && !m.durations.includes(Number(i.duration))) return `Kies een duur van ${m.durations.join(" of ")} seconden.`;
  if (!m.durations.length && i.duration !== undefined) return "Dit model volgt de lengte van je bronvideo.";
  if (m.resolutions ? !m.resolutions.includes(String(i.resolution)) : i.resolution !== undefined) return m.resolutions ? `Kies ${m.resolutions.join(", ")}.` : "Dit model heeft geen keuze voor resolutie.";
  if (m.aspectRatios ? !m.aspectRatios.includes(i.aspectRatio as AspectRatio) : i.aspectRatio !== undefined) return m.aspectRatios ? "Kies een beeldverhouding." : "Bij dit model volgt het formaat je foto of video.";
  if (!m.audio && i.audio) return "Dit model maakt geen geluid.";
  if (i.cfgScale !== undefined && (!m.cfgScale || !(i.cfgScale >= 0 && i.cfgScale <= 1))) return "Ongeldige promptsterkte.";
  if (i.negativePrompt && (!m.negativePrompt || i.negativePrompt.length > 500)) return "Ongeldige uitsluitingen.";
  if (i.promptOptimizer !== undefined && !m.promptOptimizer) return "Dit model heeft geen promptoptimalisatie.";
  if (m.needsImage ? !i.imageFileId : !!i.imageFileId) return m.needsImage ? "Kies een foto uit je bibliotheek of upload er een." : "Dit model gebruikt geen foto.";
  if (m.needsImages ? !(i.imageFileIds?.length && i.imageFileIds.length <= 8) : !!i.imageFileIds?.length) return m.needsImages ? "Kies 1 tot 8 foto's." : "Dit model gebruikt geen referentiefoto's.";
  if (m.needsVideo ? !i.videoFileId : !!i.videoFileId) return m.needsVideo ? "Kies een bronvideo (minstens 4 seconden)." : "Dit model gebruikt geen bronvideo.";
  return null;
}

/** Seconds of output used for a price ceiling. */
export const videoSeconds = (i: VideoInput) => {
  const m = videoModel(i.model);
  return m ? (m.durations.length ? Number(i.duration) : m.maxSeconds) : 0;
};
