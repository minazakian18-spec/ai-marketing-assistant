import type { Post, Workspace } from "./types";
import type { EmailCampaign } from "./email-model";
import type { ContentVersion } from "./campaigns";
import type { Campaign } from "./campaigns";
import { postTitle, scheduleState } from "./instagram-publish.ts";
import { isMissed } from "./access-state.ts";
import { awaitingApproval, postKind, type ContentKind, type ContentStatus } from "./studio-board.ts";

// Content Studio: one overview over the content records the rest of Mafix
// already uses. Instagram posts (workspace.posts) and e-mail campaigns
// (workspace.email.campaigns) are the same records the calendar, approval
// queues and autopilot read; marketing copy (workspace.copies) is the one
// content type that only lives in Content Studio. Nothing is duplicated.

export type MarketingCopy = {
  id: string;
  title: string;
  kind: CopyKind;
  prompt: string;
  body: string;
  status: "draft" | "ready";
  createdAt: string;
  updatedAt: string;
  /** Content Studio campaign this text belongs to (src/lib/campaigns.ts). */
  campaignId?: string;
  /** Previous texts, newest first. */
  history?: ContentVersion[];
};
export type CopyKind = "website" | "advertentie" | "flyer" | "productomschrijving" | "overig";
export const COPY_KINDS: { id: CopyKind; label: string; hint: string }[] = [
  { id: "website", label: "Websitetekst", hint: "Een pagina, sectie of over-ons-tekst" },
  { id: "advertentie", label: "Advertentietekst", hint: "Korte kop en tekst voor een advertentie" },
  { id: "flyer", label: "Flyer of poster", hint: "Kop, korte tekst en actie" },
  { id: "productomschrijving", label: "Productomschrijving", hint: "Voor menukaart, webshop of website" },
  { id: "overig", label: "Andere tekst", hint: "Alles wat je zelf beschrijft" },
];

/** The name of the "copy" type everywhere in Content Studio (was "Marketingtekst"). */
export const COPY_LABEL = "Extra teksten (advertentie, flyer, producttekst)";
export const COPY_HELP = "Teksten voor je website, een advertentie, een flyer of een productomschrijving.";

export type StudioChannel = "instagram" | "reel" | "email" | "copy";
export const CHANNELS: { id: StudioChannel; label: string; description: string; available: boolean; note?: string }[] = [
  { id: "instagram", label: "Instagram-post", description: "Caption, hashtags en een foto uit je Bibliotheek.", available: true },
  { id: "email", label: "E-mail of nieuwsbrief", description: "Onderwerp, voorbeeldtekst en de inhoud van je mail.", available: true },
  { id: "copy", label: COPY_LABEL, description: COPY_HELP, available: true },
];

/**
 * What a customer can start in Content Studio. Story and Facebook use the same
 * social editor and post records as Instagram (contentType / platforms).
 */
export type CreateOption = "instagram" | "story" | "facebook" | "email" | "copy";
export const CREATE_OPTIONS: { id: CreateOption; channel: StudioChannel; label: string; description: string; query?: string }[] = [
  { id: "instagram", channel: "instagram", label: "Instagram-post", description: "Caption, hashtags en een foto uit je Bibliotheek.", query: "type=Post" },
  { id: "story", channel: "instagram", label: "Instagram-story", description: "Verticaal beeld (9:16) met korte tekst, ook voor je Facebook-story.", query: "type=Story" },
  { id: "facebook", channel: "instagram", label: "Facebook-post", description: "Tekst en foto voor je Facebook-pagina.", query: "type=Post&platform=facebook" },
  { id: "email", channel: "email", label: "E-mail of nieuwsbrief", description: "Onderwerp, voorbeeldtekst en de inhoud van je mail." },
  { id: "copy", channel: "copy", label: COPY_LABEL, description: COPY_HELP },
];

export type StudioStatus = ContentStatus;
export type StudioItem = {
  id: string;
  channel: Exclude<StudioChannel, "reel">;
  /** Instagram post, story, Facebook post, e-mail or extra text. */
  kind: ContentKind;
  campaignId?: string;
  title: string;
  preview: string;
  status: StudioStatus;
  statusLabel: string;
  updatedAt: string;
  date: string;
  href: string;
  image?: string;
};

const POST_STATUS: Record<Post["status"], [StudioStatus, string]> = {
  draft: ["draft", "Concept"],
  approved: ["approved", "Goedgekeurd"],
  scheduled: ["scheduled", "Ingepland"],
  published: ["published", "Gepubliceerd"],
  failed: ["failed", "Mislukt"],
  blocked: ["failed", "Geblokkeerd"],
  rejected: ["other", "Afgewezen"],
};
const EMAIL_STATUS: Record<EmailCampaign["status"], [StudioStatus, string]> = {
  draft: ["draft", "Concept"],
  approved: ["approved", "Goedgekeurd"],
  scheduled: ["scheduled", "Ingepland"],
  sent: ["published", "Verzonden"],
  blocked: ["failed", "Geblokkeerd"],
  rejected: ["other", "Afgewezen"],
};

const clip = (s: string, n = 140) =>
  (s || "")
    .replace(/^\s*(#{1,6}|[-*•]|\d+[.)])\s+/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);

export function studioItems(data: Pick<Workspace, "posts" | "email"> & { copies?: MarketingCopy[]; campaigns?: Campaign[] }): StudioItem[] {
  // Drafts Mafix Agent prepared in a campaign also wait for the owner's approval.
  const agent = new Set((data.campaigns || []).filter((c) => c.source === "agent").map((c) => c.id));
  const review = (r: { status: string; source?: string; campaignId?: string }) => awaitingApproval(r, !!r.campaignId && agent.has(r.campaignId));
  const posts: StudioItem[] = (data.posts || []).map((p) => {
    const missed = scheduleState(p) === "missed" || (p.status === "failed" && isMissed(p.failureReason));
    const [status, statusLabel] = missed ? (["failed", "Gemist"] as [StudioStatus, string]) : review(p) ? (["review", "Wacht op goedkeuring"] as [StudioStatus, string]) : POST_STATUS[p.status] || ["other", p.status];
    return {
      id: p.id,
      channel: "instagram",
      kind: postKind(p),
      campaignId: p.campaignId,
      title: postTitle(p),
      preview: clip(p.caption) || (p.videoMode === "Video Studio" ? "Video uit Video Studio" : ""),
      status,
      statusLabel,
      updatedAt: p.updatedAt || p.createdAt,
      date: p.date || "",
      href: "/studio/maken?post=" + encodeURIComponent(p.id),
      // A Video Studio video is not an image; the list shows the type icon instead.
      image: p.videoMode === "Video Studio" ? undefined : p.media?.[0],
    };
  });
  const mails: StudioItem[] = (data.email?.campaigns || []).map((c) => {
    const [status, statusLabel] = review(c) ? (["review", "Wacht op goedkeuring"] as [StudioStatus, string]) : c.status === "blocked" && isMissed(c.reason) ? (["failed", "Gemist"] as [StudioStatus, string]) : EMAIL_STATUS[c.status] || ["other", c.status];
    return {
      id: c.id,
      channel: "email",
      kind: "email",
      campaignId: c.campaignId,
      title: clip(c.title || c.subject, 80) || "E-mail",
      preview: clip(c.preview || c.body),
      status,
      statusLabel,
      updatedAt: c.updatedAt || c.createdAt,
      date: c.date || "",
      href: "/email?tab=assist&campaign=" + encodeURIComponent(c.id),
    };
  });
  const copies: StudioItem[] = (data.copies || []).map((c) => ({
    id: c.id,
    channel: "copy",
    kind: "copy",
    campaignId: c.campaignId,
    title: clip(c.title, 80) || "Extra tekst",
    preview: clip(c.body),
    status: c.status === "ready" ? "approved" : "draft",
    statusLabel: c.status === "ready" ? "Klaar" : "Concept",
    updatedAt: c.updatedAt || c.createdAt,
    date: "",
    href: "/studio/tekst?id=" + encodeURIComponent(c.id),
  }));
  return [...posts, ...mails, ...copies].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function studioCounts(items: StudioItem[]) {
  const n = (s: StudioStatus) => items.filter((i) => i.status === s).length;
  return { draft: n("draft"), review: n("review"), approved: n("approved"), scheduled: n("scheduled"), published: n("published"), failed: n("failed") };
}

/** Brand Hub fields that make AI drafts noticeably better. Never blocks creating. */
export function brandGaps(profile: Workspace["profile"]) {
  const gaps: { label: string; href: string }[] = [];
  if (!profile.name?.trim()) gaps.push({ label: "Bedrijfsnaam", href: "/brand-hub" });
  if (!profile.description?.trim()) gaps.push({ label: "Omschrijving van je bedrijf", href: "/brand-hub" });
  if (!profile.audience?.trim()) gaps.push({ label: "Doelgroep", href: "/brand-hub" });
  if (!profile.productList?.length && !profile.products?.trim()) gaps.push({ label: "Producten of diensten", href: "/brand-hub" });
  if (!profile.strategy?.tonePreset && !profile.voice?.trim()) gaps.push({ label: "Tone of voice", href: "/brand-hub" });
  return gaps;
}

export function copyValid(c: unknown): c is MarketingCopy {
  const v = c as MarketingCopy;
  return (
    !!v &&
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    typeof v.body === "string" &&
    v.body.length <= 20000 &&
    ["draft", "ready"].includes(v.status) &&
    COPY_KINDS.some((k) => k.id === v.kind)
  );
}

// Draft management for Content Studio ("Verder werken"). Pure helpers on the
// workspace document; the caller saves through the WorkspaceProvider (server
// checks the workspace). Only drafts can be removed: approved, scheduled and
// published content is never touched. Library media is shared and stays.
export type DraftKey = { channel: StudioItem["channel"]; id: string };
type DraftData = Pick<Workspace, "posts" | "email"> & { copies?: MarketingCopy[] };
const key = (k: DraftKey) => k.channel + ":" + k.id;

export function isDraft(data: DraftData, k: DraftKey) {
  if (k.channel === "instagram") return (data.posts || []).some((p) => p.id === k.id && p.status === "draft");
  if (k.channel === "email") return (data.email?.campaigns || []).some((c) => c.id === k.id && c.status === "draft");
  return (data.copies || []).some((c) => c.id === k.id && c.status === "draft");
}

export function removeDrafts<T extends DraftData>(data: T, keys: DraftKey[]): T {
  const drop = new Set(keys.filter((k) => isDraft(data, k)).map(key));
  return {
    ...data,
    posts: (data.posts || []).filter((p) => !drop.has("instagram:" + p.id)),
    ...(data.email ? { email: { ...data.email, campaigns: (data.email.campaigns || []).filter((c) => !drop.has("email:" + c.id)) } } : {}),
    ...(data.copies ? { copies: data.copies.filter((c) => !drop.has("copy:" + c.id)) } : {}),
  };
}

export function renameDraft<T extends DraftData>(data: T, k: DraftKey, name: string, now: string): T {
  const title = name.trim().slice(0, 120);
  if (!title) return data;
  if (k.channel === "instagram") return { ...data, posts: data.posts.map((p) => (p.id === k.id ? { ...p, title, updatedAt: now } : p)) };
  if (k.channel === "email" && data.email) return { ...data, email: { ...data.email, campaigns: data.email.campaigns.map((c) => (c.id === k.id ? { ...c, title, updatedAt: now } : c)) } };
  return { ...data, copies: (data.copies || []).map((c) => (c.id === k.id ? { ...c, title, updatedAt: now } : c)) };
}

/** Copy of any item as a new draft (never scheduled or published). */
export function duplicateDraft<T extends DraftData>(data: T, k: DraftKey, newId: string, now: string): T {
  const copyTitle = (t: string) => (t ? t + " (kopie)" : "Kopie");
  if (k.channel === "instagram") {
    const p = data.posts.find((x) => x.id === k.id);
    if (!p) return data;
    const { instagram: _i, facebook: _f, failureReason: _r, history: _h, ...rest } = p;
    void [_i, _f, _r, _h];
    const copy: Post = { ...rest, id: newId, title: copyTitle(postTitle(p)), status: "draft", date: "", createdAt: now, updatedAt: now };
    return { ...data, posts: [copy, ...data.posts] };
  }
  if (k.channel === "email" && data.email) {
    const c = data.email.campaigns.find((x) => x.id === k.id);
    if (!c) return data;
    const { delivery: _d, history: _h, ...rest } = c;
    void [_d, _h];
    const copy: EmailCampaign = { ...rest, id: newId, title: copyTitle(c.title || c.subject), status: "draft", date: "", createdAt: now, updatedAt: now };
    return { ...data, email: { ...data.email, campaigns: [copy, ...data.email.campaigns] } };
  }
  const c = (data.copies || []).find((x) => x.id === k.id);
  if (!c) return data;
  return { ...data, copies: [{ ...c, id: newId, title: copyTitle(c.title), status: "draft", createdAt: now, updatedAt: now }, ...(data.copies || [])] };
}
