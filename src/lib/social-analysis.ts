// Social media insights: what worked, what did not, and what to make next.
// Only measured numbers from Meta go in (likes, comments, shares, and reach
// when Meta allows it); everything here is arithmetic on those numbers. The
// "why" is an observation ("opvallend"), never a claimed cause, and nothing
// is shown when there are too few posts to compare.

export type SocialPlatform = "instagram" | "facebook";
export type SocialFormat = "photo" | "carousel" | "video" | "reel" | "text";
export type SocialPost = {
  id: string;
  platform: SocialPlatform;
  /** ISO time of publishing. */
  at: string;
  format: SocialFormat;
  caption: string;
  permalink: string;
  thumb?: string;
  likes: number;
  comments: number;
  shares?: number;
  /** Only with Meta's statistics permission. */
  reach?: number;
};

/** One channel as the Social media page receives it from /api/social/insights. */
export type ChannelInsights = {
  state: "connected" | "not_connected" | "error";
  message?: string;
  account?: { name: string; followers: number | null; posts: number | null };
  posts: SocialPost[];
  /** Whether Meta's statistics permission (reach, views) is granted. */
  reachAvailable: boolean;
};
export type SocialInsights = { instagram: ChannelInsights; facebook: ChannelInsights; fetchedAt: string };

export const FORMAT_LABEL: Record<SocialFormat, string> = { photo: "foto", carousel: "carrousel", video: "video", reel: "reel", text: "tekstpost" };
const FORMAT_PLURAL: Record<SocialFormat, string> = { photo: "Foto's", carousel: "Carrousels", video: "Video's", reel: "Reels", text: "Tekstposts" };
const DAYS = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
/** Minimum posts before Mavix compares anything. */
export const MIN_POSTS = 3;
const DAY_MS = 86400000;

export const interactions = (p: SocialPost) => p.likes + p.comments + (p.shares || 0);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Wall-clock parts in Mavix time (Europe/Amsterdam). */
function local(at: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", weekday: "short", hour: "2-digit", hour12: false }).formatToParts(new Date(at));
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday")!.value);
  const hour = Number(parts.find((p) => p.type === "hour")!.value) % 24;
  return { day: wd, hour };
}
export type DayPart = "ochtend" | "middag" | "avond" | "nacht";
export const dayPart = (hour: number): DayPart => (hour >= 6 && hour < 12 ? "ochtend" : hour >= 12 && hour < 18 ? "middag" : hour >= 18 ? "avond" : "nacht");
const PART_HOUR: Record<DayPart, string> = { ochtend: "09:00", middag: "12:30", avond: "19:00", nacht: "21:30" };
export const momentLabel = (day: number, part: DayPart) => DAYS[day] + part;

/** Posts that had time to collect reactions (at least a day old), within the window. */
export function comparable(posts: SocialPost[], now = new Date(), days = 90) {
  const t = now.getTime();
  return posts.filter((p) => {
    const at = Date.parse(p.at);
    return Number.isFinite(at) && t - at >= DAY_MS && t - at <= days * DAY_MS;
  });
}

type Group = { key: string; label: string; n: number; avg: number };
function groups(posts: SocialPost[], keyOf: (p: SocialPost) => string, labelOf: (k: string) => string): Group[] {
  const m = new Map<string, number[]>();
  for (const p of posts) m.set(keyOf(p), [...(m.get(keyOf(p)) || []), interactions(p)]);
  return [...m.entries()].map(([key, xs]) => ({ key, label: labelOf(key), n: xs.length, avg: avg(xs) }));
}
/** The group clearly ahead (at least 2 posts, at least 25% above the overall average). */
function standout(gs: Group[], overall: number) {
  const best = gs.filter((g) => g.n >= 2).sort((a, b) => b.avg - a.avg)[0];
  return best && overall > 0 && best.avg >= overall * 1.25 ? best : null;
}
const pct = (a: number, b: number) => Math.round((a / b - 1) * 100);
const hasQuestion = (p: SocialPost) => p.caption.includes("?");

export type RankedPost = SocialPost & { score: number; vsTypical: number; reasons: string[] };

/** Best and worst posts with what stands out about them. Empty below MIN_POSTS. */
export function rankPosts(all: SocialPost[], now = new Date()): { best: RankedPost[]; worst: RankedPost[]; typical: number } {
  const posts = comparable(all, now);
  if (posts.length < MIN_POSTS) return { best: [], worst: [], typical: 0 };
  const typical = median(posts.map(interactions));
  const overall = avg(posts.map(interactions));
  const fmt = groups(posts, (p) => p.format, (k) => FORMAT_PLURAL[k as SocialFormat]);
  const fmtAvg = new Map(fmt.map((g) => [g.key, g]));
  const moments = groups(posts, (p) => { const l = local(p.at); return l.day + ":" + dayPart(l.hour); }, (k) => { const [d, part] = k.split(":"); return momentLabel(Number(d), part as DayPart); });
  const bestMoment = standout(moments, overall);
  const q = posts.filter(hasQuestion);
  const qAvg = avg(q.map(interactions));
  const noQAvg = avg(posts.filter((p) => !hasQuestion(p)).map(interactions));

  const why = (p: SocialPost, good: boolean): string[] => {
    const r: string[] = [];
    const g = fmtAvg.get(p.format)!;
    if (g.n >= 2 && good && g.avg >= overall * 1.25) r.push(`${FORMAT_PLURAL[p.format]} krijgen bij jou gemiddeld ${pct(g.avg, overall)}% meer interactie.`);
    if (g.n >= 2 && !good && g.avg <= overall * 0.8) r.push(`${FORMAT_PLURAL[p.format]} krijgen bij jou gemiddeld ${Math.round((1 - g.avg / overall) * 100)}% minder interactie.`);
    const l = local(p.at);
    const moment = momentLabel(l.day, dayPart(l.hour));
    if (good && bestMoment && bestMoment.label === moment) r.push(`Geplaatst op ${moment}, je sterkste moment.`);
    if (!good && bestMoment && bestMoment.label !== moment) r.push(`Geplaatst op ${moment}; ${bestMoment.label} werkt bij jou beter.`);
    if (q.length >= 2 && posts.length - q.length >= 2) {
      if (good && hasQuestion(p) && qAvg >= noQAvg * 1.25) r.push("Stelt een vraag aan je volgers; zulke posts krijgen bij jou meer reacties.");
      if (!good && !hasQuestion(p) && qAvg >= noQAvg * 1.25) r.push("Stelt geen vraag; posts met een vraag krijgen bij jou meer reacties.");
    }
    if (p.comments > 0 && p.comments >= p.likes * 0.2 && good) r.push("Veel reacties in verhouding tot likes: dit onderwerp zet mensen aan tot praten.");
    if (!r.length) r.push(good ? "Geen duidelijk patroon in vorm of moment; vooral het onderwerp sprak aan." : "Geen duidelijk patroon in vorm of moment; het onderwerp sprak minder aan.");
    return r.slice(0, 3);
  };
  const scored = posts.map((p) => ({ ...p, score: interactions(p), vsTypical: typical > 0 ? interactions(p) / typical : 0 }));
  const sorted = [...scored].sort((a, b) => b.score - a.score || Date.parse(b.at) - Date.parse(a.at));
  const n = Math.min(3, Math.floor(sorted.length / 2));
  const best = sorted.slice(0, n).map((p) => ({ ...p, reasons: why(p, true) }));
  const worst = sorted.slice(-n).reverse().map((p) => ({ ...p, reasons: why(p, false) }));
  return { best, worst, typical };
}

export type Week = { start: string; posts: number; interactions: number; avg: number };
/** Interactions per week (Monday start, Mavix time), oldest first. */
export function weekly(all: SocialPost[], now = new Date(), weeks = 8): Week[] {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const out: Week[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const s = new Date(monday);
    s.setDate(s.getDate() - i * 7);
    const e = new Date(s);
    e.setDate(e.getDate() + 7);
    const ps = all.filter((p) => { const t = Date.parse(p.at); return t >= s.getTime() && t < e.getTime(); });
    const total = ps.reduce((a, p) => a + interactions(p), 0);
    out.push({ start: s.toISOString().slice(0, 10), posts: ps.length, interactions: total, avg: ps.length ? total / ps.length : 0 });
  }
  return out;
}

/** Last 30 days against the 30 days before. null = nothing to compare. */
export function trend(all: SocialPost[], now = new Date()) {
  const t = now.getTime();
  const span = (from: number, to: number) => all.filter((p) => { const a = t - Date.parse(p.at); return a >= from * DAY_MS && a < to * DAY_MS; });
  const cur = span(0, 30);
  const prev = span(30, 60);
  if (!cur.length && !prev.length) return null;
  const ca = avg(cur.map(interactions));
  const pa = avg(prev.map(interactions));
  return { posts: cur.length, previousPosts: prev.length, avg: ca, previousAvg: pa, change: prev.length && pa > 0 && cur.length ? pct(ca, pa) : null };
}

export type Opportunity = { id: string; title: string; detail: string; cta: string; href: string };
function nextDate(day: number, now: Date) {
  const d = new Date(now);
  d.setDate(d.getDate() + (((day - d.getDay() + 7) % 7) || 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const make = (q: Record<string, string>) => "/studio/maken?" + new URLSearchParams(q);
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** What to make next, each backed by the numbers above and with a button to Content Studio. */
export function opportunities(all: SocialPost[], platform: SocialPlatform, now = new Date()): Opportunity[] {
  const posts = comparable(all, now);
  if (posts.length < MIN_POSTS) return [];
  const overall = avg(posts.map(interactions));
  const out: Opportunity[] = [];
  const fb: Record<string, string> = platform === "facebook" ? { platform: "facebook" } : {};
  const fmt = standout(groups(posts, (p) => p.format, (k) => k), overall);
  if (fmt) {
    const f = fmt.key as SocialFormat;
    const video = f === "video" || f === "reel";
    out.push({
      id: "format",
      title: `${FORMAT_PLURAL[f]} werken bij jou het best`,
      detail: `Gemiddeld ${pct(fmt.avg, overall)}% meer interactie dan je andere posts (${fmt.n} posts).`,
      cta: video ? "Maak een video in Video Studio" : "Maak dit in Content Studio",
      href: video ? "/media" : make({ type: f === "carousel" ? "Carousel" : "Post", ...fb }),
    });
  }
  const moment = standout(groups(posts, (p) => { const l = local(p.at); return l.day + ":" + dayPart(l.hour); }, (k) => k), overall);
  if (moment) {
    const [d, part] = moment.key.split(":");
    out.push({
      id: "moment",
      title: `Plaats op ${momentLabel(Number(d), part as DayPart)}`,
      detail: `Posts op dat moment krijgen gemiddeld ${pct(moment.avg, overall)}% meer interactie.`,
      cta: "Maak dit in Content Studio",
      href: make({ type: "Post", date: nextDate(Number(d), now), time: PART_HOUR[part as DayPart], ...fb }),
    });
  }
  const best = [...posts].sort((a, b) => interactions(b) - interactions(a))[0];
  if (best && interactions(best) >= overall * 1.5 && best.caption.trim()) {
    out.push({
      id: "follow-up",
      title: "Maak een vervolg op je beste post",
      detail: `"${clip(best.caption.replace(/\s+/g, " ").trim(), 90)}" kreeg ${interactions(best)} interacties.`,
      cta: "Maak dit in Content Studio",
      href: make({ type: "Post", brief: "Een vervolg op deze post die goed liep: " + clip(best.caption.replace(/\s+/g, " ").trim(), 400), start: "ai", ...fb }),
    });
  }
  const q = posts.filter(hasQuestion);
  const noQ = posts.filter((p) => !hasQuestion(p));
  if (q.length >= 2 && noQ.length >= 2 && avg(q.map((p) => p.comments)) >= avg(noQ.map((p) => p.comments)) * 1.25) {
    out.push({
      id: "question",
      title: "Stel je volgers een vraag",
      detail: `Posts met een vraag krijgen bij jou gemiddeld ${pct(avg(q.map((p) => p.comments)), Math.max(avg(noQ.map((p) => p.comments)), 0.01))}% meer reacties.`,
      cta: "Maak dit in Content Studio",
      href: make({ type: "Post", brief: "Een post die eindigt met een vraag aan onze volgers.", start: "ai", ...fb }),
    });
  }
  const t = trend(all, now);
  if (t && t.previousPosts >= 2 && t.posts < t.previousPosts) {
    out.push({
      id: "frequency",
      title: "Je plaatste minder dan de maand ervoor",
      detail: `${t.posts} ${t.posts === 1 ? "post" : "posts"} in de laatste 30 dagen, tegen ${t.previousPosts} in de 30 dagen daarvoor.`,
      cta: "Maak alles in één keer",
      href: "/studio?tab=in-een",
    });
  }
  return out.slice(0, 4);
}
