import type { Post } from "./types";

// Content Studio: ideas board, notes, the moments Mavix suggests ideas for
// (season and Dutch holidays) and the filters of "Alle content". Pure
// helpers; records live in the workspace document (workspace.ideas,
// workspace.notes) and are saved through the WorkspaceProvider.

// ---------------------------------------------------------------- types

/** What an idea can become in one click (same ids as CREATE_OPTIONS in studio.ts). */
export type IdeaChannel = "instagram" | "story" | "facebook" | "email" | "copy";
export const IDEA_CHANNELS: IdeaChannel[] = ["instagram", "story", "facebook", "email", "copy"];

export type Idea = {
  id: string;
  title: string;
  note?: string;
  /** "own": written by the customer; "mavix": suggested by Mavix (AI or, in test mode, rules). */
  source: "own" | "mavix";
  /** The moment it was suggested for, e.g. "Koningsdag" or "Herfst". */
  occasion?: string;
  channel?: IdeaChannel;
  /** Set when content or a campaign was made from the idea. */
  usedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type Note = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export const IDEA_LIMIT = 300;
export const NOTE_LIMIT = 500;

const str = (v: unknown, max: number, min = 0) => typeof v === "string" && v.length >= min && v.length <= max;

export function ideaValid(i: unknown): i is Idea {
  const v = i as Idea;
  return (
    !!v &&
    str(v.id, 80, 1) &&
    str(v.title, 160, 1) &&
    (v.note === undefined || str(v.note, 1000)) &&
    (v.source === "own" || v.source === "mavix") &&
    (v.occasion === undefined || str(v.occasion, 60)) &&
    (v.channel === undefined || IDEA_CHANNELS.includes(v.channel)) &&
    (v.usedAt === undefined || str(v.usedAt, 40)) &&
    str(v.createdAt, 40) &&
    str(v.updatedAt, 40)
  );
}

export function noteValid(n: unknown): n is Note {
  const v = n as Note;
  return !!v && str(v.id, 80, 1) && str(v.title, 160) && str(v.body, 10000) && typeof v.pinned === "boolean" && str(v.createdAt, 40) && str(v.updatedAt, 40);
}

export const ideasValid = (v: unknown) => v === undefined || (Array.isArray(v) && v.length <= IDEA_LIMIT && v.every(ideaValid));
export const notesValid = (v: unknown) => v === undefined || (Array.isArray(v) && v.length <= NOTE_LIMIT && v.every(noteValid));

// ---------------------------------------------------------------- notes

/** Pinned first, then most recently changed; optional case-insensitive search in title and text. */
export function sortNotes(notes: Note[], query = "") {
  const q = query.trim().toLowerCase();
  return notes
    .filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
    .sort((a, b) => (a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

// ---------------------------------------------------------------- moments

export type Occasion = { name: string; date: string; hint: string };

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Easter Sunday (Gregorian, anonymous algorithm). */
export function easter(year: number) {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    month = Math.floor((h + l - 7 * m + 114) / 31),
    day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}
const plus = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
/** The n-th given weekday (0 = Sunday) of a month. */
const nth = (year: number, month: number, weekday: number, n: number) => {
  const first = new Date(year, month, 1);
  return new Date(year, month, 1 + ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7);
};

/** Dutch holidays and commercial moments of one year. */
export function occasionsOf(year: number): Occasion[] {
  const e = easter(year);
  const kingsDay = new Date(year, 3, 27);
  if (kingsDay.getDay() === 0) kingsDay.setDate(26);
  const list: [string, Date, string][] = [
    ["Nieuwjaar", new Date(year, 0, 1), "goede voornemens, terugblik en vooruitblik"],
    ["Valentijnsdag", new Date(year, 1, 14), "iets voor stelletjes of om iemand te verrassen"],
    ["Carnaval", plus(e, -49), "feestelijke sfeer, vooral in het zuiden"],
    ["Pasen", e, "brunch, familie en lente"],
    ["Koningsdag", kingsDay, "oranje, buiten en samen"],
    ["Bevrijdingsdag", new Date(year, 4, 5), "vrijheid en samen vieren"],
    ["Moederdag", nth(year, 4, 0, 2), "een cadeau of moment voor moeder"],
    ["Hemelvaart", plus(e, 39), "lang weekend, dagje uit"],
    ["Pinksteren", plus(e, 49), "lang weekend"],
    ["Vaderdag", nth(year, 5, 0, 3), "een cadeau of moment voor vader"],
    ["Dierendag", new Date(year, 9, 4), "huisdieren en dierenliefde"],
    ["Halloween", new Date(year, 9, 31), "griezelen, verkleden en thema"],
    ["Sint-Maarten", new Date(year, 10, 11), "lampionnen en kinderen"],
    ["Black Friday", plus(nth(year, 10, 4, 4), 1), "aanbiedingen; noem alleen een korting als je die echt geeft"],
    ["Sinterklaas", new Date(year, 11, 5), "cadeaus, surprises en gezelligheid"],
    ["Kerst", new Date(year, 11, 25), "samen, eten en cadeaus"],
    ["Oudejaarsavond", new Date(year, 11, 31), "terugblik en bedanken"],
  ];
  return list.map(([name, d, hint]) => ({ name, date: ymd(d), hint }));
}

/** Holidays from `from` (inclusive) up to `days` ahead, in date order. */
export function upcomingOccasions(from: Date, days = 60): Occasion[] {
  const start = ymd(from);
  const end = ymd(plus(from, days));
  return [...occasionsOf(from.getFullYear()), ...occasionsOf(from.getFullYear() + 1)].filter((o) => o.date >= start && o.date <= end).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export type Season = "Winter" | "Lente" | "Zomer" | "Herfst";
export function seasonOf(d: Date): Season {
  const m = d.getMonth();
  return m < 2 || m === 11 ? "Winter" : m < 5 ? "Lente" : m < 8 ? "Zomer" : "Herfst";
}
const SEASON_HINT: Record<Season, string> = {
  Winter: "warmte, binnen gezellig, de feestdagen en het nieuwe jaar",
  Lente: "nieuw begin, buiten en frisse producten",
  Zomer: "buiten, vakantie, terras en lange avonden",
  Herfst: "terug naar de routine, knus binnen en seizoensproducten",
};

/** What Mavix bases ideas on, shown to the customer so the suggestions are explainable. */
export function ideaMoments(now: Date) {
  const season = seasonOf(now);
  return { season, seasonHint: SEASON_HINT[season], occasions: upcomingOccasions(now, 60).slice(0, 6) };
}

type ProfileLike = { name?: string; description?: string; productList?: { name?: string }[]; products?: string };

/**
 * Test-mode ideas (no AI): one per upcoming holiday plus one for the season,
 * built from the moment and, when known, a product from the Brand Hub.
 * Clearly generic; Mavix never invents offers, prices or events.
 */
export function ruleIdeas(profile: ProfileLike, now: Date, existing: Pick<Idea, "title">[] = []): Omit<Idea, "id" | "createdAt" | "updatedAt">[] {
  const { season, seasonHint, occasions } = ideaMoments(now);
  const product = profile.productList?.find((p) => p.name?.trim())?.name?.trim() || "";
  const what = product ? `je ${product}` : "wat je aanbiedt";
  const taken = new Set(existing.map((e) => e.title.toLowerCase()));
  const channels: IdeaChannel[] = ["instagram", "email", "story", "facebook"];
  type Draft = Omit<Idea, "id" | "createdAt" | "updatedAt">;
  const out: Draft[] = occasions.slice(0, 4).map((o, n) => ({
    title: `${o.name}: laat zien hoe ${what} erbij past`,
    note: `${o.name} valt op ${new Date(o.date + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" })}. Denk aan ${o.hint}.`,
    occasion: o.name,
    channel: channels[n % channels.length],
    source: "mavix",
  }));
  out.push({ title: `${season}: een kijkje achter de schermen`, note: `Laat zien hoe het er bij jou aan toegaat in de ${season.toLowerCase()}: ${seasonHint}.`, occasion: season, channel: "story", source: "mavix" });
  out.push({ title: "Stel je team of jezelf voor", note: "Mensen kopen bij mensen. Vertel kort wie er achter het bedrijf zit en waarom je doet wat je doet.", channel: "instagram", source: "mavix" });
  return out.filter((i) => !taken.has(i.title.toLowerCase()));
}

// ---------------------------------------------------------------- all content

export type ContentKind = "instagram" | "story" | "facebook" | "email" | "copy";
export const CONTENT_KINDS: { id: ContentKind; label: string }[] = [
  { id: "instagram", label: "Instagram" },
  { id: "story", label: "Story" },
  { id: "facebook", label: "Facebook" },
  { id: "email", label: "E-mail" },
  { id: "copy", label: "Extra teksten" },
];

/** Instagram post, story or Facebook post: from the post's own fields. */
export function postKind(p: Pick<Post, "contentType" | "platforms">): ContentKind {
  if (p.contentType === "Story") return "story";
  if (p.platforms?.length && !p.platforms.includes("instagram")) return "facebook";
  return "instagram";
}

/**
 * Content status as the customer sees it. "review" (wacht op goedkeuring):
 * a draft Mavix prepared (autopilot or Mavix Agent) that the owner has not
 * approved yet; "draft" (concept): the owner's own unfinished work.
 */
export type ContentStatus = "draft" | "review" | "approved" | "scheduled" | "published" | "failed" | "other";
export const CONTENT_STATUSES: { id: ContentStatus; label: string }[] = [
  { id: "draft", label: "Concept" },
  { id: "review", label: "Wacht op goedkeuring" },
  { id: "approved", label: "Goedgekeurd" },
  { id: "scheduled", label: "Ingepland" },
  { id: "published", label: "Gepubliceerd" },
  { id: "failed", label: "Mislukt of geblokkeerd" },
];

export function awaitingApproval(r: { status: string; source?: string }, fromAgent = false) {
  return r.status === "draft" && (r.source === "autopilot" || fromAgent);
}

export type DateRange = "all" | "7d" | "30d" | "month" | "upcoming";
export const DATE_RANGES: { id: DateRange; label: string }[] = [
  { id: "all", label: "Alle datums" },
  { id: "7d", label: "Afgelopen 7 dagen" },
  { id: "30d", label: "Afgelopen 30 dagen" },
  { id: "month", label: "Deze maand" },
  { id: "upcoming", label: "Gepland vanaf vandaag" },
];

/**
 * Date filter. "upcoming" looks at the planned or proposed date; the other
 * ranges at the moment the item was last worked on (or planned, if later).
 */
export function inRange(item: { date: string; updatedAt: string }, range: DateRange, now = new Date()) {
  if (range === "all") return true;
  if (range === "upcoming") return !!item.date && new Date(item.date).getTime() >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = new Date(item.updatedAt || item.date).getTime();
  if (!Number.isFinite(t)) return false;
  if (range === "month") {
    const d = new Date(t);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }
  const days = range === "7d" ? 7 : 30;
  return t >= now.getTime() - days * 86_400_000;
}
