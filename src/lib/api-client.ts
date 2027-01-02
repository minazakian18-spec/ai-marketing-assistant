import { ruleIdeas } from "./studio-board";
import { emailTopicIdeas, emailTypeById, type EmailTypeId, type TopicIdea } from "./email-wizard";
import { isBrowserDemo } from "./demo";
import type { RouteStyle } from "./content-route";
import type { GenerationRequest } from "./providers/contracts";
import type { EmailRequest } from "./providers/email-mock";
import type { Post } from "./types";
import type { EmailCampaign } from "./email-model";

// Thin client-side wrappers around the Mafix backend's generation routes
// (src/app/api/generate/*). AI calls never happen directly in the browser.
// Every request carries an Idempotency-Key so a double click or network retry
// of the same action is not billed twice (see server/ai-usage.ts). The Auto
// Create/Full Autopilot simulation loops still call the local mock functions.
async function postJson<TResponse>(url: string, body: unknown): Promise<TResponse> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "Er ging iets mis bij het genereren.");
  }
  return response.json();
}

export function generateInstagramContent(request: GenerationRequest): Promise<Post> {
  if (isBrowserDemo()) return import("./providers/mock").then((module) => module.generateContent(request));
  return postJson<Post>("/api/generate/instagram", request);
}

export function generateEmailCampaign(request: EmailRequest): Promise<EmailCampaign> {
  if (isBrowserDemo()) return import("./providers/email-mock").then((module) => module.generateEmail(request));
  return postJson<EmailCampaign>("/api/generate/email", request);
}

export type ContentEditAction = "rewrite" | "shorter" | "longer" | "professional" | "friendly" | "clearer" | "cta" | "alternatives" | "hashtags" | "spelling" | "translate_en" | "translate_nl" | "headline" | "subject" | "button";
export const CONTENT_EDIT_LABELS: [ContentEditAction, string][] = [
  ["rewrite", "Herschrijven"],
  ["shorter", "Korter"],
  ["longer", "Uitgebreider"],
  ["professional", "Professioneler"],
  ["friendly", "Vriendelijker"],
  ["clearer", "Duidelijker"],
  ["cta", "Sterkere call-to-action"],
  ["alternatives", "3 alternatieven"],
  ["headline", "Andere openingszin"],
  ["spelling", "Spelling en grammatica"],
  ["translate_en", "Vertaal naar Engels"],
  ["translate_nl", "Vertaal naar Nederlands"],
];

/** AI quick action on the editor's own text. Returns suggestions; never edits by itself. */
export async function editContentText(action: ContentEditAction, text: string, channel: "instagram" | "email" | "copy"): Promise<string[]> {
  if (isBrowserDemo()) throw new Error("AI-bewerken werkt alleen met een echt account. In de testmodus is je tekst niet gewijzigd.");
  const { results } = await postJson<{ results: string[] }>("/api/generate/edit", { action, text, channel });
  return results;
}

/** Marketing copy for Content Studio (server-side AI, metered). */
export type CampaignDraft = {
  title: string;
  instagram: { caption: string; hashtags: string; visual_brief: string } | null;
  facebook: { caption: string } | null;
  story: { text: string; visual_brief: string } | null;
  email: { subject: string; preview: string; body: string; cta: string } | null;
  copy: { title: string; body: string } | null;
  ctas: string[];
  schedule: { channel: CampaignAiChannel; day_offset: number; time: string }[];
  missing_facts: string[];
};

/** A multi-channel campaign draft (nothing is saved). In test mode: a labelled example, no AI. */
export type CampaignAiChannel = "instagram" | "facebook" | "story" | "email" | "copy";
export async function generateCampaignDraft(goal: string, channels: CampaignAiChannel[], businessName = "", style?: RouteStyle): Promise<{ draft: CampaignDraft; example: boolean }> {
  if (isBrowserDemo()) {
    const who = businessName || "onze zaak";
    const has = (c: string) => channels.includes(c as "instagram");
    const what = goal.split("\n")[0].trim().replace(/[.!]+$/, "");
    const open = { sfeer: what + ".", aanbieding: "Nu bij " + who + ": " + what + ".", persoonlijk: "Hier zijn we trots op: " + what + ".", strak: what + ".", feestelijk: "Vier het met ons mee: " + what + "!", tip: "Handig om te weten: " + what + "." }[style || "sfeer"];
    const end = { sfeer: "Kom langs en proef de sfeer.", aanbieding: "Wees er op tijd bij en kom langs.", persoonlijk: "Kom je het zelf bekijken? We maken graag een praatje.", strak: "Nu bij " + who + ".", feestelijk: "Kom je ook? We zien je graag.", tip: "Nog een vraag? We helpen je graag verder." }[style || "sfeer"];
    return {
      example: true,
      draft: {
        title: what.slice(0, 60),
        instagram: has("instagram") ? { caption: `${open}\n\n${end}`, hashtags: "#lokaal #nieuw #genieten", visual_brief: "Een close-up van het product in natuurlijk licht, met de zaak op de achtergrond." } : null,
        facebook: has("facebook") ? { caption: `${open}\n\nBij ${who} ben je altijd welkom. ${end} Heb je een vraag? Stuur ons gerust een bericht.` } : null,
        story: has("story") ? { text: what.split(" ").slice(0, 8).join(" "), visual_brief: "Een staande foto (9:16) van het product of de zaak, met ruimte onderin voor tekst." } : null,
        email: has("email") ? { subject: what.slice(0, 55), preview: `Nieuws van ${who}`, body: `Hallo [voornaam],\n\n${open}\n\n${end}\n\nTot snel,\n${who}`, cta: "Bekijk het" } : null,
        copy: has("copy") ? { title: what.slice(0, 60), body: `${open} ${end}` } : null,
        ctas: ["Reserveer nu", "Kom langs"],
        schedule: channels.map((c, i) => ({ channel: c, day_offset: i * 2 + 1, time: c === "email" ? "09:30" : "17:00" })),
        missing_facts: ["Testmodus: dit is een voorbeeld zonder AI. Met een echt account schrijft Mafix op basis van je Brand Hub."],
      },
    };
  }
  const { draft } = await postJson<{ draft: CampaignDraft }>("/api/generate/campaign", { goal, channels, style });
  return { draft, example: false };
}

/** A real AI image (OpenAI Images API, server-side). In test mode there is no AI: a clear error, no placeholder. */
export type SlideRequest = { visualStyle: string; slideBrief: string; index: number; total: number; styleReference?: string };
export async function generateImage(o: { mode: "generate" | "edit"; brief: string; format: "square" | "portrait" | "story"; photo?: string; references?: string[]; referenceKind?: "brand" | "inspiration"; slide?: SlideRequest; useBrand?: boolean; location?: { photo: string; label: string } }): Promise<string> {
  if (isBrowserDemo()) throw new Error("In de testmodus maakt Mafix geen AI-afbeeldingen. Met een echt account genereert Mafix hier een nieuwe afbeelding.");
  const { image } = await postJson<{ image: string }>("/api/generate/image", o);
  return image;
}

export type CarouselPlanResult = { title: string; concept: string; audience: string; goal: string; visual_style: string; slides: { headline: string; body: string; image_brief: string }[]; caption: string; hashtags: string };
/** Phase A of a carousel: one coherent plan (server-side AI, metered as one carousel). */
export async function generateCarouselPlan(o: { brief: string; goal: string; slides: number; product?: string; cta?: string; useBrand?: boolean }): Promise<CarouselPlanResult> {
  if (isBrowserDemo()) throw new Error("In de testmodus maakt Mafix geen AI-carrousels. Met een echt account bedenkt Mafix hier het verhaal en de beelden.");
  const { plan } = await postJson<{ plan: CarouselPlanResult }>("/api/generate/carousel", o);
  return plan;
}

export async function generateCopyText(kind: string, prompt: string): Promise<string> {
  if (isBrowserDemo()) throw new Error("AI-teksten maken werkt alleen met een echt account. Je kunt de tekst wel zelf schrijven.");
  const { text } = await postJson<{ text: string }>("/api/generate/copy", { kind, prompt });
  return text;
}
/**
 * E-mail wizard, step 3: 3–5 topics for one e-mail of the chosen type (Brand
 * Hub, season, upcoming holidays). AI with a real account (content_ideas,
 * 1 credit); in test mode, or when AI is unavailable, ideas from fixed rules.
 */
export async function generateEmailIdeas(type: EmailTypeId, profile: Parameters<typeof emailTopicIdeas>[1]): Promise<{ ideas: TopicIdea[]; example: boolean; notice?: string }> {
  const rules = () => emailTopicIdeas(type, profile, new Date());
  if (isBrowserDemo()) return { ideas: rules(), example: true };
  const t = emailTypeById(type)!;
  try {
    const { ideas } = await postJson<{ ideas: GeneratedIdea[] }>("/api/generate/ideas", { count: 5, email: { type: t.label, goal: t.goal } });
    const list = ideas.map((i) => ({ title: i.title, note: i.note })).filter((i) => i.title);
    if (list.length) return { ideas: list.slice(0, 5), example: false };
  } catch (e) {
    return { ideas: rules(), example: true, notice: (e instanceof Error ? e.message + " " : "") + "Hieronder staan ideeën op basis van het seizoen en je Brand Hub." };
  }
  return { ideas: rules(), example: true };
}

export type GeneratedIdea = { title: string; note: string; occasion: string; channel: "instagram" | "story" | "facebook" | "email" | "copy" };
/** New content ideas (Brand Hub, season, holidays). In test mode: ideas from fixed rules, no AI. */
export async function generateContentIdeas(existing: string[], profile: Parameters<typeof ruleIdeas>[0]): Promise<{ ideas: GeneratedIdea[]; example: boolean }> {
  if (isBrowserDemo()) {
    const ideas = ruleIdeas(profile, new Date(), existing.map((title) => ({ title }))).map((i) => ({ title: i.title, note: i.note || "", occasion: i.occasion || "", channel: i.channel || "instagram" }));
    return { ideas, example: true };
  }
  const { ideas } = await postJson<{ ideas: GeneratedIdea[] }>("/api/generate/ideas", { count: 6, existing: existing.slice(0, 40).map((t) => t.slice(0, 160)) });
  return { ideas, example: false };
}
