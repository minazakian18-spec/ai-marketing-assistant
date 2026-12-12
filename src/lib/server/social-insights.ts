import "server-only";
import { HttpError } from "./access";
import { facebookPageId, graph, igGraph, metaConnection, metaJson } from "./meta";
import { facebookPublishTarget } from "./facebook-page";
import { recordPerformance } from "./content-memory";
import type { ChannelInsights, SocialFormat, SocialInsights, SocialPost } from "../social-analysis";
export type { ChannelInsights, SocialInsights };

// Social media insights: live numbers from Meta, read with the permissions
// Mavix already has (docs checked 12 Dec 2026):
// - Instagram: followers_count on the account and like_count / comments_count
//   per post (instagram_basic + pages_read_engagement / pages_show_list, or
//   instagram_business_basic with Instagram Login). Reach and views need
//   instagram_manage_insights / instagram_business_manage_insights; Mavix only
//   asks for them when that permission was granted.
// - Facebook Page: followers_count and posts with reactions, comments and
//   shares (pages_read_engagement, Page token). Page Insights (read_insights)
//   are not used.
// Nothing is estimated. The numbers are kept in content_performance for Mavix memory. A channel that cannot be read says so.


const INSIGHTS_SCOPES = ["instagram_manage_insights", "instagram_business_manage_insights"];
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const url = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v.slice(0, 2000) : "");
const notConnected = (message: string): ChannelInsights => ({ state: "not_connected", message, posts: [], reachAvailable: false });
const failed = (e: unknown): ChannelInsights => ({ state: "error", message: e instanceof HttpError ? e.message : "Meta gaf geen antwoord. Probeer het later opnieuw.", posts: [], reachAvailable: false });

function igFormat(type: unknown, product: unknown): SocialFormat {
  if (product === "REELS") return "reel";
  if (type === "CAROUSEL_ALBUM") return "carousel";
  if (type === "VIDEO") return "video";
  return "photo";
}

async function instagram(workspaceId: string): Promise<ChannelInsights> {
  let conn;
  try {
    conn = await metaConnection(workspaceId, "instagram");
  } catch (e) {
    return notConnected(e instanceof HttpError ? e.message : "Koppel Instagram om je cijfers te zien.");
  }
  const { creds, c } = conn;
  try {
    const viaFacebook = (c.metadata as { authMode?: string } | null)?.authMode === "facebook";
    const host = viaFacebook ? graph : igGraph;
    const auth = { headers: { Authorization: "Bearer " + creds.access_token } };
    const id = String(c.provider_account_id);
    const scopes: string[] = Array.isArray(c.scopes) ? c.scopes.map(String) : [];
    const reachAvailable = scopes.some((s) => INSIGHTS_SCOPES.includes(s));
    const fields = ["id", "media_type", "timestamp", "permalink", "thumbnail_url", "media_url", "like_count", "comments_count", "caption", ...(viaFacebook ? ["media_product_type"] : [])];
    const [acct, media] = await Promise.all([
      // The account fields need pages_read_engagement on some setups; without them the posts still count.
      metaJson(host("/" + id + "?fields=username,followers_count,media_count"), auth, "instagram").catch(() => null),
      metaJson(host("/" + id + "/media?" + new URLSearchParams({ fields: fields.join(","), limit: "50" })), auth, "instagram"),
    ]);
    const posts: SocialPost[] = (Array.isArray(media?.data) ? media.data : [])
      .filter((m: Record<string, unknown>) => typeof m.id === "string" && typeof m.timestamp === "string")
      .map((m: Record<string, unknown>) => {
        const format = igFormat(m.media_type, m.media_product_type);
        return {
          id: String(m.id),
          platform: "instagram" as const,
          at: new Date(String(m.timestamp)).toISOString(),
          format,
          caption: text(m.caption, 600),
          permalink: url(m.permalink),
          thumb: url(format === "video" || format === "reel" ? m.thumbnail_url : m.media_url) || undefined,
          // Meta leaves like_count out when the owner hides likes; such a post then counts its comments only.
          likes: num(m.like_count) ?? 0,
          comments: num(m.comments_count) ?? 0,
        };
      });
    if (reachAvailable) {
      // Reach per post for the most recent posts only (one call each); a refusal just leaves reach out.
      await Promise.all(
        posts.slice(0, 20).map(async (p) => {
          const r = await metaJson(host("/" + p.id + "/insights?metric=reach"), auth, "instagram").catch(() => null);
          const v = num(r?.data?.[0]?.values?.[0]?.value ?? r?.data?.[0]?.total_value?.value);
          if (v !== null) p.reach = v;
        }),
      );
    }
    return { state: "connected", account: { name: acct?.username ? "@" + text(acct.username, 100) : "Instagram", followers: num(acct?.followers_count), posts: num(acct?.media_count) }, posts, reachAvailable };
  } catch (e) {
    return failed(e);
  }
}

async function facebook(workspaceId: string): Promise<ChannelInsights> {
  let target: { pageId: string; token: string } | null = null;
  try {
    target = await facebookPublishTarget(workspaceId);
    if (!target) {
      // The Page behind an Instagram connection made with Facebook Login.
      const { creds, c } = await metaConnection(workspaceId, "instagram").catch(() => ({ creds: null, c: null }));
      const pageId = c && creds ? facebookPageId(c, creds) : "";
      if (pageId && creds) target = { pageId, token: creds.access_token };
    }
  } catch (e) {
    return notConnected(e instanceof HttpError ? e.message : "Koppel je Facebook-pagina om je cijfers te zien.");
  }
  if (!target) return notConnected("Koppel je Facebook-pagina om je cijfers te zien.");
  try {
    const auth = { headers: { Authorization: "Bearer " + target.token } };
    const fields = "id,created_time,message,permalink_url,full_picture,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)";
    const [page, feed] = await Promise.all([
      metaJson(graph("/" + target.pageId + "?fields=name,followers_count,fan_count"), auth, "messenger"),
      metaJson(graph("/" + target.pageId + "/published_posts?" + new URLSearchParams({ fields, limit: "50" })), auth, "messenger"),
    ]);
    const posts: SocialPost[] = (Array.isArray(feed?.data) ? feed.data : [])
      .filter((m: Record<string, unknown>) => typeof m.id === "string" && typeof m.created_time === "string")
      .map((m: Record<string, unknown>) => {
        const picture = url(m.full_picture);
        return {
          id: String(m.id),
          platform: "facebook" as const,
          at: new Date(String(m.created_time)).toISOString(),
          format: picture ? ("photo" as const) : ("text" as const),
          caption: text(m.message, 600),
          permalink: url(m.permalink_url),
          thumb: picture || undefined,
          likes: num((m.reactions as { summary?: { total_count?: unknown } } | undefined)?.summary?.total_count) ?? 0,
          comments: num((m.comments as { summary?: { total_count?: unknown } } | undefined)?.summary?.total_count) ?? 0,
          shares: num((m.shares as { count?: unknown } | undefined)?.count) ?? 0,
        };
      });
    return { state: "connected", account: { name: text(page.name, 200), followers: num(page.followers_count) ?? num(page.fan_count), posts: null }, posts, reachAvailable: false };
  } catch (e) {
    return failed(e);
  }
}

// Meta has rate limits; the same workspace within a few minutes gets the same answer.
const cache = new Map<string, { at: number; data: SocialInsights }>();
const TTL = 5 * 60_000;

export async function socialInsights(workspaceId: string, { fresh = false } = {}): Promise<SocialInsights> {
  const hit = cache.get(workspaceId);
  if (!fresh && hit && Date.now() - hit.at < TTL) return hit.data;
  const [ig, fb] = await Promise.all([instagram(workspaceId), facebook(workspaceId)]);
  const data = { instagram: ig, facebook: fb, fetchedAt: new Date().toISOString() };
  cache.set(workspaceId, { at: Date.now(), data });
  // Mavix memory: keep these numbers and refresh what works (best effort).
  await recordPerformance(workspaceId, data);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return data;
}
