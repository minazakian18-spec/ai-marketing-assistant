"use client";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Image as ImageIcon, Film, Layers } from "lucide-react";
import type { Post } from "@/lib/types";
import { postTitle, scheduleState } from "@/lib/instagram-publish";
import { isMissed } from "@/lib/access-state";
import styles from "./overview.module.css";
const href = (post: Post) =>
  "/studio/maken?post=" + encodeURIComponent(post.id);
const timestamp = (date: string) =>
  new Date(date).toLocaleString("nl-NL", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
function ContentIcon({ post }: { post: Post }) {
  const Icon =
    post.contentType?.includes("Reel") || post.contentType === "Animate Image"
      ? Film
      : post.contentType === "Story" || post.contentType === "Carousel"
        ? Layers
        : ImageIcon;
  return (
    <span className={styles.typeIcon}>
      <Icon size={17} />
    </span>
  );
}
// Planning under the social numbers: missed and upcoming posts.
export function InstagramOverview({ posts }: { posts: Post[] }) {
  // One definition of "ingepland" (src/lib/instagram-publish.ts), the same as Content Studio.
  const upcoming = posts
    .filter((p) => scheduleState(p) === "upcoming")
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  const missed = posts.filter((p) => scheduleState(p) === "missed" || (p.status === "failed" && isMissed(p.failureReason))).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className={styles.overview}>
      {missed.length > 0 && (
        <section className={"panel " + styles.upcoming} aria-labelledby="ig-missed">
          <div className={styles.head}>
            <h2 id="ig-missed">
              Gemist <span className={styles.count}>{missed.length}</span>
            </h2>
            <CalendarDays size={17} />
          </div>
          <p className={styles.missedNote}>Deze posts stonden ingepland, maar zijn niet geplaatst. Staat er geen oorzaak bij? Dan stond automatisch publiceren uit of was er op dat moment geen toegang tot Mafix.</p>
          <div>
            {missed.map((post) => (
              <div className={styles.row + " " + styles.missedRow} key={post.id}>
                <ContentIcon post={post} />
                <span className={styles.copy}>
                  <strong>{postTitle(post)}</strong>
                  <small>
                    {post.contentType || "Post"} · gepland {timestamp(post.date)}
                  </small>
                  {post.failureReason && <span className="field-error">{post.failureReason.replace(/^Gemist: /, "")}</span>}
                </span>
                <Link className="button primary" href={href(post)}>
                  Nu plaatsen
                </Link>
                <Link className="button secondary" href={href(post) + "&view=preview"}>
                  Opnieuw inplannen
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className={"panel " + styles.upcoming}>
        <div className={styles.head}>
          <h2>Komende content</h2>
          <CalendarDays size={17} />
        </div>
        {upcoming.length ? (
          <div>
            {upcoming.map((post) => (
              <Link className={styles.row} href={href(post)} key={post.id}>
                <ContentIcon post={post} />
                <span className={styles.copy}>
                  <strong>{postTitle(post)}</strong>
                  <small>
                    {post.contentType || "Post"} · {timestamp(post.date)}
                  </small>
                </span>
                <span className="badge scheduled">Ingepland</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <CalendarDays size={22} />
            <p>Je hebt nog niets gepland.</p>
            <Link className="text-link" href="/studio/maken">
              Plan je eerste content
            </Link>
          </div>
        )}
        <Link className={styles.bottomLink} href="/calendar">
          Open kalender <ArrowUpRight size={14} />
        </Link>
      </section>
      <div className={styles.archive}>
        <Link href="/studio?tab=alles">
          Alle content beheren <ArrowUpRight size={13} />
        </Link>
      </div>
    </div>
  );
}
