import type { Post, Workspace } from "./types";
import { defaultEmail, type EmailCampaign } from "./email-model.ts";
import { COPY_LABEL, type MarketingCopy } from "./studio.ts";
import { routeValid, type RouteState } from "./content-route.ts";

// Multi-channel campaigns in Content Studio.
//
// A campaign is a light record (goal, title, visual brief, CTA ideas, a
// suggested schedule) in workspace.campaigns. Its content stays where every
// module already reads it: Instagram posts in workspace.posts, e-mails in
// workspace.email.campaigns, marketing copy in workspace.copies. Each item
// only carries `campaignId`. Nothing is stored twice, so Calendar, Social and
// E-mail show campaign items without knowing about campaigns.
//
// Version history: before an item's text changes, its previous text is kept
// in `history` (newest first, at most VERSION_LIMIT).

/** The parts of a campaign. Stories are post records with contentType "Story" for one platform. */
export type CampaignChannel = "instagram" | "instagram_story" | "facebook" | "facebook_story" | "email" | "copy";
export const CAMPAIGN_CHANNEL_IDS: CampaignChannel[] = ["instagram", "instagram_story", "facebook", "facebook_story", "email", "copy"];
export type Campaign = {
  id: string;
  title: string;
  goal: string;
  visualBrief?: string;
  ctas?: string[];
  /** Suggested publishing moments (local "YYYY-MM-DDTHH:mm"); a suggestion, not a schedule. */
  schedule?: { channel: CampaignChannel; date: string }[];
  source: "studio" | "agent";
  /** The steps of the route in Content Studio (src/lib/content-route.ts); absent for older campaigns. */
  route?: RouteState;
  createdAt: string;
  updatedAt: string;
};
export type ContentVersion = { at: string; caption?: string; hashtags?: string; subject?: string; preview?: string; body?: string; title?: string };

export const VERSION_LIMIT = 10;
export const CAMPAIGN_CHANNELS: { id: CampaignChannel; label: string }[] = [
  { id: "instagram", label: "Instagram-post" },
  { id: "instagram_story", label: "Instagram-story" },
  { id: "facebook", label: "Facebook-post" },
  { id: "facebook_story", label: "Facebook-story" },
  { id: "email", label: "E-mail" },
  { id: "copy", label: COPY_LABEL },
];

type WithCampaigns = Pick<Workspace, "posts" | "email"> & { copies?: MarketingCopy[]; campaigns?: Campaign[] };

/** All content items of one campaign, read from the modules that own them. */
export function campaignItems(ws: WithCampaigns, campaignId: string) {
  return {
    posts: (ws.posts || []).filter((p) => p.campaignId === campaignId),
    emails: (ws.email?.campaigns || []).filter((c) => c.campaignId === campaignId),
    copies: (ws.copies || []).filter((c) => c.campaignId === campaignId),
  };
}

export function campaignSummary(ws: WithCampaigns, c: Campaign) {
  const items = campaignItems(ws, c.id);
  const all = [...items.posts.map((p) => p.status), ...items.emails.map((e) => e.status), ...items.copies.map((x) => (x.status === "ready" ? "approved" : "draft"))];
  return {
    total: all.length,
    drafts: all.filter((s) => s === "draft").length,
    approved: all.filter((s) => s === "approved").length,
    scheduled: all.filter((s) => s === "scheduled").length,
    // "published"/"sent" in Mafix today comes from the simulation; shown as such by the UI.
    done: all.filter((s) => s === "published" || s === "sent").length,
  };
}

/** Keeps the previous text of an item before it changes (no entry if nothing changed). */
export function withVersion<T extends { history?: ContentVersion[] }>(item: T, previous: Omit<ContentVersion, "at">, next: Partial<T>, at = new Date().toISOString()): T {
  const changed = (Object.keys(previous) as (keyof typeof previous)[]).some((k) => k in next && (next as Record<string, unknown>)[k] !== previous[k]);
  if (!changed) return { ...item, ...next };
  return { ...item, ...next, history: [{ at, ...previous }, ...(item.history || [])].slice(0, VERSION_LIMIT) };
}

const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
const VERSION_KEYS = ["caption", "hashtags", "subject", "preview", "body", "title"];

export function historyValid(h: unknown) {
  return (
    h === undefined ||
    (Array.isArray(h) &&
      h.length <= VERSION_LIMIT &&
      h.every((v) => v && typeof v === "object" && str((v as ContentVersion).at, 40) && Object.entries(v).every(([k, x]) => k === "at" || (VERSION_KEYS.includes(k) && str(x, 20000)))))
  );
}

export function campaignValid(c: unknown): c is Campaign {
  const v = c as Campaign;
  return (
    !!v &&
    str(v.id, 80) &&
    str(v.title, 160) &&
    str(v.goal, 1000) &&
    (v.visualBrief === undefined || str(v.visualBrief, 2000)) &&
    (v.ctas === undefined || (Array.isArray(v.ctas) && v.ctas.length <= 10 && v.ctas.every((x) => str(x, 200)))) &&
    (v.schedule === undefined || (Array.isArray(v.schedule) && v.schedule.length <= 20 && v.schedule.every((s) => s && CAMPAIGN_CHANNEL_IDS.includes(s.channel) && str(s.date, 30)))) &&
    (v.route === undefined || routeValid(v.route)) &&
    ["studio", "agent"].includes(v.source) &&
    str(v.createdAt, 40) &&
    str(v.updatedAt, 40)
  );
}

/** Campaign ids referenced by items must exist (no dangling links); history must be well-formed. */
export function campaignLinksValid(ws: { posts?: Post[]; email?: { campaigns?: EmailCampaign[] }; copies?: MarketingCopy[]; campaigns?: Campaign[] }) {
  const ids = new Set((ws.campaigns || []).map((c) => c.id));
  const items: { campaignId?: string; history?: ContentVersion[] }[] = [...(ws.posts || []), ...(ws.email?.campaigns || []), ...(ws.copies || [])];
  return items.every((i) => (i.campaignId === undefined || ids.has(i.campaignId)) && historyValid(i.history));
}

export type CampaignDraftInput = {
  title: string;
  goal: string;
  instagram?: { caption: string; hashtags: string; visual_brief: string } | null;
  facebook?: { caption: string } | null;
  /** Story: a few words for on the photo and what the vertical photo shows. */
  instagram_story?: { text: string; visual_brief: string } | null;
  facebook_story?: { text: string; visual_brief: string } | null;
  email?: { subject: string; preview: string; body: string; cta: string } | null;
  copy?: { title: string; body: string } | null;
  ctas?: string[];
  schedule?: { channel: CampaignChannel; day_offset: number; time: string }[];
};
type ProfileLike = { name?: string; website?: string; address?: string; postalCode?: string; city?: string };

/**
 * Turns a draft (from Content Studio or Mafix Agent) into records: one
 * campaign plus its items, all as drafts. Suggested moments are stored as
 * the items' proposed date; nothing is scheduled or published.
 */
export function buildCampaignRecords(draft: CampaignDraftInput, opts: { source: Campaign["source"]; profile: ProfileLike; now?: Date; id?: () => string; dates?: Partial<Record<CampaignChannel, string>> }) {
  const now = opts.now || new Date();
  const iso = now.toISOString();
  const id = opts.id || (() => crypto.randomUUID());
  const campaignId = id();
  const when = (channel: CampaignChannel) => {
    // A moment the owner chose in Content Studio wins over the suggestion.
    const own = opts.dates?.[channel];
    if (own !== undefined) return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(own) ? own : "";
    const s = (draft.schedule || []).find((x) => x.channel === channel);
    return s ? suggestedDate(now, s.day_offset, s.time) : "";
  };
  const schedule = (draft.schedule || []).map((s) => ({ channel: s.channel, date: suggestedDate(now, s.day_offset, s.time) }));
  const proposed = (draft.schedule || []).map((s) => s.channel);
  for (const c of Object.keys(opts.dates || {}) as CampaignChannel[]) if (!proposed.includes(c) && when(c)) schedule.push({ channel: c, date: when(c) });
  const campaign: Campaign = {
    id: campaignId,
    title: draft.title.slice(0, 160) || "Campagne",
    goal: draft.goal.slice(0, 1000),
    visualBrief: draft.instagram?.visual_brief?.slice(0, 2000) || undefined,
    ctas: (draft.ctas || []).slice(0, 10).map((c) => c.slice(0, 200)),
    schedule,
    source: opts.source,
    createdAt: iso,
    updatedAt: iso,
  };
  const post: Post | null = draft.instagram
    ? {
        id: id(),
        prompt: draft.goal.slice(0, 1000),
        caption: draft.instagram.caption,
        hashtags: draft.instagram.hashtags,
        status: "draft",
        date: when("instagram"),
        createdAt: iso,
        updatedAt: iso,
        variant: 0,
        contentType: "Post",
        source: "manual",
        media: [],
        campaignId,
        visualBrief: draft.instagram.visual_brief || undefined,
      }
    : null;
  const facebook: Post | null = draft.facebook
    ? {
        id: id(),
        prompt: draft.goal.slice(0, 1000),
        caption: draft.facebook.caption,
        hashtags: "",
        status: "draft",
        date: when("facebook"),
        createdAt: iso,
        updatedAt: iso,
        variant: 0,
        contentType: "Post",
        platforms: ["facebook"],
        source: "manual",
        media: [],
        campaignId,
        visualBrief: draft.instagram?.visual_brief || undefined,
      }
    : null;
  const story = (channel: "instagram_story" | "facebook_story"): Post | null => {
    const d = draft[channel];
    if (!d) return null;
    return {
      id: id(),
      prompt: draft.goal.slice(0, 1000),
      // A story shows no caption; the text is what goes on the photo.
      caption: d.text,
      hashtags: "",
      status: "draft",
      date: when(channel),
      createdAt: iso,
      updatedAt: iso,
      variant: 0,
      contentType: "Story",
      platforms: [channel === "instagram_story" ? "instagram" : "facebook"],
      source: "manual",
      media: [],
      campaignId,
      visualBrief: d.visual_brief || undefined,
    };
  };
  const instagramStory = story("instagram_story");
  const facebookStory = story("facebook_story");
  const p = opts.profile;
  const email: EmailCampaign | null = draft.email
    ? {
        id: id(),
        title: draft.email.subject.slice(0, 120) || campaign.title,
        kind: "Create Campaign",
        prompt: draft.goal.slice(0, 1000),
        subject: draft.email.subject,
        preview: draft.email.preview,
        sender: p.name || "Ons team",
        audience: "Alle contacten",
        body: draft.email.body,
        cta: draft.email.cta,
        ctaUrl: p.website || "",
        hero: "",
        footer: [p.name || "Jouw bedrijfsnaam", p.address, p.postalCode, p.city].filter(Boolean).join(" · "),
        status: "draft",
        date: when("email"),
        createdAt: iso,
        updatedAt: iso,
        source: "manual",
        variant: 0,
        reason: "",
        campaignId,
      }
    : null;
  const copy: MarketingCopy | null = draft.copy
    ? { id: id(), title: draft.copy.title.slice(0, 120) || campaign.title, kind: "overig", prompt: draft.goal.slice(0, 1500), body: draft.copy.body, status: "draft", createdAt: iso, updatedAt: iso, campaignId }
    : null;
  return { campaign, post, facebook, instagramStory, facebookStory, email, copy };
}

/** Adds a built campaign and its items to a workspace (new arrays; input untouched). */
export function addCampaign<T extends WithCampaigns>(ws: T, r: ReturnType<typeof buildCampaignRecords>): T {
  return {
    ...ws,
    campaigns: [r.campaign, ...(ws.campaigns || [])],
    posts: (() => {
      const added = [r.post, r.instagramStory, r.facebook, r.facebookStory].filter((x): x is Post => !!x);
      return added.length ? [...added, ...(ws.posts || [])] : ws.posts;
    })(),
    email: r.email ? { settings: ws.email?.settings || structuredClone(defaultEmail), campaigns: [r.email, ...(ws.email?.campaigns || [])] } : ws.email,
    copies: r.copy ? [r.copy, ...(ws.copies || [])] : ws.copies,
  };
}

/** What the AI writes per campaign; one story text serves both story parts. */
export type CampaignAiChannel = "instagram" | "facebook" | "story" | "email" | "copy";
export const isStoryPart = (c: CampaignChannel): c is "instagram_story" | "facebook_story" => c === "instagram_story" || c === "facebook_story";
export const aiChannels = (parts: CampaignChannel[]): CampaignAiChannel[] => [...new Set(parts.map((c) => (isStoryPart(c) ? "story" : c)))];
/** The AI's suggested moments per chosen part (a "story" moment applies to each chosen story). */
export function partSchedule(schedule: { channel: CampaignAiChannel; day_offset: number; time: string }[], parts: CampaignChannel[]) {
  return schedule.flatMap((s) => parts.filter((c) => (isStoryPart(c) ? "story" : c) === s.channel).map((channel) => ({ channel, day_offset: s.day_offset, time: s.time })));
}

/** A campaign's suggested moments as concrete dates, starting from `from` (local date). */
export function suggestedDate(from: Date, dayOffset: number, time: string) {
  const d = new Date(from);
  d.setDate(d.getDate() + Math.max(0, Math.min(60, Math.round(dayOffset))));
  const [h, m] = /^\d{2}:\d{2}$/.test(time) ? time.split(":") : ["10", "00"];
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${h}:${m}`;
}
