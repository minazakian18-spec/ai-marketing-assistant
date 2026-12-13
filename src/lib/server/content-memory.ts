import "server-only";
import { adminClient } from "./supabase";
import { DEFAULT_GOAL, isGoal, mavixResult, nextFollowers, summarize, type ContentGoal, type FollowerMemory, type Memory, type MemoryView, type PerformancePost } from "../content-memory";
import type { SocialFormat, SocialInsights } from "../social-analysis";

// Mafix memory on the server (migration 20261213010821_content_memory.sql).
// Every function is best effort: before the migration runs, or when the
// database hiccups, Social media and AI generation keep working without it.

const db = () => adminClient();
let warned = false;
const warn = (what: string, e: unknown) => {
  if (warned) return;
  warned = true;
  console.warn("content_memory_unavailable", what, (e as { code?: string })?.code || "");
};

type Row = { platform: "instagram" | "facebook"; external_id: string; published_at: string; format: SocialFormat; caption: string; permalink: string | null; likes: number; comments: number; shares: number | null; reach: number | null; made_with_mavix: boolean };
const toPost = (r: Row): PerformancePost => ({ id: r.external_id, platform: r.platform, at: r.published_at, format: r.format, caption: r.caption, permalink: r.permalink || "", likes: r.likes, comments: r.comments, ...(r.shares != null ? { shares: r.shares } : {}), ...(r.reach != null ? { reach: r.reach } : {}), mavix: r.made_with_mavix });

async function recentRows(workspaceId: string): Promise<PerformancePost[]> {
  const since = new Date(Date.now() - 120 * 86400000).toISOString();
  const { data, error } = await db().from("content_performance").select("platform,external_id,published_at,format,caption,permalink,likes,comments,shares,reach,made_with_mavix").eq("workspace_id", workspaceId).gte("published_at", since).order("published_at", { ascending: false }).limit(500);
  if (error) throw error;
  return ((data || []) as Row[]).map(toPost);
}

async function memoryRow(workspaceId: string) {
  const { data, error } = await db().from("content_memory").select("goal,summary,followers,summarized_at").eq("workspace_id", workspaceId).maybeSingle();
  if (error) throw error;
  return data as { goal: string; summary: unknown; followers: unknown; summarized_at: string | null } | null;
}

const lines = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 300)).slice(0, 6) : []);

/** Store the numbers Meta just gave, mark posts Mafix placed, and refresh the summary. */
export async function recordPerformance(workspaceId: string, insights: SocialInsights) {
  try {
    const posts = [...insights.instagram.posts, ...insights.facebook.posts];
    const { data: pubs, error: pubError } = await db().from("instagram_publications").select("media_id").eq("workspace_id", workspaceId).eq("status", "published").not("media_id", "is", null).limit(2000);
    if (pubError) throw pubError;
    const mine = new Set((pubs || []).map((p: { media_id: string | null }) => String(p.media_id)));
    if (posts.length) {
      const now = new Date().toISOString();
      const rows = posts.map((p) => ({ workspace_id: workspaceId, platform: p.platform, external_id: p.id.slice(0, 120), published_at: p.at, format: p.format, caption: p.caption.slice(0, 600), permalink: p.permalink || null, likes: p.likes, comments: p.comments, shares: p.shares ?? null, reach: p.reach ?? null, made_with_mavix: mine.has(p.id), measured_at: now }));
      const { error } = await db().from("content_performance").upsert(rows, { onConflict: "workspace_id,platform,external_id" });
      if (error) throw error;
    }
    const prev = await memoryRow(workspaceId);
    const followers = nextFollowers((prev?.followers || {}) as FollowerMemory, {
      instagram: insights.instagram.state === "connected" ? insights.instagram.account?.followers ?? null : null,
      facebook: insights.facebook.state === "connected" ? insights.facebook.account?.followers ?? null : null,
    });
    const summary = summarize(await recentRows(workspaceId));
    const { error } = await db().from("content_memory").upsert({ workspace_id: workspaceId, goal: isGoal(prev?.goal) ? prev.goal : DEFAULT_GOAL, summary, followers, summarized_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "workspace_id" });
    if (error) throw error;
  } catch (e) {
    warn("record", e);
  }
}

/** Goal and summary for AI generation; null when there is none (yet). */
export async function memoryFor(workspaceId: string): Promise<Memory | null> {
  try {
    const row = await memoryRow(workspaceId);
    return { goal: isGoal(row?.goal) ? row.goal : DEFAULT_GOAL, summary: lines(row?.summary) };
  } catch (e) {
    warn("read", e);
    return null;
  }
}

/** Everything the "Resultaat met Mafix" panel shows. */
export async function memoryView(workspaceId: string): Promise<MemoryView> {
  try {
    const [row, posts] = await Promise.all([memoryRow(workspaceId), recentRows(workspaceId)]);
    return { available: true, goal: isGoal(row?.goal) ? row.goal : DEFAULT_GOAL, summary: lines(row?.summary), summarizedAt: row?.summarized_at || null, result: mavixResult(posts, (row?.followers || {}) as FollowerMemory) };
  } catch (e) {
    warn("view", e);
    return { available: false, goal: DEFAULT_GOAL, summary: [], summarizedAt: null, result: null };
  }
}

export async function setGoal(workspaceId: string, goal: ContentGoal) {
  const { error } = await db().from("content_memory").upsert({ workspace_id: workspaceId, goal, updated_at: new Date().toISOString() }, { onConflict: "workspace_id" });
  if (error) throw error;
}
