// Mafix memory: what works for this business, learned from its own measured
// social results (content_performance), and the goal it optimises for. The
// summary goes with every AI generation as guidance; "Resultaat met Mafix"
// compares posts Mafix placed with the other posts. Only arithmetic on
// measured numbers; below the minimums nothing is claimed.
import { MIN_POSTS, interactions, opportunities, rankPosts, type SocialPlatform, type SocialPost } from "./social-analysis.ts";

export const CONTENT_GOALS = [
  { id: "growth", label: "Meer weergaven en volgers", ai: "more views and followers (reach new people: strong hook, shareable, clear reason to follow)" },
  { id: "engagement", label: "Meer interactie", ai: "more engagement (likes, comments, shares: invite a reaction, ask a question)" },
] as const;
export type ContentGoal = (typeof CONTENT_GOALS)[number]["id"];
export const DEFAULT_GOAL: ContentGoal = "growth";
export const isGoal = (v: unknown): v is ContentGoal => CONTENT_GOALS.some((g) => g.id === v);
export const goalOf = (id: unknown) => CONTENT_GOALS.find((g) => g.id === id) || CONTENT_GOALS[0];

/** Key under which storedProfile attaches the Memory (never serialised). */
export const MEMORY = Symbol.for("mavix.memory");
export const memoryOf = (profile: Record<string, unknown> | null | undefined) => (profile ? ((profile as Record<symbol, unknown>)[MEMORY] as Memory | undefined) : undefined);

export type PerformancePost = SocialPost & { mavix: boolean };
export type FollowerMemory = Partial<Record<SocialPlatform, { first: number; firstAt: string; latest: number; latestAt: string }>>;
export type Memory = { goal: ContentGoal; summary: string[] };

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

/** At most 6 short Dutch lines on what works, per channel. Empty when there is too little data. */
export function summarize(posts: SocialPost[], now = new Date()): string[] {
  const out: string[] = [];
  for (const platform of ["instagram", "facebook"] as const) {
    const own = posts.filter((p) => p.platform === platform);
    const name = platform === "instagram" ? "Instagram" : "Facebook";
    for (const o of opportunities(own, platform, now)) {
      if (o.id === "format" || o.id === "moment" || o.id === "question") out.push(`${name}: ${o.title}. ${o.detail}`);
    }
    const { best, worst } = rankPosts(own, now);
    const top = best.filter((p) => p.caption.trim()).slice(0, 2);
    if (top.length) out.push(`${name}: onderwerpen die goed liepen: ${top.map((p) => `"${clip(p.caption, 70)}"`).join(", ")}.`);
    const low = worst.find((p) => p.caption.trim());
    if (low) out.push(`${name}: liep minder: "${clip(low.caption, 70)}".`);
  }
  return out.slice(0, 6);
}

export type MavixResult = {
  mavix: { posts: number; avg: number };
  other: { posts: number; avg: number };
  /** % difference in interaction per post, only when both sides have MIN_POSTS. */
  difference: number | null;
  reach: { mavix: number | null; other: number | null };
  followers: { platform: SocialPlatform; first: number; firstAt: string; latest: number; change: number }[];
};

export type MemoryView = { available: boolean; goal: ContentGoal; summary: string[]; summarizedAt: string | null; result: MavixResult | null };

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const avgReach = (ps: SocialPost[]) => {
  const r = ps.map((p) => p.reach).filter((v): v is number => typeof v === "number");
  return r.length ? Math.round(avg(r)) : null;
};

/** Posts placed with Mafix against the rest (last 90 days, at least a day old), plus follower change since the first measurement. */
export function mavixResult(posts: PerformancePost[], followers: FollowerMemory, now = new Date()): MavixResult {
  const t = now.getTime();
  const recent = posts.filter((p) => {
    const age = t - Date.parse(p.at);
    return age >= 86400000 && age <= 90 * 86400000;
  });
  const m = recent.filter((p) => p.mavix);
  const o = recent.filter((p) => !p.mavix);
  const ma = avg(m.map(interactions));
  const oa = avg(o.map(interactions));
  return {
    mavix: { posts: m.length, avg: Math.round(ma) },
    other: { posts: o.length, avg: Math.round(oa) },
    difference: m.length >= MIN_POSTS && o.length >= MIN_POSTS && oa > 0 ? Math.round((ma / oa - 1) * 100) : null,
    reach: { mavix: avgReach(m), other: avgReach(o) },
    followers: (["instagram", "facebook"] as const).flatMap((platform) => {
      const f = followers[platform];
      if (!f || t - Date.parse(f.firstAt) < 86400000) return [];
      return [{ platform, first: f.first, firstAt: f.firstAt, latest: f.latest, change: f.latest - f.first }];
    }),
  };
}

/** Keep the first follower count per channel; update the latest. */
export function nextFollowers(prev: FollowerMemory, current: Partial<Record<SocialPlatform, number | null>>, now = new Date()): FollowerMemory {
  const out: FollowerMemory = { ...prev };
  for (const platform of ["instagram", "facebook"] as const) {
    const n = current[platform];
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0) continue;
    const at = now.toISOString();
    const p = prev[platform];
    out[platform] = p ? { ...p, latest: n, latestAt: at } : { first: n, firstAt: at, latest: n, latestAt: at };
  }
  return out;
}
