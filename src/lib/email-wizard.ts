import type { Contact, Profile } from "./types";
import type { EmailKind, EmailSettings } from "./email-model";
import { consentOf } from "./contact-segments.ts";
import { audienceFilter, EVERYONE, splitAudience, TAG_PREFIX } from "./email-send.ts";
import { ideaMoments } from "./studio-board.ts";
import { localDateTime } from "./instagram-model.ts";

// "E-mail maken" as a wizard of exactly five steps (components/email/wizard.tsx):
// 1 type, 2 audience, 3 topic, 4 details (optional, prefilled from Brand Hub),
// 5 check and send. Everything here is pure so it can be tested and shared.

export const WIZARD_STEPS = ["Doel", "Doelgroep", "Inhoud", "Schrijfstijl", "Afronding"] as const;
/** After the five steps: the generated e-mail, to check, adjust and send (separate from generating). */
export const RESULT_STEP = 6;
/** Version of the step layout stored in the wizard state (1 = the earlier order). */
export const WIZARD_FLOW = 2;

// ------------------------------------------------------------------ style

export type EmailTone = "vriendelijk" | "professioneel" | "enthousiast" | "informeel" | "zakelijk";
export type EmailStyle = { tone: EmailTone; length: "kort" | "gemiddeld" | "lang"; language: "nl" | "en"; address: "je" | "u"; emoji: "geen" | "weinig" };
export const EMAIL_TONES: { id: EmailTone; label: string }[] = [
  { id: "vriendelijk", label: "Vriendelijk" },
  { id: "professioneel", label: "Professioneel" },
  { id: "enthousiast", label: "Enthousiast" },
  { id: "informeel", label: "Informeel" },
  { id: "zakelijk", label: "Zakelijk" },
];
export const EMAIL_LENGTHS: { id: EmailStyle["length"]; label: string; hint: string }[] = [
  { id: "kort", label: "Kort", hint: "2 à 3 zinnen" },
  { id: "gemiddeld", label: "Gemiddeld", hint: "een paar korte alinea's" },
  { id: "lang", label: "Uitgebreid", hint: "meer uitleg" },
];

/** Schrijfstijl starts from the Brand Hub's brand voice; the owner only changes what differs. */
export function styleDefaults(profile: { voice?: string }): EmailStyle {
  const v = (profile.voice || "").toLowerCase();
  const tone: EmailTone = /zakelijk|formeel/.test(v) ? "zakelijk" : /professioneel|deskundig/.test(v) ? "professioneel" : /enthousiast|energiek|speels/.test(v) ? "enthousiast" : /informeel|losjes|casual/.test(v) ? "informeel" : "vriendelijk";
  return { tone, length: "gemiddeld", language: "nl", address: /\bu\b|u-vorm|formeel/.test(v) ? "u" : "je", emoji: /emoji/.test(v) && !/geen emoji/.test(v) ? "weinig" : "geen" };
}

/** Afronding: practical details for the end of the e-mail. */
export type EmailFinish = { contact: string; deadline: string; sender: string; extra: string };
export const emptyFinish = (): EmailFinish => ({ contact: "", deadline: "", sender: "", extra: "" });

/** Which content fields a goal needs (Inhoud shows only these). */
export function contentFields(type: EmailTypeId | "") {
  return {
    product: type === "offer" || type === "product" || type === "newsletter",
    offer: type === "offer" || type === "winback",
    code: type === "offer" || type === "winback" || type === "thanks",
    event: type === "event",
  };
}

/**
 * Prices, percentages and codes in a generated text that the owner did not
 * give (topic, offer, code, extra, Brand Hub offers). Mavix never invents an
 * offer: these are shown as a warning so the owner checks them before sending.
 */
export function inventedClaims(text: string, sources: string[]): string[] {
  const known = sources.join(" ").toLowerCase().replace(/\s+/g, " ");
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").replace(",", ".");
  const knownNorm = norm(known);
  const found = new Set<string>();
  const patterns = [/\d+(?:[.,]\d+)?\s?%/g, /€\s?\d+(?:[.,]\d{1,2})?(?:[.,]-)?/g, /\d+(?:[.,]\d{1,2})?\s?euro\b/gi, /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{5,20}\b/g];
  for (const re of patterns) for (const m of text.match(re) || []) if (!knownNorm.includes(norm(m)) && !known.includes(m.toLowerCase())) found.add(m.trim());
  return [...found].slice(0, 5);
}

export type EmailTypeId = "offer" | "newsletter" | "product" | "event" | "winback" | "thanks";

export const EMAIL_TYPES: {
  id: EmailTypeId;
  label: string;
  hint: string;
  /** Stored campaign kind (existing, validated list in email-model.ts). */
  kind: EmailKind;
  /** Default button text when the Brand Hub has none. */
  cta: string;
  /** What the e-mail is for, given to the writer (AI or test mode). */
  goal: string;
  example: string;
}[] = [
  {
    id: "offer",
    label: "Aanbieding of actie",
    hint: "Vertel over een korting, actie of deal die nu loopt.",
    kind: "Create Promotion",
    cta: "Bekijk de aanbieding",
    goal: "Promotional e-mail about an offer or deal the owner already runs. Mention the offer and the discount code only as given; never invent a discount, price or deadline.",
    example: "Bijv. deze week 2 pizza's halen, 1 betalen",
  },
  {
    id: "newsletter",
    label: "Nieuwsbrief",
    hint: "Deel je laatste nieuws, tips en wat er bij jou speelt.",
    kind: "Create Newsletter",
    cta: "Lees meer",
    goal: "Newsletter with the latest news, tips and updates from the business.",
    example: "Bijv. ons nieuws van deze maand en de openingstijden rond de feestdagen",
  },
  {
    id: "product",
    label: "Nieuw product of nieuwe dienst",
    hint: "Laat zien wat er nieuw is en waarom het de moeite waard is.",
    kind: "Create Campaign",
    cta: "Ontdek het nu",
    goal: "Announce a new product or service of the business: what it is, who it is for and why it is worth trying.",
    example: "Bijv. onze nieuwe vegetarische lunchkaart",
  },
  {
    id: "event",
    label: "Evenement of uitnodiging",
    hint: "Nodig klanten uit voor een opening, proeverij of workshop.",
    kind: "Create Campaign",
    cta: "Meld je aan",
    goal: "Invitation to an event (for example an opening, tasting or workshop). Use only the date, time and place the owner gave; do not invent them.",
    example: "Bijv. proeverij op 19 december om 19.00 uur in de winkel",
  },
  {
    id: "winback",
    label: "Klanten terughalen",
    hint: "“We missen je”: voor klanten die je een tijdje niet zag.",
    kind: "Re-engagement Email",
    cta: "Kom weer eens langs",
    goal: "Win-back e-mail ('we miss you') for customers who have not visited or bought in a while. Warm and personal, never guilt-tripping.",
    example: "Bijv. we hebben je een tijdje niet gezien, dit is er nieuw",
  },
  {
    id: "thanks",
    label: "Bedankje of feestdag",
    hint: "Bedank je klanten of wens ze fijne feestdagen.",
    kind: "Create Follow-up",
    cta: "Bezoek onze website",
    goal: "Thank-you or holiday greeting to customers. Warm and personal; selling is secondary.",
    example: "Bijv. fijne feestdagen en bedankt voor het afgelopen jaar",
  },
];

export const emailTypeById = (id?: string) => EMAIL_TYPES.find((t) => t.id === id);

/** Best guess of the wizard type for campaigns made before the wizard (autopilot, old editor). */
export function typeForKind(kind: EmailKind): EmailTypeId {
  if (kind === "Create Promotion") return "offer";
  if (kind === "Create Newsletter") return "newsletter";
  if (kind === "Re-engagement Email") return "winback";
  if (kind === "Create Follow-up" || kind === "Create Welcome Email") return "thanks";
  return "product";
}

export type EmailImageSource = "brand" | "library" | "ai" | "none";

/** Wizard progress stored on the campaign, so the owner can stop and continue later. */
export type EmailWizardState = {
  step: number;
  type: EmailTypeId | "";
  product: string;
  offer: string;
  code: string;
  image: EmailImageSource;
  /** Write the text yourself: step 5 then starts empty instead of generating. */
  manual?: boolean;
  /** The inputs the current text was generated from (see generationKey). */
  generatedFrom?: string;
  /** Step layout version (WIZARD_FLOW); missing = the earlier order. */
  flow?: number;
  /** Event goal: when and where. */
  eventInfo?: string;
  style?: EmailStyle;
  finish?: EmailFinish;
};

export const emptyWizardState = (): EmailWizardState => ({ step: 1, type: "", product: "", offer: "", code: "", image: "none", flow: WIZARD_FLOW });

/** A stored state in the current step layout (older campaigns used 5 = check and send, 4 = details). */
export function migrateWizard(w: EmailWizardState): EmailWizardState {
  if (w.flow === WIZARD_FLOW) return w;
  return { ...w, flow: WIZARD_FLOW, step: w.step >= 5 ? RESULT_STEP : w.step === 4 ? 3 : w.step };
}

const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
export function emailWizardValid(w: unknown): boolean {
  const v = w as Record<string, unknown> | null;
  return (
    !!v &&
    typeof v === "object" &&
    Number.isInteger(v.step) &&
    Number(v.step) >= 1 &&
    Number(v.step) <= RESULT_STEP &&
    (v.type === "" || EMAIL_TYPES.some((t) => t.id === v.type)) &&
    str(v.product, 200) &&
    str(v.offer, 300) &&
    str(v.code, 40) &&
    ["brand", "library", "ai", "none"].includes(String(v.image)) &&
    (v.manual === undefined || typeof v.manual === "boolean") &&
    (v.generatedFrom === undefined || str(v.generatedFrom, 4000)) &&
    (v.flow === undefined || v.flow === 1 || v.flow === WIZARD_FLOW) &&
    (v.eventInfo === undefined || str(v.eventInfo, 300)) &&
    (v.style === undefined || styleValid(v.style)) &&
    (v.finish === undefined || finishValid(v.finish))
  );
}
function styleValid(s: unknown) {
  const v = s as Record<string, unknown> | null;
  return !!v && typeof v === "object" && EMAIL_TONES.some((t) => t.id === v.tone) && ["kort", "gemiddeld", "lang"].includes(String(v.length)) && ["nl", "en"].includes(String(v.language)) && ["je", "u"].includes(String(v.address)) && ["geen", "weinig"].includes(String(v.emoji));
}
function finishValid(f: unknown) {
  const v = f as Record<string, unknown> | null;
  return !!v && typeof v === "object" && str(v.contact, 200) && str(v.deadline, 40) && str(v.sender, 80) && str(v.extra, 600);
}

/** Same inputs → same key: step 5 only writes a new text when something changed. */
export function generationKey(o: { type: string; audience: string; topic: string; product: string; offer: string; code: string; cta: string; style?: EmailStyle; finish?: EmailFinish; eventInfo?: string }) {
  const base: unknown[] = [o.type, o.audience, o.topic.trim(), o.product, o.offer.trim(), o.code.trim(), o.cta.trim()];
  // Style and Afronding only count once set, so keys of older e-mails stay the same.
  if (o.style || o.finish || o.eventInfo?.trim()) base.push(o.style || null, o.finish ? [o.finish.contact.trim(), o.finish.deadline, o.finish.sender.trim(), o.finish.extra.trim()] : null, o.eventInfo?.trim() || "");
  return JSON.stringify(base);
}

// ------------------------------------------------------------------ audience

/** Contact groups Mavix knows, with the stored (stable) segment name as id. */
export const BASE_AUDIENCES: { id: string; label: string; hint: string; group?: string }[] = [
  { id: "Alle contacten", label: "Alle contacten", hint: "Iedereen die zich heeft aangemeld" },
  { id: "VIP klanten", label: "Vaste klanten", hint: "Je trouwe klanten", group: "Vaste klanten" },
  { id: "Nieuwe klanten", label: "Nieuwe klanten", hint: "Net klant of net aangemeld", group: "Nieuw" },
  { id: "Inactief 60+ dagen", label: "Inactief", hint: "Al een tijdje niet gezien", group: "Inactief" },
];
const LEGACY_LABEL: Record<string, string> = { "Recente kopers": "Klanten", Nieuwsbriefabonnees: "Nieuwsbriefabonnees" };

/** Readable name of a stored audience, e.g. "Vaste klanten + Tag “Lunch”". */
export function audienceLabel(audience: string) {
  return (
    splitAudience(audience)
      .map((p) => (p.startsWith(TAG_PREFIX) ? `Tag “${p.slice(TAG_PREFIX.length)}”` : BASE_AUDIENCES.find((a) => a.id === p)?.label || LEGACY_LABEL[p] || p))
      .join(" + ") || "Alle contacten"
  );
}

const norm = (e: string) => e.trim().toLowerCase();

/**
 * Contacts in an audience, split by opt-in. Only "optIn" receive the e-mail:
 * a signup through a Mavix form (consentOf "proven"), exactly as the server
 * selects recipients. Unsubscribed contacts are not counted at all.
 */
export function audienceCounts(audience: string, contacts: Contact[]) {
  const match = audienceFilter(audience);
  const seen = new Set<string>();
  let optIn = 0,
    withoutOptIn = 0;
  for (const c of contacts) {
    if (match && !match(c)) continue;
    const key = norm(c.email);
    if (seen.has(key)) continue;
    seen.add(key);
    const consent = consentOf(c);
    if (consent === "proven") optIn++;
    else if (consent !== "none") withoutOptIn++;
  }
  return { optIn, withoutOptIn };
}

export type AudienceOption = { id: string; label: string; hint: string; kind: "segment" | "group" | "tag"; optIn: number };

/** The segments and tags from Contacten, each with its live number of opt-in contacts. */
export function audienceOptions(contacts: Contact[]): AudienceOption[] {
  const known = new Set(BASE_AUDIENCES.map((a) => a.group).filter(Boolean) as string[]);
  const groups = [...new Set(contacts.map((c) => c.group?.trim() || "").filter((g) => g && !known.has(g)))].sort((a, b) => a.localeCompare(b, "nl"));
  const tags = [...new Set(contacts.flatMap((c) => c.tags || []).map((t) => t.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "nl"));
  const count = (id: string) => audienceCounts(id, contacts).optIn;
  return [
    ...BASE_AUDIENCES.map((a) => ({ id: a.id, label: a.label, hint: a.hint, kind: "segment" as const, optIn: count(a.id) })),
    ...groups.map((g) => ({ id: g, label: g, hint: "Eigen segment", kind: "group" as const, optIn: count(g) })),
    ...tags.map((t) => ({ id: TAG_PREFIX + t, label: t, hint: "Tag", kind: "tag" as const, optIn: count(TAG_PREFIX + t) })),
  ];
}

/** Toggle one option; "Alle contacten" (or the older "Nieuwsbriefabonnees") stands on its own. */
export function toggleAudience(current: string, id: string) {
  const now = splitAudience(current).filter((p) => !EVERYONE.has(p));
  if (EVERYONE.has(id)) return "Alle contacten";
  const next = now.includes(id) ? now.filter((p) => p !== id) : [...now, id];
  return next.length ? next.join(" + ") : "Alle contacten";
}

// --------------------------------------------------------------------- ideas

type ProfileLike = Pick<Profile, "name"> & Partial<Pick<Profile, "productList" | "products" | "offers">>;

export type TopicIdea = { title: string; note: string };

/** Greeting per holiday; an empty string means: not a moment for a greeting. */
const GREETING: Record<string, string> = {
  Nieuwjaar: "Gelukkig nieuwjaar",
  Pasen: "Fijne paasdagen",
  Kerst: "Fijne kerstdagen",
  Oudejaarsavond: "Een goede jaarwisseling",
  "Black Friday": "",
  Carnaval: "",
  Halloween: "",
};

const productNames = (p: ProfileLike) =>
  p.productList?.length
    ? p.productList.filter((x) => x.active !== false && x.name?.trim()).map((x) => x.name.trim())
    : (p.products || "")
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);

/**
 * Topic ideas without AI (test mode, or when AI is not reachable): built from
 * the e-mail type, the Brand Hub, the season and upcoming Dutch holidays.
 * Ideas are directions for the owner; Mavix never states an offer as fact.
 */
export function emailTopicIdeas(type: EmailTypeId, profile: ProfileLike, now: Date): TopicIdea[] {
  const { season, seasonHint, occasions } = ideaMoments(now);
  const name = profile.name?.trim() || "ons bedrijf";
  const products = productNames(profile);
  const product = products[0] || "";
  const offers = (profile.offers || "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const when = (date: string) => new Date(date + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "long" });
  const next = occasions[0];
  const ideas: TopicIdea[] = [];
  const add = (title: string, note: string) => ideas.push({ title, note });
  switch (type) {
    case "offer":
      offers.slice(0, 2).forEach((o) => add(`Onder de aandacht: ${o}`, "Deze aanbieding staat in je Brand Hub. Vertel kort wat het is en tot wanneer het geldt."));
      if (next) add(`Een ${next.name}-actie`, `${next.name} is op ${when(next.date)}. Heb je een actie rond ${next.hint}? Noem alleen een korting die je echt geeft.`);
      if (product) add(`Actie op ${product}`, `Zet ${product} in het zonnetje met de actie die je nu hebt.`);
      add(`${season}actie voor vaste klanten`, `Een bedankje voor je trouwe klanten, passend bij de ${season.toLowerCase()}: ${seasonHint}.`);
      break;
    case "newsletter":
      add(`Wat er deze maand speelt bij ${name}`, "Je laatste nieuws, een tip en wat er binnenkort aankomt, in een paar korte stukjes.");
      if (next) add(`Op weg naar ${next.name}`, `${next.name} is op ${when(next.date)}. Vertel wat klanten dan van je kunnen verwachten.`);
      add(`${season}tips van ons team`, `Drie korte tips die passen bij de ${season.toLowerCase()}: ${seasonHint}.`);
      add("Een kijkje achter de schermen", "Laat zien wie er achter het bedrijf zitten en waar jullie trots op zijn.");
      if (product) add(`Uitgelicht: ${product}`, `Vertel het verhaal achter ${product}.`);
      break;
    case "product":
      products.slice(0, 2).forEach((p) => add(`Maak kennis met ${p}`, `Wat is ${p}, voor wie is het en waarom moet je het proberen?`));
      add(`Nieuw bij ${name}`, "Vertel wat er nieuw is, voor wie het is en hoe klanten het kunnen proberen.");
      add(`Nieuw voor de ${season.toLowerCase()}`, `Iets nieuws dat past bij de ${season.toLowerCase()}: ${seasonHint}.`);
      add("Het verhaal achter ons nieuwste product", "Hoe het idee ontstond en waarom je het bent gaan maken.");
      break;
    case "event":
      if (next) add(`Vier ${next.name} bij ${name}`, `${next.name} is op ${when(next.date)}. Organiseer je iets rond ${next.hint}? Vul datum, tijd en plaats zelf in.`);
      add("Uitnodiging voor een proeverij of workshop", "Nodig klanten uit om iets nieuws te proberen. Vergeet datum, tijd en plaats niet.");
      add("Open dag: kom een kijkje nemen", "Laat klanten zien hoe het er bij jou aan toegaat.");
      add(`${season}avond voor vaste klanten`, `Een gezellige avond in de ${season.toLowerCase()} als bedankje.`);
      break;
    case "winback":
      add("We missen je! Kom weer eens langs", "Een warm, persoonlijk bericht voor klanten die je een tijdje niet zag.");
      add("Dit is er nieuw sinds je laatste bezoek", product ? `Bijvoorbeeld ${product}. Laat zien wat ze gemist hebben.` : "Laat zien wat er veranderd of nieuw is.");
      add(`Even bijpraten deze ${season.toLowerCase()}`, `Een korte update die past bij de ${season.toLowerCase()}: ${seasonHint}.`);
      if (offers[0]) add(`Een reden om terug te komen: ${offers[0]}`, "Deze aanbieding staat in je Brand Hub.");
      break;
    case "thanks":
      occasions
        .filter((o) => GREETING[o.name] !== "")
        .slice(0, 2)
        .forEach((o) => add(`${GREETING[o.name] || "Fijne " + o.name} van ${name}`, `${o.name} is op ${when(o.date)}. Een warme groet zonder verkooppraatje.`));
      add("Bedankt dat je klant bij ons bent", "Laat weten hoe blij je bent met je klanten. Persoonlijk en kort.");
      if (now.getMonth() >= 10) add("Bedankt voor een mooi jaar", "Kijk kort terug op het jaar en bedank je klanten.");
      add(`Een ${season.toLowerCase()}groet van ons team`, `Een kort, persoonlijk bericht: ${seasonHint}.`);
      break;
  }
  const seen = new Set<string>();
  return ideas.filter((i) => (seen.has(i.title.toLowerCase()) ? false : (seen.add(i.title.toLowerCase()), true))).slice(0, 5);
}

// ------------------------------------------------------------------ details

/** Step 4 starts filled in from the Brand Hub; the owner only changes what is different. */
export function wizardDefaults(type: EmailTypeId, profile: ProfileLike & Partial<Pick<Profile, "website" | "media" | "strategy">>) {
  const t = emailTypeById(type)!;
  const offers = (profile.offers || "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  return {
    offer: type === "offer" ? offers[0] || "" : "",
    cta: profile.strategy?.ctas?.find((c) => c.trim())?.trim() || t.cta,
    ctaUrl: /^https?:\/\//i.test(profile.website || "") ? profile.website! : profile.website ? "https://" + profile.website.replace(/^\/+/, "") : "",
    hero: profile.media?.[0] || "",
    image: (profile.media?.[0] ? "brand" : "none") as EmailImageSource,
  };
}

export { productNames };

/** Up to three different subject lines, the chosen one first. */
export function subjectChoices(main: string, extra: string[] = []) {
  const seen = new Set<string>();
  return [main, ...extra]
    .map((s) => s.replace(/\s+/g, " ").trim().slice(0, 120))
    .filter((s) => s && !seen.has(s.toLowerCase()) && (seen.add(s.toLowerCase()), true))
    .slice(0, 3);
}

// --------------------------------------------------------------- send time

const DAY_NAMES = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];

/**
 * A proposed moment to send: the first Tuesday or Thursday at 10:00 that is
 * at least two hours away (time to check the e-mail), or the days and time
 * from the e-mail settings when "beste tijd" is switched off.
 */
export function suggestedSendTime(now: Date, settings?: Partial<Pick<EmailSettings, "days" | "time" | "bestTime">>) {
  const own = settings?.bestTime === false && settings.days?.length && /^\d{2}:\d{2}$/.test(settings.time || "");
  const days = own ? settings!.days! : [2, 4];
  const [h, m] = (own ? settings!.time! : "10:00").split(":").map(Number);
  const earliest = now.getTime() + 2 * 3600 * 1000;
  for (let i = 0; i < 15; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m, 0, 0);
    if (days.includes(d.getDay()) && d.getTime() >= earliest) {
      return {
        value: localDateTime(d),
        label: `${DAY_NAMES[d.getDay()]} ${d.toLocaleDateString("nl-NL", { day: "numeric", month: "long" })} om ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
        reason: own ? "Volgens je verzendinstellingen bij E-mail." : "Dinsdag- en donderdagochtend werken voor de meeste bedrijven goed: mensen lezen dan rustig hun mail.",
      };
    }
  }
  const d = new Date(earliest);
  return { value: localDateTime(d), label: d.toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" }), reason: "" };
}
