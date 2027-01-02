import { buildCampaignRecords, withVersion, type Campaign, type CampaignDraftInput } from "./campaigns.ts";
import { ROUTE_PARTS, isSocial, isStory, photoFor, routeBrief, routeTitle, type RoutePart, type RouteState, type RouteTexts } from "./content-route.ts";
import { defaultEmail, type EmailCampaign } from "./email-model.ts";
import type { MarketingCopy } from "./studio";
import type { Post, Workspace } from "./types";

// Storage of the route in Content Studio. Nothing gets a store of its own:
// the steps are kept on the campaign (campaign.route), every part is a normal
// post, e-mail or text with that campaignId. So the calendar, E-mail and
// "Mijn content" show them without knowing about the route.

type WS = Pick<Workspace, "posts" | "email" | "copies" | "campaigns" | "profile">;
export type RouteDraft = { id: string; route: RouteState; texts: RouteTexts; moments: Partial<Record<RoutePart, string>> };
export type WriteOptions = {
  /** Parts whose text, photo or moment changed; others are left alone. */
  parts?: RoutePart[];
  /** New status per part (only from step 5, after the customer's choice). */
  status?: Partial<Record<RoutePart, "draft" | "approved" | "scheduled">>;
  /** Final image per part: a story with its text on the photo. */
  media?: Partial<Record<RoutePart, string>>;
  /** Parts that got a new version from Mafix: the previous text goes to the history. */
  version?: RoutePart[];
  now?: Date;
  newId?: () => string;
};
/** Already out in the world: never changed or removed by the route. */
const gone = (s: string) => s === "published" || s === "sent";

/** The record of one part, wherever it lives. */
export function partRecord(ws: WS, route: Pick<RouteState, "items">, part: RoutePart): Post | EmailCampaign | MarketingCopy | undefined {
  const id = route.items[part];
  if (!id) return undefined;
  if (part === "email") return ws.email?.campaigns.find((c) => c.id === id);
  if (part === "copy") return (ws.copies || []).find((c) => c.id === id);
  return ws.posts.find((p) => p.id === id);
}
export const partLocked = (ws: WS, route: Pick<RouteState, "items">, part: RoutePart) => gone(partRecord(ws, route, part)?.status || "");

function draftInput(d: RouteDraft, part: RoutePart): CampaignDraftInput {
  const t = d.texts;
  return {
    title: routeTitle(d.route),
    goal: routeBrief(d.route),
    [part]: part === "instagram" ? { ...t.instagram!, visual_brief: "" } : isStory(part) ? { ...t[part]!, visual_brief: "" } : t[part],
  } as CampaignDraftInput;
}

/** Saves the route and its parts into a workspace (new arrays; input untouched). Returns the route with the record ids. */
export function writeRoute<T extends WS>(ws: T, d: RouteDraft, o: WriteOptions = {}): { ws: T; route: RouteState } {
  const now = o.now || new Date();
  const iso = now.toISOString();
  const newId = o.newId || (() => crypto.randomUUID());
  const items = { ...d.route.items };
  let posts = ws.posts || [];
  let mails = ws.email?.campaigns || [];
  let copies = ws.copies || [];
  const drop = (id: string) => {
    posts = posts.filter((p) => p.id !== id || p.status !== "draft");
    mails = mails.filter((m) => m.id !== id || m.status !== "draft");
    copies = copies.filter((c) => c.id !== id || c.status !== "draft");
  };

  for (const part of ROUTE_PARTS) {
    const known = partRecord({ ...ws, posts, copies, email: ws.email && { ...ws.email, campaigns: mails } }, { items }, part);
    if (!d.route.parts.includes(part)) {
      // Unticked again in step 1: its draft goes too, never something planned or placed.
      if (known?.status === "draft") {
        drop(known.id);
        delete items[part];
      }
      continue;
    }
    const text = d.texts[part];
    if (!text || (known && gone(known.status))) continue;
    if (known && !o.parts?.includes(part) && !o.status?.[part]) continue;
    const date = d.moments[part] ?? (known && "date" in known ? known.date : "");
    const media = o.media?.[part] || photoFor(d.route, part);
    const status = o.status?.[part] || "draft";
    const old = o.version?.includes(part);

    if (part === "email") {
      const change: Partial<EmailCampaign> = { ...d.texts.email!, title: (d.texts.email!.subject || routeTitle(d.route)).slice(0, 120), hero: media, date, status, updatedAt: iso };
      if (known) mails = mails.map((m) => (m.id !== known.id ? m : old ? withVersion(m, { subject: m.subject, preview: m.preview, body: m.body }, change, iso) : { ...m, ...change }));
      else {
        const made = buildCampaignRecords(draftInput(d, part), { source: "studio", profile: ws.profile || {}, now, id: newId }).email!;
        mails = [{ ...made, ...change, campaignId: d.id }, ...mails];
        items.email = made.id;
      }
    } else if (part === "copy") {
      const change: Partial<MarketingCopy> = { ...d.texts.copy!, title: (d.texts.copy!.title || routeTitle(d.route)).slice(0, 120), status: status === "draft" ? "draft" : "ready", updatedAt: iso };
      if (known) copies = copies.map((c) => (c.id !== known.id ? c : old ? withVersion(c, { title: c.title, body: c.body }, change, iso) : { ...c, ...change }));
      else {
        const made = buildCampaignRecords(draftInput(d, part), { source: "studio", profile: {}, now, id: newId }).copy!;
        copies = [{ ...made, ...change, campaignId: d.id }, ...copies];
        items.copy = made.id;
      }
    } else if (isSocial(part)) {
      const caption = isStory(part) ? d.texts[part]!.text : (text as { caption: string }).caption;
      const hashtags = part === "instagram" ? d.texts.instagram!.hashtags : "";
      const change: Partial<Post> = { title: routeTitle(d.route), caption, hashtags, media: media ? [media] : [], date, status, updatedAt: iso };
      if (known) posts = posts.map((p) => (p.id !== known.id ? p : old ? withVersion(p, { caption: p.caption, hashtags: p.hashtags }, change, iso) : { ...p, ...change }));
      else {
        const r = buildCampaignRecords(draftInput(d, part), { source: "studio", profile: {}, now, id: newId });
        const made = (r.post || r.facebook || r.instagramStory || r.facebookStory)!;
        posts = [{ ...made, ...change, campaignId: d.id }, ...posts];
        items[part] = made.id;
      }
    }
  }

  const route: RouteState = { ...d.route, items };
  const before = (ws.campaigns || []).find((c) => c.id === d.id);
  const campaign: Campaign = {
    source: "studio",
    createdAt: iso,
    ...before,
    id: d.id,
    title: routeTitle(route),
    goal: routeBrief(route),
    route,
    updatedAt: iso,
  };
  const others = (ws.campaigns || []).filter((c) => c.id !== d.id);
  return {
    route,
    ws: { ...ws, posts, copies, email: mails.length || ws.email ? { settings: ws.email?.settings || structuredClone(defaultEmail), campaigns: mails } : ws.email, campaigns: [campaign, ...others] },
  };
}

/** The route of a campaign, with the texts as they are now on its records. */
export function readRoute(ws: WS, id: string): RouteDraft | null {
  const c = (ws.campaigns || []).find((x) => x.id === id);
  if (!c?.route) return null;
  const texts: RouteTexts = {};
  const moments: RouteDraft["moments"] = {};
  for (const part of c.route.parts) {
    const r = partRecord(ws, c.route, part);
    if (!r) continue;
    if ("date" in r && r.date) moments[part] = r.date;
    if (part === "email") {
      const m = r as EmailCampaign;
      texts.email = { subject: m.subject, preview: m.preview, body: m.body, cta: m.cta };
    } else if (part === "copy") {
      const m = r as MarketingCopy;
      texts.copy = { title: m.title, body: m.body };
    } else {
      const p = r as Post;
      if (part === "instagram") texts.instagram = { caption: p.caption, hashtags: p.hashtags };
      else if (part === "facebook") texts.facebook = { caption: p.caption };
      else texts[part as "instagram_story" | "facebook_story"] = { text: p.caption };
    }
  }
  // A part that was removed elsewhere is made again when the customer asks for it.
  const items = Object.fromEntries(Object.entries(c.route.items).filter(([p]) => partRecord(ws, c.route!, p as RoutePart))) as RouteState["items"];
  return { id, route: { ...c.route, items }, texts, moments };
}

/** Unfinished routes, newest first ("Verder waar je was"). */
export const openRoutes = (ws: Pick<WS, "campaigns">) => (ws.campaigns || []).filter((c) => c.route && !c.route.done).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));

/** The style chosen last time, to start with. */
export const lastStyle = (ws: Pick<WS, "campaigns">) => [...(ws.campaigns || [])].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).find((c) => c.route?.style)?.route?.style;

/** Removes an unfinished route with its drafts. Planned or placed items stay, without the link. */
export function removeRoute<T extends WS>(ws: T, id: string): T {
  const keep = <I extends { campaignId?: string; status: string }>(list: I[]) => list.filter((i) => i.campaignId !== id || i.status !== "draft").map((i) => (i.campaignId === id ? { ...i, campaignId: undefined } : i));
  return {
    ...ws,
    campaigns: (ws.campaigns || []).filter((c) => c.id !== id),
    posts: keep(ws.posts || []),
    copies: ws.copies && keep(ws.copies),
    email: ws.email && { ...ws.email, campaigns: keep(ws.email.campaigns) },
  };
}
