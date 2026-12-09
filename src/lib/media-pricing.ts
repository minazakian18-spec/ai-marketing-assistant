// Price registry and credit maths for Video and Voice Studio.
// Every request is estimated before it starts; the estimate is never final.
//   1. estimate   provider price for this request (Higgsfield estimate
//                 endpoint; ElevenLabs characters x price per 1K)
//   2. reserve    ceil(maximum USD x EUR/USD x safety margin / EUR per credit);
//                 when the provider price is unknown, a safe ceiling per
//                 second is used (not for models whose settings only the
//                 provider's estimate can validate: those do not start)
//   3. settle     charge what the final price works out to, never more than
//                 reserved; the rest goes back to the balance
// All numbers come from the admin settings (media_settings); nothing here is
// a final price list.

import { videoModel, videoSeconds, voiceModel, type VideoInput } from "./media-models.ts";

export type MediaSettings = {
  /** Paid generation is off until an admin switches it on. */
  enabled: boolean;
  /** Monthly credits per plan (Starter, Professional, Business). Provisional. */
  planCredits: { starter: number; growth: number; autopilot: number };
  /** Target maximum direct API cost per credit, in euros. */
  eurPerCredit: number;
  /** Multiplier on the provider price, for exchange rates and price changes. */
  safetyMargin: number;
  /** Exchange rate: providers bill in USD. */
  eurPerUsd: number;
  /** Credits one workspace may use per day (0 = no daily limit). */
  dailyCreditLimit: number;
  /** All workspaces together, per calendar month. */
  globalMonthlyBudgetUsd: number;
  /** Ceiling when Higgsfield cannot estimate a request. */
  unknownUsdPerSecond: number;
  /** Video or voice jobs running at the same time per workspace. */
  maxActiveJobs: number;
};

export const DEFAULT_MEDIA_SETTINGS: MediaSettings = {
  enabled: false,
  planCredits: { starter: 150, growth: 400, autopilot: 1000 },
  eurPerCredit: 0.05,
  safetyMargin: 1.25,
  eurPerUsd: 0.93,
  dailyCreditLimit: 200,
  globalMonthlyBudgetUsd: 50,
  unknownUsdPerSecond: 0.4,
  maxActiveJobs: 3,
};

/** Plan names as shown for media credits (internal plan ids stay unchanged). */
export const MEDIA_PLAN_LABEL = { starter: "Starter", growth: "Professional", autopilot: "Business" } as const;

export type Estimate = {
  provider: "higgsfield" | "elevenlabs";
  model: string;
  currency: "USD";
  /** Expected provider cost. */
  usd: number;
  /** Highest cost this request can have (what is reserved). */
  maxUsd: number;
  credits: number;
  reserveCredits: number;
  basis: "provider_estimate" | "price_table" | "ceiling";
  safetyMargin: number;
  eurPerUsd: number;
  eurPerCredit: number;
  units: { seconds?: number; characters?: number; resolution?: string; audio?: boolean };
  final: false;
};

const round4 = (n: number) => Math.round(n * 10000) / 10000;
export const creditsFor = (usd: number, s: Pick<MediaSettings, "eurPerCredit" | "eurPerUsd" | "safetyMargin">) => (usd > 0 ? Math.max(1, Math.ceil(round4((usd * s.eurPerUsd * s.safetyMargin) / s.eurPerCredit))) : 0);

/**
 * Video estimate. providerUsd: what Higgsfield's estimate endpoint returned
 * (null when it could not be reached); then a safe ceiling is reserved.
 * Returns null when the price is unknown for a model whose settings only the
 * provider can validate (then the request does not start).
 */
export function videoEstimate(input: VideoInput, providerUsd: number | null, s: MediaSettings): Estimate | null {
  const m = videoModel(input.model);
  if (!m) throw new Error("unknown model");
  const seconds = videoSeconds(input);
  const ceiling = round4(seconds * s.unknownUsdPerSecond);
  const known = providerUsd !== null && Number.isFinite(providerUsd) && providerUsd > 0;
  if (!known && m.validatedByEstimate) return null;
  const usd = known ? round4(providerUsd!) : ceiling;
  return {
    provider: "higgsfield",
    model: m.id,
    currency: "USD",
    usd,
    maxUsd: usd,
    credits: creditsFor(usd, s),
    reserveCredits: creditsFor(usd, s),
    basis: known ? "provider_estimate" : "ceiling",
    safetyMargin: s.safetyMargin,
    eurPerUsd: s.eurPerUsd,
    eurPerCredit: s.eurPerCredit,
    units: { seconds, ...(input.resolution ? { resolution: input.resolution } : {}), ...(input.audio !== undefined ? { audio: input.audio } : {}) },
    final: false,
  };
}

export function voiceEstimate(modelId: string, characters: number, s: MediaSettings): Estimate {
  const m = voiceModel(modelId);
  if (!m) throw new Error("unknown model");
  const usd = round4((Math.max(0, characters) / 1000) * m.usdPer1k);
  return {
    provider: "elevenlabs",
    model: m.id,
    currency: "USD",
    usd,
    maxUsd: usd,
    credits: creditsFor(usd, s),
    reserveCredits: creditsFor(usd, s),
    basis: "price_table",
    safetyMargin: s.safetyMargin,
    eurPerUsd: s.eurPerUsd,
    eurPerCredit: s.eurPerCredit,
    units: { characters },
    final: false,
  };
}

/** What to charge after the job: never more than reserved. */
export const chargeFor = (finalUsd: number | null, reserved: number, s: MediaSettings) => (finalUsd === null ? reserved : Math.min(reserved, creditsFor(finalUsd, s)));

/** Warning level for the credit meter: 80% used = warn, 100% = empty. */
export function creditLevel(balance: number, granted: number): "ok" | "warn" | "empty" {
  if (balance <= 0) return "empty";
  if (granted > 0 && balance <= granted * 0.2) return "warn";
  return "ok";
}

export function settingsError(s: MediaSettings): string | null {
  const int = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
  const num = (n: unknown, min: number, max: number) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
  if (typeof s.enabled !== "boolean") return "Ongeldige schakelaar.";
  if (!s.planCredits || !int(s.planCredits.starter, 0, 100000) || !int(s.planCredits.growth, 0, 100000) || !int(s.planCredits.autopilot, 0, 100000)) return "Credits per plan: hele getallen van 0 tot 100.000.";
  if (!num(s.eurPerCredit, 0.001, 10)) return "Euro per credit: tussen 0,001 en 10.";
  if (!num(s.safetyMargin, 1, 3)) return "Veiligheidsmarge: tussen 1,0 en 3,0.";
  if (!num(s.eurPerUsd, 0.1, 10)) return "Wisselkoers: tussen 0,1 en 10.";
  if (!int(s.dailyCreditLimit, 0, 100000)) return "Daglimiet: een heel getal (0 = geen limiet).";
  if (!num(s.globalMonthlyBudgetUsd, 0, 1000000)) return "Maandbudget: 0 of hoger.";
  if (!num(s.unknownUsdPerSecond, 0.01, 10)) return "Plafond per seconde: tussen 0,01 en 10 USD.";
  if (!int(s.maxActiveJobs, 1, 20)) return "Gelijktijdige taken: 1 tot 20.";
  return null;
}
