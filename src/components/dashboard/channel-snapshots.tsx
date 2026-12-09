"use client";
import Link from "next/link";
import { Plug } from "lucide-react";
import { ChannelHead } from "@/components/dashboard/channel-head";
import { Card } from "@/components/ui";
import { ReviewsSnapshot } from "@/components/dashboard/reviews-snapshot";
import type { Post } from "@/lib/types";

// One compact card per channel, side by side. Only real figures: Google
// reviews come from Google (when connected); Instagram counts are the posts
// in this workspace, not Instagram analytics.
export function ChannelSnapshots({ posts, reviewsConnected }: { posts: Post[]; reviewsConnected: boolean }) {
  return (
    <section className="dash-channels" aria-label="Per kanaal">
      {reviewsConnected ? (
        <ReviewsSnapshot />
      ) : (
        <Card className="dash-card dash-channel">
          <ChannelHead brand="google_reviews" title="Google-reviews" href="/reviews" link="Reviews" />
          <p className="dash-channel-empty">Koppel je Google Bedrijfsprofiel om hier je score en onbeantwoorde reviews te zien.</p>
          <Link className="button secondary dash-channel-cta" href="/account/integraties">
            <Plug size={15} aria-hidden="true" /> Google koppelen
          </Link>
        </Card>
      )}
      <InstagramSnapshot posts={posts} />
    </section>
  );
}

function InstagramSnapshot({ posts }: { posts: Post[] }) {
  const now = new Date();
  const month = (p: Post) => {
    const d = new Date(p.date || p.createdAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  };
  const drafts = posts.filter((p) => p.status === "draft" || p.status === "approved").length;
  const scheduled = posts.filter((p) => p.status === "scheduled" && new Date(p.date || p.createdAt) > now).length;
  const published = posts.filter((p) => p.status === "published" && month(p)).length;
  const failed = posts.filter((p) => p.status === "failed" || p.status === "blocked").length;
  return (
    <Card className="dash-card dash-channel">
      <ChannelHead brand="instagram" title="Instagram-posts" href="/social" link="Social media" />
      <dl className="dash-channel-grid">
        <div>
          <dt>Concepten</dt>
          <dd>{drafts}</dd>
        </div>
        <div>
          <dt>Ingepland</dt>
          <dd>{scheduled}</dd>
        </div>
        <div>
          <dt>Geplaatst deze maand</dt>
          <dd>{published}</dd>
        </div>
      </dl>
      <p className="dash-note">
        {failed > 0 ? failed + (failed === 1 ? " post kon niet worden geplaatst. " : " posts konden niet worden geplaatst. ") : ""}
        Aantallen uit je Mavix-werkruimte.
      </p>
    </Card>
  );
}
