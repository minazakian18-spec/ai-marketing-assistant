import "server-only";
import { withAccess } from "./workspace-access";
import { adminClient } from "./supabase";
import { HttpError } from "./access";
import { rawReviewsPage, selectedLocation } from "./google-business";
import { normalizeReviewsPage, type GoogleReview } from "@/lib/reviews/google";

// Google reviews in the database (migration 20261210090000_review_cache.sql).
// The Reviews page reads this copy (one fast query) instead of walking every
// Google page on each cold load; syncReviews refreshes it in the background
// (after the response, on "Vernieuwen" and from the planner cron).
//   incremental  Google sorts by updateTime desc: stop at the first page that
//                reaches reviews we already have unchanged.
//   full         walk everything (max 40 pages) at most once a day, after a
//                location change or on "Vernieuwen"; removes deleted reviews.
// Google stays the source of truth: replies go to Google first, then here.

export const STALE_MS = 10 * 60_000;
const FULL_EVERY_MS = 24 * 3600_000;
const LEASE_MS = 3 * 60_000;
const MAX_PAGES = 40;
const MAX_ROWS = 2000;

const db = () => adminClient();
const notReady = (e: { code?: string } | null) => !!e && ["42P01", "PGRST205", "42703"].includes(e.code || "");

type Row = {
  workspace_id: string;
  review_id: string;
  location: string;
  reviewer_name: string;
  reviewer_photo: string | null;
  reviewer_anonymous: boolean;
  rating: number | null;
  comment: string;
  create_time: string | null;
  update_time: string | null;
  reply_comment: string | null;
  reply_update_time: string | null;
  draft_comment?: string | null;
  draft_created_at?: string | null;
  synced_at: string;
};
type SyncRow = {
  workspace_id: string;
  location: string;
  connection_generation: string;
  average_rating: number | null;
  total_count: number | null;
  complete: boolean;
  synced_at: string | null;
  full_synced_at: string | null;
  lease_until: string | null;
  last_error: string | null;
};

export type CachedReview = GoogleReview & { draft?: { comment: string; createdAt: string } | null };
export type CachedReviews = {
  reviews: CachedReview[];
  nextPageToken: null;
  averageRating: number | null;
  totalReviewCount: number | null;
  complete: boolean;
  fetchedAt: string;
  /** A background refresh was started; ask again in a few seconds. */
  syncing: boolean;
  source: "cache";
};

export function toRow(workspaceId: string, r: GoogleReview, syncedAt: string): Row {
  return {
    workspace_id: workspaceId,
    review_id: r.id,
    location: r.location,
    reviewer_name: r.reviewer.name,
    reviewer_photo: r.reviewer.photoUrl,
    reviewer_anonymous: r.reviewer.anonymous,
    rating: r.rating,
    comment: r.comment,
    create_time: r.createTime || null,
    update_time: r.updateTime || null,
    reply_comment: r.reply?.comment ?? null,
    reply_update_time: r.reply?.updateTime || null,
    // A reply on Google makes a prepared draft obsolete.
    ...(r.reply ? { draft_comment: null, draft_created_at: null } : {}),
    synced_at: syncedAt,
  };
}

export function fromRow(row: Row): CachedReview {
  return {
    id: row.review_id,
    provider: "google",
    location: row.location,
    reviewer: { name: row.reviewer_name, photoUrl: row.reviewer_photo, anonymous: row.reviewer_anonymous },
    rating: row.rating && row.rating >= 1 && row.rating <= 5 ? (row.rating as 1 | 2 | 3 | 4 | 5) : null,
    comment: row.comment,
    createTime: row.create_time ? new Date(row.create_time).toISOString() : "",
    updateTime: row.update_time ? new Date(row.update_time).toISOString() : "",
    reply: row.reply_comment !== null ? { comment: row.reply_comment, updateTime: row.reply_update_time ? new Date(row.reply_update_time).toISOString() : "" } : null,
    draft: row.draft_comment && row.reply_comment === null ? { comment: row.draft_comment, createdAt: row.draft_created_at || "" } : null,
  };
}

async function syncState(workspaceId: string): Promise<SyncRow | null | "not_ready"> {
  const { data, error } = await db().from("google_review_sync").select("*").eq("workspace_id", workspaceId).maybeSingle();
  if (notReady(error)) return "not_ready";
  if (error) throw new HttpError(503, "Reviews konden niet worden geladen.");
  return (data as SyncRow | null) || null;
}

/**
 * Reviews from the database for the selected location. null when the cache
 * tables do not exist yet (migration not applied): callers then use Google
 * directly, as before.
 */
export async function readCachedReviews(workspaceId: string): Promise<{ reviews: CachedReview[]; state: SyncRow | null; location: string; generation: string } | null> {
  const sel = await selectedLocation(workspaceId);
  const state = await syncState(workspaceId);
  if (state === "not_ready") return null;
  const { data, error } = await db()
    .from("google_reviews")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("location", sel.location)
    .order("update_time", { ascending: false })
    .limit(MAX_ROWS);
  if (notReady(error)) return null;
  if (error) throw new HttpError(503, "Reviews konden niet worden geladen.");
  return { reviews: ((data || []) as Row[]).map(fromRow), state, location: sel.location, generation: sel.generation };
}

export function cacheIsFresh(state: SyncRow | null, location: string, generation: string, now = Date.now()) {
  return !!state?.synced_at && state.location === location && state.connection_generation === generation && now - Date.parse(state.synced_at) < STALE_MS;
}

export function shape(rows: CachedReview[], state: SyncRow | null, syncing: boolean): CachedReviews {
  return {
    reviews: rows,
    nextPageToken: null,
    averageRating: state?.average_rating != null ? Number(state.average_rating) : null,
    totalReviewCount: state?.total_count ?? null,
    complete: !!state?.complete,
    fetchedAt: state?.synced_at || new Date(0).toISOString(),
    syncing,
    source: "cache",
  };
}

/** Takes the per-workspace sync lease; false when another run holds it. */
async function takeLease(workspaceId: string, now: number) {
  await db().from("google_review_sync").upsert({ workspace_id: workspaceId }, { onConflict: "workspace_id", ignoreDuplicates: true });
  const iso = new Date(now).toISOString();
  const { data, error } = await db()
    .from("google_review_sync")
    .update({ lease_until: new Date(now + LEASE_MS).toISOString(), updated_at: iso })
    .eq("workspace_id", workspaceId)
    .or(`lease_until.is.null,lease_until.lt.${iso}`)
    .select("workspace_id");
  if (error) throw new HttpError(503, "Reviews konden niet worden bijgewerkt.");
  return !!data?.length;
}

/**
 * Copies Google's reviews into the database. Returns null when another sync
 * is already running (or the cache is not provisioned). maxPages limits a
 * quick first fill; the rest follows in a later (background) run.
 */
export async function syncReviews(workspaceId: string, o: { full?: boolean; maxPages?: number; now?: number } = {}) {
  const now = o.now ?? Date.now();
  const state = await syncState(workspaceId);
  if (state === "not_ready") return null;
  const sel = await selectedLocation(workspaceId);
  if (!(await takeLease(workspaceId, now))) return null;
  const startedAt = new Date(now).toISOString();
  const moved = !state || state.location !== sel.location || state.connection_generation !== sel.generation;
  const full = !!o.full || moved || !state?.full_synced_at || !state.complete || now - Date.parse(state.full_synced_at) > FULL_EVERY_MS;
  // Newest known updateTime: incremental runs stop once Google's pages reach it.
  let knownMax = "";
  if (!full) {
    const { data } = await db().from("google_reviews").select("update_time").eq("workspace_id", workspaceId).eq("location", sel.location).order("update_time", { ascending: false }).limit(1);
    knownMax = (data?.[0] as { update_time?: string } | undefined)?.update_time || "";
  }
  const limit = Math.max(1, Math.min(MAX_PAGES, o.maxPages ?? MAX_PAGES));
  let token = "";
  let pages = 0;
  let saved = 0;
  let average: number | null = state && !moved ? state.average_rating : null;
  let total: number | null = state && !moved ? state.total_count : null;
  let reachedKnown = false;
  try {
    for (; pages < limit; pages++) {
      const page = normalizeReviewsPage(await rawReviewsPage(workspaceId, token, 50), sel.location, pages === 0);
      if (pages === 0) {
        average = page.averageRating ?? average;
        total = page.totalReviewCount ?? total;
      }
      if (page.reviews.length) {
        const { error } = await db().from("google_reviews").upsert(page.reviews.map((r) => toRow(workspaceId, r, startedAt)), { onConflict: "workspace_id,review_id" });
        if (error) throw new HttpError(503, "Reviews konden niet worden opgeslagen.");
        saved += page.reviews.length;
      }
      token = page.nextPageToken || "";
      const oldest = page.reviews[page.reviews.length - 1]?.updateTime || "";
      if (!full && knownMax && oldest && Date.parse(oldest) <= Date.parse(knownMax)) {
        reachedKnown = true;
        break;
      }
      if (!token) break;
    }
    const walkedAll = !token;
    // A complete full walk: rows Google no longer returns (deleted reviews,
    // another location) are removed.
    if (full && walkedAll) await db().from("google_reviews").delete().eq("workspace_id", workspaceId).lt("synced_at", startedAt);
    const complete = full ? walkedAll : walkedAll || (reachedKnown && !!state?.complete);
    await db()
      .from("google_review_sync")
      .update({
        location: sel.location,
        connection_generation: sel.generation,
        average_rating: average,
        total_count: total,
        complete,
        synced_at: new Date().toISOString(),
        ...(full && walkedAll ? { full_synced_at: new Date().toISOString() } : {}),
        lease_until: null,
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("workspace_id", workspaceId);
    console.info(JSON.stringify({ event: "reviews_synced", mode: full ? "full" : "incremental", pages: pages + 1, saved }));
    return { saved, pages: pages + 1, full, complete };
  } catch (e) {
    await db()
      .from("google_review_sync")
      .update({ lease_until: null, last_error: (e instanceof HttpError ? e.message : "Synchronisatie mislukt.").slice(0, 300), updated_at: new Date().toISOString() })
      .eq("workspace_id", workspaceId);
    throw e;
  }
}

/** After Google accepted (or removed) a reply: keep the copy in step and drop the draft. */
export async function cacheReply(workspaceId: string, id: string, reply: GoogleReview["reply"]) {
  await db()
    .from("google_reviews")
    .update({ reply_comment: reply?.comment ?? null, reply_update_time: reply?.updateTime || null, draft_comment: null, draft_created_at: null })
    .eq("workspace_id", workspaceId)
    .eq("review_id", id)
    .then(
      () => undefined,
      () => undefined,
    );
}

let ready: boolean | null = null;
/** Whether the cache tables exist (checked once per server process when true). */
export async function cacheReady() {
  if (ready) return true;
  const { error } = await db().from("google_review_sync").select("workspace_id").limit(1);
  ready = !error;
  return ready;
}

/** A reply Mafix prepared for approval (per-rating rule "eerst ter goedkeuring"). */
export async function saveDraft(workspaceId: string, review: GoogleReview, comment: string) {
  if (review.reply) return false;
  // The review may not be in the copy yet (the planner reads Google directly).
  const { error: upsertError } = await db().from("google_reviews").upsert(toRow(workspaceId, review, new Date().toISOString()), { onConflict: "workspace_id,review_id" });
  if (notReady(upsertError)) throw new HttpError(503, "Voorstellen ter goedkeuring vragen eerst een database-update.");
  const { data, error } = await db()
    .from("google_reviews")
    .update({ draft_comment: comment.slice(0, 4096), draft_created_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("review_id", review.id)
    .is("reply_comment", null)
    .select("review_id");
  if (notReady(error)) throw new HttpError(503, "Voorstellen ter goedkeuring vragen eerst een database-update.");
  if (error) throw new HttpError(503, "Het voorstel kon niet worden bewaard.");
  return !!data?.length;
}

export async function clearDraft(workspaceId: string, id: string) {
  const { error } = await db().from("google_reviews").update({ draft_comment: null, draft_created_at: null }).eq("workspace_id", workspaceId).eq("review_id", id);
  if (error && !notReady(error)) throw new HttpError(503, "Het voorstel kon niet worden verwijderd.");
}

/** Planner: refresh stale caches of connected workspaces, a few per run. */
export async function syncDueReviews(max = 3, now = Date.now()) {
  const before = new Date(now - 30 * 60_000).toISOString();
  const { data, error } = await db().from("google_review_sync").select("workspace_id,synced_at").or(`synced_at.is.null,synced_at.lt.${before}`).order("synced_at", { ascending: true, nullsFirst: true }).limit(500);
  if (error) return 0;
  let done = 0;
  for (const r of (await withAccess((data || []) as { workspace_id: string }[])).slice(0, max)) {
    try {
      if (await syncReviews(r.workspace_id, { now })) done++;
    } catch {
      /* Recorded in last_error; the next run tries again. */
    }
  }
  return done;
}
