import { after, NextResponse } from "next/server";
import { workspace, failure, limited } from "@/lib/server/access";
import { listAllGoogleReviews } from "@/lib/server/google-business";
import { cacheIsFresh, readCachedReviews, shape, syncReviews } from "@/lib/server/review-cache";

// All reviews of the selected location in one response, from the database
// copy (fast). A stale copy is refreshed in the background after the
// response (the client asks again while `syncing`); the very first load fills
// one Google page right away and the rest in the background. ?refresh=1 waits
// for a fresh sync. Without the cache tables (migration not applied yet) the
// server walks Google directly, as before.
export async function GET(request: Request) {
  try {
    const auth = await workspace();
    const force = new URL(request.url).searchParams.get("refresh") === "1";
    await limited("reviews-all:" + auth.workspaceId, force ? 20 : 120);
    const cached = await readCachedReviews(auth.workspaceId);
    if (!cached) return NextResponse.json(await listAllGoogleReviews(auth.workspaceId, force), { headers: { "Cache-Control": "private, no-store" } });

    const background = (full = false) =>
      after(() =>
        syncReviews(auth.workspaceId, { full }).catch((e) => console.error(JSON.stringify({ event: "reviews_sync_failed", message: String((e as Error)?.message || e).slice(0, 200) }))),
      );
    const first = !cached.state?.synced_at || cached.state.location !== cached.location || cached.state.connection_generation !== cached.generation;
    if (force || first) {
      // Wait for Google: everything on "Vernieuwen", one page on a first visit.
      const run = await syncReviews(auth.workspaceId, force ? { full: true } : { maxPages: 1 });
      const fresh = (await readCachedReviews(auth.workspaceId)) || cached;
      const more = !force && !!run && !run.complete;
      if (more) background(true);
      return NextResponse.json(shape(fresh.reviews, fresh.state, more || !run), { headers: { "Cache-Control": "private, no-store" } });
    }
    const stale = !cacheIsFresh(cached.state, cached.location, cached.generation);
    if (stale) background();
    return NextResponse.json(shape(cached.reviews, cached.state, stale), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return failure(e);
  }
}
