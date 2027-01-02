import { POST_GOALS, goalById, missingDetails, type PostGoal } from "./post-wizard.ts";
import { socialProblems } from "./social-platforms.ts";
import { scheduleProblems } from "./instagram-publish.ts";
import type { CampaignChannel } from "./campaigns";

// Content Studio > Maken: one route of five steps (what, style, photo and
// subject, check, done) for an Instagram/Facebook post and story, an e-mail
// and an extra text. Pure data and rules; the screens are in
// src/components/studio/route, storage in content-route-store.ts.

export type RoutePart = CampaignChannel;
export const ROUTE_PARTS: RoutePart[] = ["instagram", "instagram_story", "facebook", "facebook_story", "email", "copy"];
/** "Alles in één keer": everything except the extra text, which few customers need. */
export const ROUTE_ALL: RoutePart[] = ["instagram", "instagram_story", "facebook", "facebook_story", "email"];
export const ROUTE_STEPS = ["Wat", "Stijl", "Foto en onderwerp", "Bekijken", "Klaar"] as const;
export type RouteStep = 1 | 2 | 3 | 4 | 5;

/** The fixed examples a customer can point at. They cost no AI: only the direction goes along with the request. */
export const ROUTE_STYLE_IDS = ["sfeer", "aanbieding", "persoonlijk", "strak", "feestelijk", "tip"] as const;
export type RouteStyle = (typeof ROUTE_STYLE_IDS)[number];
export const ROUTE_STYLES: { id: RouteStyle; label: string; hint: string }[] = [
  { id: "sfeer", label: "Sfeer", hint: "Grote foto, weinig tekst" },
  { id: "aanbieding", label: "Aanbieding", hint: "Je aanbod valt meteen op" },
  { id: "persoonlijk", label: "Persoonlijk", hint: "De mensen achter je zaak" },
  { id: "strak", label: "Strak", hint: "Rustig en modern" },
  { id: "feestelijk", label: "Feestelijk", hint: "Voor een feest of evenement" },
  { id: "tip", label: "Tip", hint: "Deel iets waar je klant wat aan heeft" },
];
export const isRouteStyle = (v: unknown): v is RouteStyle => ROUTE_STYLES.some((s) => s.id === v);

/** What the route remembers on the campaign (campaign.route). The texts stay on the posts and the e-mail. */
export type RouteState = {
  version: 1;
  /** The step to continue at. */
  step: RouteStep;
  parts: RoutePart[];
  /** "verras": Mafix picks the style that fits the subject. */
  style?: RouteStyle | "verras";
  /** A different style for one part. */
  styles?: Partial<Record<RoutePart, RouteStyle>>;
  goal?: PostGoal;
  details: Record<string, string>;
  /** Without the text of a story on it. */
  photo?: string;
  photos?: Partial<Record<RoutePart, string>>;
  /** The record each part is stored in (post, e-mail or text id). */
  items: Partial<Record<RoutePart, string>>;
  /** The subject the texts were written from; differs after the customer changed it. */
  brief?: string;
  /** The customer finished step 5. */
  done?: boolean;
};

export const isStory = (p: RoutePart): p is "instagram_story" | "facebook_story" => p === "instagram_story" || p === "facebook_story";
export const isSocial = (p: RoutePart) => p !== "email" && p !== "copy";
export const platformOf = (p: RoutePart) => (p === "facebook" || p === "facebook_story" ? ("facebook" as const) : ("instagram" as const));
export const sortParts = (parts: RoutePart[]) => ROUTE_PARTS.filter((p) => parts.includes(p));

export const emptyRoute = (o: Partial<RouteState> = {}): RouteState => ({ version: 1, step: 1, parts: [], details: {}, items: {}, ...o });

/** "Verras me": the style that fits the subject. */
export function styleFor(r: Pick<RouteState, "style" | "styles" | "goal">, part?: RoutePart): RouteStyle {
  const own = part && r.styles?.[part];
  if (own) return own;
  if (r.style && r.style !== "verras") return r.style;
  return r.goal === "promo" ? "aanbieding" : r.goal === "event" ? "feestelijk" : r.goal === "product" ? "strak" : r.goal === "behind" ? "persoonlijk" : "sfeer";
}
export const photoFor = (r: Pick<RouteState, "photo" | "photos">, part: RoutePart) => r.photos?.[part] || r.photo || "";

// ---------------------------------------------------------------- subject

const DUTCH_DAY = (d: string) => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T12:00:00") : null;
  return t && !Number.isNaN(t.getTime()) ? t.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" }) : d;
};
/** Extra fields under "Meer opties", next to those of the subject. */
export const ROUTE_EXTRA = ["cta", "language"] as const;

/** The facts the customer gave, as one text for the writer. Nothing is added. */
export function routeBrief(r: Pick<RouteState, "goal" | "details">) {
  const g = goalById(r.goal);
  const v = (k: string) => (r.details[k] || "").trim();
  const lines = [v("what")];
  for (const f of g?.fields || []) if (f.id !== "what" && v(f.id)) lines.push(f.label.replace(/ \(optioneel\)$/, "").replace(/\?$/, "") + ": " + (f.type === "date" ? DUTCH_DAY(v(f.id)) : v(f.id)));
  if (g) lines.push("Soort bericht: " + g.label);
  if (v("cta")) lines.push("Wat de klant moet doen: " + v("cta"));
  if (v("language") === "en") lines.push("Schrijf in het Engels.");
  return lines.filter(Boolean).join("\n").slice(0, 1000);
}
export function routeTitle(r: Pick<RouteState, "goal" | "details">) {
  return ((r.details.what || "").trim().split("\n")[0] || goalById(r.goal)?.label || "Nieuwe content").slice(0, 80);
}
/** What still has to be filled in before Mafix can write. */
export function missingSubject(r: Pick<RouteState, "goal" | "details">): string[] {
  // The goal buttons help, but a customer who just writes something may go on.
  const open = r.goal ? missingDetails(r.goal, r.details) : [];
  if (open.length) return ["Vul nog in: " + open.map((m) => m.replace(/\?$/, "").toLowerCase()).join(", ") + "."];
  return (r.details.what || "").trim().length < 5 ? ["Vertel iets meer, in minstens een paar woorden."] : [];
}

// ---------------------------------------------------------------- texts and checks

export type RouteTexts = {
  instagram?: { caption: string; hashtags: string };
  instagram_story?: { text: string };
  facebook?: { caption: string };
  facebook_story?: { text: string };
  email?: { subject: string; preview: string; body: string; cta: string };
  copy?: { title: string; body: string };
};
export const EMPTY_TEXTS: Required<RouteTexts> = {
  instagram: { caption: "", hashtags: "" },
  instagram_story: { text: "" },
  facebook: { caption: "" },
  facebook_story: { text: "" },
  email: { subject: "", preview: "", body: "", cta: "" },
  copy: { title: "", body: "" },
};

/** Places the writer left open, like "[prijs]". [voornaam] is filled in per contact when the e-mail is sent. */
export function openSpots(text: string) {
  return [...new Set((text.match(/\[[^\]\n]{2,80}\]/g) || []).filter((m) => m.toLowerCase() !== "[voornaam]"))];
}
const allText = (t: object | undefined) => Object.values(t || {}).join("\n");

/** Why this part cannot be placed or planned yet (empty = ready). A draft can always be kept. */
export function partProblems(part: RoutePart, texts: RouteTexts, photo: string): string[] {
  const t = texts[part];
  const out = openSpots(allText(t)).map((s) => "Vul nog in: " + s.slice(1, -1));
  if (part === "email") {
    const m = texts.email;
    if (!m?.subject.trim() || !m.body.trim()) out.push("Schrijf een onderwerp en een tekst.");
  } else if (part === "copy") {
    if (!texts.copy?.body.trim()) out.push("Schrijf een tekst.");
  } else if (isStory(part)) {
    // Without a photo the story is the text on a coloured background.
    if (!photo && !(t as { text: string } | undefined)?.text.trim()) out.push("Kies een foto of schrijf een tekst.");
  } else {
    const c = part === "instagram" ? texts.instagram : texts.facebook;
    if (!c?.caption.trim()) out.push("Schrijf een tekst.");
    if (part === "instagram" && !photo) out.push("Kies een foto. Instagram plaatst geen berichten zonder beeld.");
    else out.push(...socialProblems({ caption: c?.caption || "", hashtags: texts.instagram && part === "instagram" ? texts.instagram.hashtags : "", media: photo ? [photo] : [], contentType: "Post", platforms: [platformOf(part)] }));
  }
  return out;
}
export const momentProblems = (date: string, now = new Date()) => scheduleProblems(date, now);

// ---------------------------------------------------------------- validation (workspace save)

const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
const map = (v: unknown, ok: (x: unknown) => boolean) => v === undefined || (!!v && typeof v === "object" && !Array.isArray(v) && Object.entries(v).every(([k, x]) => ROUTE_PARTS.includes(k as RoutePart) && ok(x)));
const PHOTO = /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+|\/api\/library\/media\/[0-9a-f-]{36})$/i;
const photoValid = (v: unknown) => typeof v === "string" && PHOTO.test(v);
export function routeValid(v: unknown): v is RouteState {
  const r = v as RouteState;
  return (
    !!r &&
    typeof r === "object" &&
    r.version === 1 &&
    [1, 2, 3, 4, 5].includes(r.step) &&
    Array.isArray(r.parts) &&
    r.parts.length <= ROUTE_PARTS.length &&
    r.parts.every((p) => ROUTE_PARTS.includes(p)) &&
    (r.style === undefined || r.style === "verras" || isRouteStyle(r.style)) &&
    map(r.styles, isRouteStyle) &&
    (r.goal === undefined || POST_GOALS.some((g) => g.id === r.goal)) &&
    !!r.details &&
    typeof r.details === "object" &&
    Object.keys(r.details).length <= 20 &&
    Object.entries(r.details).every(([k, x]) => str(k, 40) && str(x, 1200)) &&
    (r.photo === undefined || photoValid(r.photo)) &&
    map(r.photos, photoValid) &&
    map(r.items ?? {}, (x) => str(x, 80)) &&
    !!r.items &&
    (r.brief === undefined || str(r.brief, 1000)) &&
    (r.done === undefined || typeof r.done === "boolean")
  );
}
