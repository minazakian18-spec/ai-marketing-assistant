import { postTitle } from "./instagram-publish.ts";
import { postPlatforms, platformsLabel, type SocialPlatform } from "./social-platforms.ts";
import type { Post, Workspace } from "./types";
import type { EmailCampaign } from "./email-model";

export type CalendarChannel = "Instagram" | "E-mail";
export type CalendarStatus =
  | "review"
  | "approved"
  | "scheduled"
  | "published"
  | "rejected"
  | "blocked"
  | "failed";
export type CalendarSource =
  | { kind: "post"; id: string }
  | { kind: "email"; id: string };
export type CalendarItem = {
  id: string;
  title: string;
  channel: CalendarChannel;
  contentType: string;
  status: CalendarStatus;
  date: string;
  time: string;
  mediaUrl: string;
  caption: string;
  createdBy: "user" | "mavix-ai";
  automated: boolean;
  href: string;
  variant: number;
  source: CalendarSource;
  /** "published" from the earlier simulation, not confirmed by Instagram, Facebook or the e-mail provider. */
  simulated?: boolean;
  /** Social posts: where the post goes (Instagram, Facebook or both). */
  platforms?: SocialPlatform[];
};

/** Name of the channel(s) for a calendar item, e.g. "Facebook" or "Instagram en Facebook". */
export const channelLabel = (i: Pick<CalendarItem, "channel" | "platforms">) => (i.channel === "Instagram" && i.platforms?.length ? platformsLabel(i.platforms) : i.channel);
/** Channel filter: social posts match Instagram and/or Facebook by their platforms. */
export function matchesChannel(i: Pick<CalendarItem, "channel" | "platforms" | "contentType">, filter: string) {
  if (filter === "all") return true;
  if (filter === "Campagnes") return i.channel === "E-mail" && i.contentType === "Campaign";
  if (filter === "Instagram" || filter === "Facebook") return i.channel === "Instagram" && (i.platforms || ["instagram"]).includes(filter.toLowerCase() as SocialPlatform);
  return i.channel === filter;
}

function splitLocal(date: string): { date: string; time: string } {
  if (!date) return { date: "", time: "" };
  const [d, t] = date.split("T");
  return { date: d || "", time: (t || "").slice(0, 5) };
}

function postToItem(p: Post): CalendarItem {
  const { date, time } = splitLocal(p.date);
  return {
    id: "post-" + p.id,
    title: postTitle(p),
    channel: "Instagram",
    contentType: p.contentType || "Post",
    status: p.status === "draft" ? "review" : p.status,
    date,
    time,
    mediaUrl: p.media?.[0] || "",
    caption: p.caption,
    createdBy: p.source === "autopilot" ? "mavix-ai" : "user",
    automated: p.source === "autopilot",
    href: "/social?tab=assist&post=" + encodeURIComponent(p.id),
    variant: p.variant,
    source: { kind: "post", id: p.id },
    simulated: p.status === "published" && !p.instagram?.mediaId && !p.facebook?.postId,
    platforms: postPlatforms(p),
  };
}

function emailToItem(c: EmailCampaign): CalendarItem {
  const { date, time } = splitLocal(c.date);
  return {
    id: "email-" + c.id,
    title: c.title,
    channel: "E-mail",
    contentType: c.kind.replace("Create ", ""),
    status: c.status === "draft" ? "review" : c.status === "sent" ? "published" : c.status,
    date,
    time,
    mediaUrl: c.hero || "",
    caption: c.subject,
    createdBy: c.source === "autopilot" ? "mavix-ai" : "user",
    automated: c.source === "autopilot",
    href: "/email?tab=create&campaign=" + encodeURIComponent(c.id),
    variant: c.variant,
    source: { kind: "email", id: c.id },
    simulated: c.status === "sent" && !c.delivery,
  };
}

export function toCalendarItems(data: Workspace): CalendarItem[] {
  return [
    ...data.posts.map(postToItem),
    ...(data.email?.campaigns || []).map(emailToItem),
  ];
}

export function statusMeta(status: CalendarStatus, simulated = false): {
  label: string;
  className: string;
} {
  switch (status) {
    case "published":
      // Only content Instagram or the e-mail provider confirmed counts as published.
      return simulated ? { label: "Gepubliceerd (simulatie)", className: "cal-published" } : { label: "Gepubliceerd", className: "cal-published" };
    case "review":
      return { label: "Wacht op jouw goedkeuring", className: "cal-review" };
    case "approved":
      return { label: "Goedgekeurd", className: "cal-approved" };
    case "scheduled":
      return { label: "Ingepland", className: "cal-scheduled" };
    case "rejected":
      return { label: "Afgewezen", className: "cal-rejected" };
    case "blocked":
      return { label: "Geblokkeerd", className: "cal-blocked" };
    case "failed":
      return { label: "Mislukt", className: "cal-blocked" };
  }
}
