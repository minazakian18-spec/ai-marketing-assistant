"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { ChannelHead } from "@/components/dashboard/channel-head";
import { loadedStats, meanRating, type ReviewsPage } from "@/lib/reviews/google";

// Real Google review figures. Average and total come straight from Google;
// unanswered and "new" are counted over the most recent reviews only, and the
// card says so.
export function ReviewsSnapshot() {
  const [page, setPage] = useState<ReviewsPage | null>(() => lastAnswer<ReviewsPage>("/api/reviews?pageSize=50") ?? null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    apiFetch("/api/reviews?pageSize=50")
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Reviews konden niet worden geladen.");
        return d as ReviewsPage;
      })
      .then((d) => !cancelled && setPage(d))
      .catch((e) => !cancelled && setError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = page ? loadedStats(page.reviews) : null;
  // Plain average when the 50 newest are all there are; otherwise Google's figure.
  const score = page ? (!page.nextPageToken ? (meanRating(page.reviews) ?? page.averageRating) : page.averageRating) : null;
  return (
    <Card className="dash-card dash-channel dash-reviews">
      <ChannelHead brand="google_reviews" title="Google-reviews" href="/reviews?tab=inbox" link="Reviews" />
      {error ? (
        <p className="dash-note">{error}</p>
      ) : !page || !stats ? (
        <div className="dash-channel-grid" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="ui-skeleton dash-reviews-skeleton" />
          ))}
        </div>
      ) : (
        <>
          <dl className="dash-channel-grid">
            <div>
              <dt>Gemiddelde</dt>
              <dd>{score !== null ? score.toLocaleString("nl-NL", { minimumFractionDigits: 1 }) : "—"}</dd>
            </div>
            <div>
              <dt>Reviews totaal</dt>
              <dd>{page.totalReviewCount ?? "—"}</dd>
            </div>
            <div className={stats.unanswered ? "is-attention" : undefined}>
              <dt>Onbeantwoord</dt>
              <dd>{stats.unanswered}</dd>
            </div>
          </dl>
          <p className="dash-note">
            {stats.lastThirtyDays} nieuw in de laatste 30 dagen · onbeantwoord en nieuw gebaseerd op de {stats.loaded} meest recente reviews.
          </p>
        </>
      )}
    </Card>
  );
}
