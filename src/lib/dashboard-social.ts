import { inPrevious, inRange, type Range } from "./dashboard-metrics.ts";
import { interactions, type ChannelInsights, type SocialInsights } from "./social-analysis.ts";

// Social media numbers over a chosen period. Meta gives the last 50 posts per
// channel and reach for the newest 20 on Instagram. When the period asks for
// more than that, the number says what it does cover; nothing is estimated.

/** So many posts per channel are read (server/social-insights.ts). */
export const POST_LIMIT = 50;

export type SocialTotals = {
  channels: { name: string; interactions: number }[];
  /** Followers now; Meta does not say how many there were before. */
  followers: number | null;
  posts: number;
  previousPosts: number | null;
  interactions: number;
  previousInteractions: number | null;
  /** Set when the period has posts that Meta did not send. */
  note?: string;
  reach: number | null;
  previousReach: number | null;
  reachNote?: string;
  /** False: Meta's statistics permission is missing. */
  reachAllowed: boolean;
};

const at = (p: { at: string }) => Date.parse(p.at);
/** Did Meta send every post of this channel since this moment? */
const completeSince = (c: ChannelInsights, since: number) => c.posts.length < POST_LIMIT || Math.min(...c.posts.map(at)) <= since;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

/** Null when no channel is connected. */
export function socialTotals(data: SocialInsights, range: Range): SocialTotals | null {
  const channels = ([["Instagram", data.instagram], ["Facebook", data.facebook]] as const).filter(([, c]) => c.state === "connected");
  if (!channels.length) return null;
  const all = channels.map(([, c]) => c);
  const now = (c: ChannelInsights) => c.posts.filter((p) => inRange(at(p), range));
  const before = (c: ChannelInsights) => c.posts.filter((p) => inPrevious(at(p), range));
  const complete = all.every((c) => completeSince(c, range.start));
  const comparable = range.previousStart !== null && all.every((c) => completeSince(c, range.previousStart!));

  // Reach: only posts Meta measured count, and only channels that allow it.
  const measuring = all.filter((c) => c.reachAvailable);
  const posts = measuring.flatMap(now), measured = posts.filter((p) => p.reach !== undefined);
  const earlier = measuring.flatMap(before);
  const reachComplete = measured.length === posts.length && measuring.every((c) => completeSince(c, range.start));
  const reach = !measuring.length || (posts.length > 0 && !measured.length) ? null : sum(measured.map((p) => p.reach!));
  return {
    channels: channels.map(([name, c]) => ({ name, interactions: sum(now(c).map(interactions)) })),
    followers: all.some((c) => c.account?.followers != null) ? sum(all.map((c) => c.account?.followers || 0)) : null,
    posts: sum(all.map((c) => now(c).length)),
    previousPosts: comparable ? sum(all.map((c) => before(c).length)) : null,
    interactions: sum(all.flatMap(now).map(interactions)),
    previousInteractions: comparable ? sum(all.flatMap(before).map(interactions)) : null,
    ...(complete ? {} : { note: `over de laatste ${POST_LIMIT} posts${all.length > 1 ? " per kanaal" : ""}` }),
    reach,
    previousReach: reach !== null && reachComplete && comparable && earlier.every((p) => p.reach !== undefined) ? sum(earlier.map((p) => p.reach!)) : null,
    ...(reach !== null && !reachComplete ? { reachNote: `over de laatste ${measured.length} ${measured.length === 1 ? "post" : "posts"}` } : {}),
    reachAllowed: measuring.length > 0,
  };
}
