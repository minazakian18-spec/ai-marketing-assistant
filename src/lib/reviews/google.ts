// Google Business Profile reviews: frontend-safe shapes and pure helpers.
// No server imports here, so the browser and tests can use these types.

export type GoogleReview = {
  id: string;
  provider: "google";
  location: string;
  reviewer: { name: string; photoUrl: string | null; anonymous: boolean };
  rating: 1 | 2 | 3 | 4 | 5 | null;
  comment: string;
  createTime: string;
  updateTime: string;
  reply: { comment: string; updateTime: string } | null;
  /** A reply Mavix prepared and that waits for the owner's approval (cached reviews only). */
  draft?: { comment: string; createdAt: string } | null;
};

export type ReviewsPage = {
  reviews: GoogleReview[];
  nextPageToken: string | null;
  /** Straight from Google (whole location), only on the first page. */
  averageRating: number | null;
  totalReviewCount: number | null;
};

export type BusinessLocation = {
  account: string; // accounts/{id}
  location: string; // locations/{id}
  title: string;
  address: string;
  closed: boolean;
  verified: boolean | null;
};

const STARS: Record<string, 1 | 2 | 3 | 4 | 5> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
export const REVIEW_ID = /^[\w-]{1,300}$/;
export const ACCOUNT_ID = /^accounts\/\d{1,30}$/;
export const LOCATION_ID = /^locations\/\d{1,30}$/;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const iso = (v: unknown) => (typeof v === "string" && !isNaN(Date.parse(v)) ? new Date(v).toISOString() : "");

// Profile photos are only accepted from Google's own image host.
function safePhoto(v: unknown) {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.startsWith("//") ? "https:" + v : v);
    return u.protocol === "https:" && /(^|\.)googleusercontent\.com$/.test(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Normalizes one v4 Review resource; returns null for unusable data. */
export function normalizeReview(raw: Record<string, unknown>, location: string): GoogleReview | null {
  const name = str(raw.name, 1000);
  const id = str(raw.reviewId, 300) || name.split("/").pop() || "";
  if (!REVIEW_ID.test(id)) return null;
  const reviewer = (raw.reviewer || {}) as Record<string, unknown>;
  const reply = (raw.reviewReply || null) as Record<string, unknown> | null;
  const anonymous = reviewer.isAnonymous === true;
  return {
    id,
    provider: "google",
    location,
    reviewer: {
      name: anonymous ? "Anonieme Google-gebruiker" : str(reviewer.displayName, 200) || "Google-gebruiker",
      photoUrl: anonymous ? null : safePhoto(reviewer.profilePhotoUrl),
      anonymous,
    },
    rating: STARS[str(raw.starRating, 20)] ?? null,
    comment: str(raw.comment, 10000).trim(),
    createTime: iso(raw.createTime),
    updateTime: iso(raw.updateTime) || iso(raw.createTime),
    reply: reply && typeof reply.comment === "string" ? { comment: reply.comment.slice(0, 4096), updateTime: iso(reply.updateTime) } : null,
  };
}

export function normalizeReviewsPage(raw: Record<string, unknown>, location: string, first: boolean): ReviewsPage {
  const list = Array.isArray(raw.reviews) ? (raw.reviews as Record<string, unknown>[]) : [];
  const avg = Number(raw.averageRating);
  const total = Number(raw.totalReviewCount);
  return {
    reviews: list.map((r) => normalizeReview(r, location)).filter((r): r is GoogleReview => r !== null),
    nextPageToken: typeof raw.nextPageToken === "string" && raw.nextPageToken ? raw.nextPageToken : null,
    averageRating: first && Number.isFinite(avg) && avg > 0 ? Math.round(avg * 10) / 10 : null,
    totalReviewCount: first && Number.isInteger(total) && total >= 0 ? total : null,
  };
}

/** Normalizes a Business Information Location (readMask name,title,storefrontAddress,openInfo,metadata). */
export function normalizeLocation(raw: Record<string, unknown>, account: string): BusinessLocation | null {
  const location = str(raw.name, 100);
  if (!LOCATION_ID.test(location) || !ACCOUNT_ID.test(account)) return null;
  const addr = (raw.storefrontAddress || {}) as Record<string, unknown>;
  const lines = Array.isArray(addr.addressLines) ? (addr.addressLines as unknown[]).filter((l): l is string => typeof l === "string") : [];
  const address = [lines.join(", "), [str(addr.postalCode, 20), str(addr.locality, 100)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const metadata = (raw.metadata || {}) as Record<string, unknown>;
  const openInfo = (raw.openInfo || {}) as Record<string, unknown>;
  return {
    account,
    location,
    title: str(raw.title, 200) || "Naamloze locatie",
    address: address.slice(0, 300),
    closed: openInfo.status === "CLOSED_PERMANENTLY",
    verified: typeof metadata.hasVoiceOfMerchant === "boolean" ? metadata.hasVoiceOfMerchant : null,
  };
}

export type ReviewFilter = "all" | "unanswered" | "answered" | "low" | "mid" | "high";
export const REVIEW_FILTERS: [ReviewFilter, string][] = [
  ["all", "Alles"],
  ["unanswered", "Onbeantwoord"],
  ["answered", "Beantwoord"],
  ["low", "1–2 sterren"],
  ["mid", "3 sterren"],
  ["high", "4–5 sterren"],
];
export function matchesFilter(r: GoogleReview, f: ReviewFilter) {
  if (f === "unanswered") return !r.reply;
  if (f === "answered") return !!r.reply;
  if (f === "low") return r.rating !== null && r.rating <= 2;
  if (f === "mid") return r.rating === 3;
  if (f === "high") return r.rating !== null && r.rating >= 4;
  return true;
}

/**
 * Plain average of the loaded reviews (one decimal). Shown as the score once
 * every review is loaded: Google's own "averageRating" in the reviews API can
 * differ from the figure on Google Maps, and the owner knows the Maps figure.
 */
export function meanRating(reviews: { rating: number | null }[]): number | null {
  const rated = reviews.filter((r) => r.rating !== null);
  if (!rated.length) return null;
  return Math.round((rated.reduce((s, r) => s + (r.rating as number), 0) / rated.length) * 10) / 10;
}

/** Unanswered 1–2 star reviews: these need the owner first. */
export const isUrgent = (r: GoogleReview) => !r.reply && r.rating !== null && r.rating <= 2;

/** Metrics derived only from the reviews that were actually loaded. */
export function loadedStats(reviews: GoogleReview[], now = Date.now()) {
  const month = now - 30 * 86400000;
  return {
    loaded: reviews.length,
    unanswered: reviews.filter((r) => !r.reply).length,
    urgent: reviews.filter(isUrgent).length,
    lastThirtyDays: reviews.filter((r) => Date.parse(r.createTime) >= month).length,
  };
}

/** Waiting reviews, most important first: negative, then neutral, then newest. */
export function replyQueue(reviews: GoogleReview[]) {
  const weight = (r: GoogleReview) => (r.rating === null ? 3 : r.rating <= 2 ? 0 : r.rating === 3 ? 1 : 2);
  return reviews.filter((r) => !r.reply).sort((a, b) => weight(a) - weight(b) || b.createTime.localeCompare(a.createTime));
}

/**
 * Count and average rating per calendar month for the last `months` months,
 * from the loaded reviews only (Google returns newest first). Months older
 * than the oldest loaded review are left out rather than shown as zero.
 */
export function monthlyTrend(reviews: GoogleReview[], months = 6, now = new Date()) {
  const dated = reviews.filter((r) => r.createTime);
  if (!dated.length) return [];
  const oldest = dated.reduce((m, r) => (r.createTime < m ? r.createTime : m), dated[0].createTime).slice(0, 7);
  const out: { month: string; count: number; average: number | null }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    if (key < oldest) continue;
    const inMonth = dated.filter((r) => r.createTime.slice(0, 7) === key);
    const rated = inMonth.filter((r) => r.rating !== null);
    out.push({ month: key, count: inMonth.length, average: rated.length ? Math.round((rated.reduce((s, r) => s + (r.rating || 0), 0) / rated.length) * 10) / 10 : null });
  }
  return out;
}

// ---------------------------------------------------------------- Combined filters

export type ReviewQuery = {
  reply: "all" | "answered" | "unanswered";
  text: "all" | "with" | "without";
  stars: "all" | 1 | 2 | 3 | 4 | 5;
  period: "all" | "7" | "30" | "90" | "custom";
  from?: string; // YYYY-MM-DD (custom)
  to?: string;
  sort: "newest" | "oldest" | "highest" | "lowest";
  search: string;
};
export const DEFAULT_QUERY: ReviewQuery = { reply: "all", text: "all", stars: "all", period: "all", sort: "newest", search: "" };
export const isDefaultQuery = (q: ReviewQuery) => JSON.stringify({ ...q, from: undefined, to: undefined }) === JSON.stringify({ ...DEFAULT_QUERY, from: undefined, to: undefined });

/** All filters combined, over the whole loaded dataset. */
export function filterReviews(reviews: GoogleReview[], q: ReviewQuery, now = Date.now()): GoogleReview[] {
  const needle = q.search.trim().toLowerCase();
  let from = -Infinity;
  let to = Infinity;
  if (q.period === "custom") {
    if (q.from) from = Date.parse(q.from + "T00:00:00");
    if (q.to) to = Date.parse(q.to + "T23:59:59");
  } else if (q.period !== "all") from = now - Number(q.period) * 86400000;
  const out = reviews.filter((r) => {
    if (q.reply === "answered" && !r.reply) return false;
    if (q.reply === "unanswered" && r.reply) return false;
    const hasText = !!r.comment.trim();
    if (q.text === "with" && !hasText) return false;
    if (q.text === "without" && hasText) return false;
    if (q.stars !== "all" && r.rating !== q.stars) return false;
    const t = Date.parse(r.createTime);
    if ((from !== -Infinity || to !== Infinity) && (!Number.isFinite(t) || t < from || t > to)) return false;
    if (needle && !(r.comment + " " + (r.reviewer.anonymous ? "" : r.reviewer.name)).toLowerCase().includes(needle)) return false;
    return true;
  });
  const rating = (r: GoogleReview) => r.rating ?? 0;
  return out.sort((a, b) =>
    q.sort === "oldest" ? a.createTime.localeCompare(b.createTime) : q.sort === "highest" ? rating(b) - rating(a) || b.createTime.localeCompare(a.createTime) : q.sort === "lowest" ? rating(a) - rating(b) || b.createTime.localeCompare(a.createTime) : b.createTime.localeCompare(a.createTime),
  );
}

/** Reviews that bulk answering never handles by itself (legal threats, health, serious allegations, personal data). */
const SENSITIVE_REVIEW = /(advocaat|jurist|rechter|rechtszaak|aangifte|politie|claim|schadevergoeding|aansprakelijk|vergiftig|voedselvergiftiging|ziek geworden|allergi|letsel|gewond|ziekenhuis|discrimin|racis|seksu|intimidatie|diefstal|gestolen|oplichting|fraude|inspectie|nvwa|ggd|ongedierte|kakkerla|muizen|ratten|\b06[\s-]?\d{8}\b|@[\w-]+\.\w+)/i;
export const isSensitiveReview = (r: Pick<GoogleReview, "comment">) => SENSITIVE_REVIEW.test(r.comment);

/** Facts for the Overzicht tab, from the loaded reviews only. */
export function reviewStats(reviews: GoogleReview[], now = Date.now()) {
  const answered = reviews.filter((r) => r.reply);
  const delays = answered.map((r) => Date.parse(r.reply!.updateTime) - Date.parse(r.createTime)).filter((d) => Number.isFinite(d) && d >= 0);
  // Reply time is measured to the latest edit of the reply (Google keeps no first-reply time).
  const sortedDelays = [...delays].sort((a, b) => a - b);
  const median = sortedDelays.length ? sortedDelays[Math.floor(sortedDelays.length / 2)] : null;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ stars: n, count: reviews.filter((r) => r.rating === n).length }));
  const period = (days: number, offset = 0) => reviews.filter((r) => { const t = Date.parse(r.createTime); return t >= now - (days + offset) * 86400000 && t < now - offset * 86400000; });
  const last90 = period(90);
  const prev90 = period(90, 90);
  return {
    total: reviews.length,
    mean: meanRating(reviews),
    newThirty: period(30).length,
    unanswered: reviews.length - answered.length,
    unansweredWithText: reviews.filter((r) => !r.reply && r.comment.trim()).length,
    replyRate: reviews.length ? Math.round((answered.length / reviews.length) * 100) : null,
    medianReplyHours: median === null ? null : Math.round(median / 3600000),
    distribution: dist,
    last90: { count: last90.length, mean: meanRating(last90) },
    prev90: { count: prev90.length, mean: meanRating(prev90) },
  };
}
