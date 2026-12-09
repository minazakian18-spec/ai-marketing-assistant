import { postTitle } from "./instagram-publish.ts";
import { awaitingApproval } from "./studio-board.ts";
import { postPlatforms, platformsLabel, type SocialPlatform } from "./social-platforms.ts";
import type { Post, Workspace } from "./types";
import type { EmailCampaign } from "./email-model";

export type CalendarChannel = "Instagram" | "E-mail";
export type CalendarStatus =
  | "draft"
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
  /** The media is a video from Video & Voice (shown with a player, not as an image). */
  mediaVideo?: boolean;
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

/**
 * A draft is "review" (wacht op goedkeuring) when Mavix prepared it (autopilot
 * or a Mavix Agent campaign) and "draft" (concept) when it is the owner's own
 * unfinished work — the same rule as Content Studio.
 */
const draftStatus = (r: { status: string; source?: string; campaignId?: string }, agent: Set<string>): CalendarStatus =>
  awaitingApproval(r, !!r.campaignId && agent.has(r.campaignId)) ? "review" : "draft";

function postToItem(p: Post, agent: Set<string>): CalendarItem {
  const { date, time } = splitLocal(p.date);
  return {
    id: "post-" + p.id,
    title: postTitle(p),
    channel: "Instagram",
    contentType: p.contentType || "Post",
    status: p.status === "draft" ? draftStatus(p, agent) : p.status,
    date,
    time,
    mediaUrl: p.media?.[0] || "",
    ...(p.videoMode === "Video Studio" ? { mediaVideo: true } : {}),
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

function emailToItem(c: EmailCampaign, agent: Set<string>): CalendarItem {
  const { date, time } = splitLocal(c.date);
  return {
    id: "email-" + c.id,
    title: c.title,
    channel: "E-mail",
    contentType: c.kind.replace("Create ", ""),
    status: c.status === "draft" ? draftStatus(c, agent) : c.status === "sent" ? "published" : c.status,
    date,
    time,
    mediaUrl: c.hero || "",
    caption: c.subject,
    createdBy: c.source === "autopilot" ? "mavix-ai" : "user",
    automated: c.source === "autopilot",
    href: "/email?tab=assist&campaign=" + encodeURIComponent(c.id),
    variant: c.variant,
    source: { kind: "email", id: c.id },
    simulated: c.status === "sent" && !c.delivery,
  };
}

export function toCalendarItems(data: Pick<Workspace, "posts" | "email"> & { campaigns?: { id: string; source?: string }[] }): CalendarItem[] {
  // Drafts Mavix Agent prepared in a campaign also wait for the owner's approval.
  const agent = new Set((data.campaigns || []).filter((c) => c.source === "agent").map((c) => c.id));
  return [
    ...(data.posts || []).map((p) => postToItem(p, agent)),
    ...(data.email?.campaigns || []).map((c) => emailToItem(c, agent)),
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
    case "draft":
      return { label: "Concept", className: "cal-draft" };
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
