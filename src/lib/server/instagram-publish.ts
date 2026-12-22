import "server-only";
import { BusyError, CheckFirstError } from "./attempt";
import { notify } from "./notify";
import { randomUUID } from "node:crypto";
import { adminClient } from "./supabase";
import { HttpError } from "./access";
import { graph, igGraph, metaConfigured, metaConnection } from "./meta";
import { mutateWorkspace, readWorkspace } from "./workspace-store";
import { requireAccess } from "./workspace-access";
import { instagramCaption, publishProblems } from "../instagram-publish";
import { facebookProblems, facebookText, forPlatform, platformsLabel, postPlatforms, type SocialPlatform } from "../social-platforms";
import { facebookApproved, facebookCapability, facebookPublishTarget } from "./facebook-page";
import { mediaIdOf } from "../media-ref";
import { readImage } from "./library";
import type { Post } from "../types";

// Instagram publishing through Meta's official Content Publishing API.
//
//   1. create a media container per photo (carousel: one per item, then a
//      CAROUSEL container), using a short-lived signed URL of a temporary
//      JPEG copy in Mafix storage (Meta downloads the image from that URL);
//   2. wait until the container is FINISHED;
//   3. media_publish, then read the permalink.
//
// Required permission on the connection: instagram_content_publish (Facebook
// Login for Business) or instagram_business_content_publish (Business Login
// for Instagram). Without it Mafix refuses and says so; it never pretends a
// post was published. A post only becomes "published" after Instagram
// returned a media id. Each post can be published once (database claim).

export const PUBLISH_SCOPES = ["instagram_content_publish", "instagram_business_content_publish"];
const BUCKET = "library";
const db = () => adminClient();

export type PublishCapability = { ready: boolean; code: "ready" | "not_configured" | "not_connected" | "reconnect" | "permission_missing" | "disabled"; message: string; account?: string };

/** Whether this workspace can really publish to Instagram right now. */
export async function publishCapability(workspaceId: string): Promise<PublishCapability> {
  if (process.env.INSTAGRAM_PUBLISHING === "off") return { ready: false, code: "disabled", message: "Publiceren naar Instagram is tijdelijk uitgeschakeld door Mafix." };
  if (!metaConfigured("instagram")) return { ready: false, code: "not_configured", message: "Instagram-koppelingen zijn in Mafix nog niet ingericht." };
  const { data: c } = await db().from("integration_connections").select("status,scopes,display_name,provider_account_id").eq("workspace_id", workspaceId).eq("provider", "instagram").maybeSingle();
  if (!c || c.status === "disconnected") return { ready: false, code: "not_connected", message: "Koppel eerst je Instagram-account." };
  if (c.status !== "connected" || !c.provider_account_id) return { ready: false, code: "reconnect", message: "Koppel Instagram opnieuw of kies je account." };
  const scopes = (c.scopes || []) as string[];
  if (!scopes.some((s) => PUBLISH_SCOPES.includes(s)))
    return {
      ready: false,
      code: "permission_missing",
      account: c.display_name || undefined,
      message: "Je Instagram-koppeling heeft nog geen toestemming om te publiceren. Dit vraagt een extra Meta-toestemming (instagram_content_publish, met pages_read_engagement) die Meta eerst moet goedkeuren; daarna koppel je Instagram opnieuw.",
    };
  return { ready: true, code: "ready", message: "Klaar om te publiceren.", account: c.display_name || undefined };
}

type Graph = { base: string; host: (path: string) => string; headers: Record<string, string> };

async function call(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(20000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw metaPublishError(r.status, data?.error);
  return data as Record<string, unknown>;
}

/** Dutch, user-safe messages for publishing errors (details only in logs). */
export function metaPublishError(status: number, e: { code?: number; error_subcode?: number; message?: string } | undefined) {
  const code = e?.code,
    sub = e?.error_subcode;
  console.error(JSON.stringify({ event: "instagram_publish_error", status, code: code ?? null, sub: sub ?? null }));
  if (code === 190 || status === 401) return Object.assign(new HttpError(409, "De Instagram-koppeling is verlopen. Koppel Instagram opnieuw."), { connection: "reconnect_required" });
  if (code === 10 || code === 200 || code === 3) return new HttpError(403, "Meta staat Mafix (nog) niet toe om op dit account te publiceren.");
  if (sub === 2207042 || code === 9) return new HttpError(429, "Instagram staat maximaal 100 publicaties per 24 uur toe. Probeer het later opnieuw.");
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) return new HttpError(429, "Instagram is even druk. Probeer het over een paar minuten opnieuw.");
  if (code === 36003 || sub === 2207009) return new HttpError(400, "Instagram accepteert deze beeldverhouding niet. Gebruik een foto tussen 4:5 (staand) en 1,91:1 (liggend).");
  if (code === 9004 || sub === 2207052) return new HttpError(400, "Instagram kon de foto niet ophalen. Probeer het opnieuw.");
  if (status >= 500) return new HttpError(503, "Instagram is tijdelijk niet bereikbaar. Er is niets gepubliceerd.");
  return new HttpError(400, "Instagram heeft deze publicatie geweigerd. Er is niets gepubliceerd.");
}

/** JPEG bytes for Instagram (PNG/WebP are converted when the image library is available). */
async function toJpeg(workspaceId: string, src: string, story = false, anyRatio = false): Promise<Buffer> {
  let m: string[] | null = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(src);
  let bytes: Buffer;
  const ref = mediaIdOf(src);
  if (ref) {
    // Bibliotheek image of this workspace (private storage).
    const file = await readImage(workspaceId, ref);
    bytes = file.data;
    m = ["", file.mime.split("/")[1], ""];
  } else {
    if (!m) throw new HttpError(400, "Gebruik JPG-, PNG- of WebP-foto's.");
    bytes = Buffer.from(m[2], "base64");
  }
  type Sharp = (b: Buffer) => { metadata(): Promise<{ width?: number; height?: number }>; jpeg(o: { quality: number }): { toBuffer(): Promise<Buffer> } };
  // sharp ships with Next.js for image optimisation; without it only JPEG is accepted.
  const sharp = await import("sharp").then((m) => m.default as unknown as Sharp).catch(() => null as Sharp | null);
  if (!sharp) {
    if (m[1] !== "jpeg") throw new HttpError(400, "Instagram accepteert alleen JPG-foto's. Gebruik een JPG-bestand.");
    return bytes;
  }
  const img = sharp(bytes);
  const { width = 0, height = 0 } = await img.metadata().catch(() => {
    throw new HttpError(400, "Deze foto kon niet worden gelezen. Kies een andere foto.");
  });
  const ratio = height ? width / height : 0;
  // Stories are vertical (9:16 is ideal); feed posts must be between 4:5 and 1.91:1.
  // Facebook accepts any aspect ratio; Instagram's limits only apply to Instagram.
  if (anyRatio || (story && ratio && ratio <= 1.91 + 0.01)) return m[1] === "jpeg" ? bytes : img.jpeg({ quality: 90 }).toBuffer();
  if (!ratio || ratio < 0.8 - 0.01 || ratio > 1.91 + 0.01) throw new HttpError(400, "Instagram accepteert deze beeldverhouding niet. Gebruik een foto tussen 4:5 (staand) en 1,91:1 (liggend).");
  return m[1] === "jpeg" ? bytes : img.jpeg({ quality: 90 }).toBuffer();
}

async function waitFinished(g: Graph, container: string) {
  for (let i = 0; i < 15; i++) {
    const d = await call(g.host("/" + container + "?fields=status_code"), { headers: g.headers });
    if (d.status_code === "FINISHED") return;
    if (d.status_code === "ERROR" || d.status_code === "EXPIRED") throw new HttpError(400, "Instagram kon de foto niet verwerken. Er is niets gepubliceerd.");
    await new Promise((r) => setTimeout(r, Number(process.env.INSTAGRAM_POLL_MS ?? 2000)));
  }
  throw new HttpError(504, "Instagram had te lang nodig om de foto te verwerken. Er is niets gepubliceerd; probeer het opnieuw.");
}

/** Publishes the photos and caption; returns Instagram's media id and permalink. */
class UnconfirmedPublication extends HttpError {
  constructor() {
    super(502, "De provider bevestigde de publicatie niet. Controleer het kanaal voordat je opnieuw publiceert.");
  }
}

async function finalPublish(url: string, init: RequestInit) {
  try {
    return await call(url, init);
  } catch (e) {
    if (!(e instanceof HttpError) || e.status >= 500) throw new UnconfirmedPublication();
    throw e;
  }
}

async function publishToInstagram(workspaceId: string, post: Post) {
  const { creds, c } = await metaConnection(workspaceId, "instagram");
  const viaFacebook = (c.metadata as { authMode?: string } | null)?.authMode === "facebook";
  const host = viaFacebook ? graph : igGraph;
  const g: Graph = { base: host("/" + c.provider_account_id), host, headers: { Authorization: "Bearer " + creds.access_token, "Content-Type": "application/json" } };
  const uploaded: string[] = [];
  const story = post.contentType === "Story";
  // Video from Video & Voice: Mafix does not publish video (Reels) yet.
  if (post.videoMode === "Video Studio") throw new HttpError(400, "Mafix plaatst video nog niet zelf. Download de video uit de Bibliotheek en plaats hem zelf; er is niets gepubliceerd.");
  try {
    const urls: string[] = [];
    for (const m of post.media || []) {
      const path = `instagram-publish/${workspaceId}/${randomUUID()}.jpg`;
      const { error } = await db().storage.from(BUCKET).upload(path, await toJpeg(workspaceId, m, story), { contentType: "image/jpeg", upsert: false });
      if (error) throw new HttpError(503, "De foto kon niet worden klaargezet voor Instagram.");
      uploaded.push(path);
      const { data, error: signError } = await db().storage.from(BUCKET).createSignedUrl(path, 3600);
      if (signError || !data?.signedUrl) throw new HttpError(503, "De foto kon niet worden klaargezet voor Instagram.");
      urls.push(data.signedUrl);
    }
    const caption = instagramCaption(post);
    let container: string;
    if (story) {
      // Instagram stories take one image and no caption.
      container = String((await call(g.base + "/media", { method: "POST", headers: g.headers, body: JSON.stringify({ image_url: urls[0], media_type: "STORIES" }) })).id);
    } else if (urls.length === 1) {
      container = String((await call(g.base + "/media", { method: "POST", headers: g.headers, body: JSON.stringify({ image_url: urls[0], caption }) })).id);
    } else {
      const children: string[] = [];
      for (const url of urls) {
        const child = String((await call(g.base + "/media", { method: "POST", headers: g.headers, body: JSON.stringify({ image_url: url, is_carousel_item: true }) })).id);
        await waitFinished(g, child);
        children.push(child);
      }
      container = String((await call(g.base + "/media", { method: "POST", headers: g.headers, body: JSON.stringify({ media_type: "CAROUSEL", children: children.join(","), caption }) })).id);
    }
    await waitFinished(g, container);
    const mediaId = String((await finalPublish(g.base + "/media_publish", { method: "POST", headers: g.headers, body: JSON.stringify({ creation_id: container }) })).id || "");
    if (!/^\d{1,40}$/.test(mediaId)) throw new UnconfirmedPublication();
    const link = await call(host("/" + mediaId + "?fields=permalink"), { headers: g.headers }).catch(() => ({}) as Record<string, unknown>);
    const permalink = typeof link.permalink === "string" && link.permalink.startsWith("https://www.instagram.com/") ? link.permalink : undefined;
    return { mediaId, permalink };
  } catch (e) {
    const connection = (e as { connection?: string }).connection;
    if (connection) await db().from("integration_connections").update({ status: connection }).eq("id", c.id);
    throw e;
  } finally {
    if (uploaded.length) await db().storage.from(BUCKET).remove(uploaded).catch(() => {});
  }
}

/** Meta error on a Facebook Page call, in Dutch; permission errors before App Review are "waiting", not a failure. */
function facebookError(e: unknown) {
  if (e instanceof UnconfirmedPublication) return e;
  if (!(e instanceof HttpError)) return e;
  if (e.status === 403) return new HttpError(403, facebookApproved() ? "Meta staat Mafix niet toe om op deze Facebook-pagina te plaatsen. Controleer of je beheerder van de pagina bent en koppel de pagina opnieuw." : "Wacht op goedkeuring van Meta: Mafix mag nog niet op Facebook-pagina's plaatsen. Er is niets gepubliceerd.");
  return new HttpError(e.status, e.message.replace(/Instagram/g, "Facebook"));
}

/**
 * Publishes the photos and the Facebook text to the customer's Facebook Page:
 * the Page chosen at "Koppel je Facebook-pagina", or else the Page behind the
 * Instagram connection (Instagram via Facebook Login). Needs pages_manage_posts
 * (with pages_read_engagement and pages_show_list).
 */
async function publishToFacebook(workspaceId: string, post: Post) {
  const own = await facebookPublishTarget(workspaceId);
  let pageId = own?.pageId || "";
  let token = own?.token || "";
  if (!own) {
    const { creds, c } = await metaConnection(workspaceId, "instagram").catch(() => {
      throw new HttpError(409, "Koppel eerst je Facebook-pagina bij Integraties.");
    });
    const meta = (c.metadata || {}) as { authMode?: string; pageId?: string };
    pageId = String(meta.pageId || (creds as { page_id?: string }).page_id || "");
    token = creds.access_token;
    if (meta.authMode !== "facebook" || !/^\d{1,30}$/.test(pageId)) throw new HttpError(409, "Koppel eerst je Facebook-pagina bij Integraties.");
  }
  try {
    return await postToPage(workspaceId, post, pageId, token);
  } catch (e) {
    const connection = (e as { connection?: string })?.connection;
    if (connection && own) await db().from("integration_connections").update({ status: connection }).eq("id", own.connectionId);
    throw facebookError(e);
  }
}

async function postToPage(workspaceId: string, post: Post, pageId: string, token: string) {
  const creds = { access_token: token };
  const headers = { Authorization: "Bearer " + creds.access_token, "Content-Type": "application/json" };
  const uploaded: string[] = [];
  try {
    const urls: string[] = [];
    for (const m of post.media || []) {
      const path = `facebook-publish/${workspaceId}/${randomUUID()}.jpg`;
      const { error } = await db().storage.from(BUCKET).upload(path, await toJpeg(workspaceId, m, post.contentType === "Story", true), { contentType: "image/jpeg", upsert: false });
      if (error) throw new HttpError(503, "De foto kon niet worden klaargezet voor Facebook.");
      uploaded.push(path);
      const { data } = await db().storage.from(BUCKET).createSignedUrl(path, 3600);
      if (!data?.signedUrl) throw new HttpError(503, "De foto kon niet worden klaargezet voor Facebook.");
      urls.push(data.signedUrl);
    }
    const message = facebookText(post);
    let id: string;
    if (post.contentType === "Story") {
      // Page photo story: upload the photo unpublished, then post it as a story.
      if (!urls.length) throw new HttpError(400, "Een story heeft een foto nodig.");
      const photoId = String((await call(graph("/" + pageId + "/photos"), { method: "POST", headers, body: JSON.stringify({ url: urls[0], published: false }) })).id || "");
      const d = await finalPublish(graph("/" + pageId + "/photo_stories"), { method: "POST", headers, body: JSON.stringify({ photo_id: photoId }) });
      id = String(d.post_id || d.id || "");
      if (!/^[\d_]{1,80}$/.test(id)) throw new UnconfirmedPublication();
      return { postId: id, permalink: "https://www.facebook.com/" + pageId };
    } else if (urls.length <= 1) {
      const d = urls.length
        ? await finalPublish(graph("/" + pageId + "/photos"), { method: "POST", headers, body: JSON.stringify({ url: urls[0], caption: message }) })
        : await finalPublish(graph("/" + pageId + "/feed"), { method: "POST", headers, body: JSON.stringify({ message }) });
      id = String(d.post_id || d.id || "");
    } else {
      // Several photos: upload them unpublished, then one post with all of them.
      const media: { media_fbid: string }[] = [];
      for (const url of urls) media.push({ media_fbid: String((await call(graph("/" + pageId + "/photos"), { method: "POST", headers, body: JSON.stringify({ url, published: false }) })).id) });
      id = String((await finalPublish(graph("/" + pageId + "/feed"), { method: "POST", headers, body: JSON.stringify({ message, attached_media: media }) })).id || "");
    }
    if (!/^[\d_]{1,80}$/.test(id)) throw new UnconfirmedPublication();
    return { postId: id, permalink: "https://www.facebook.com/" + id };
  } finally {
    if (uploaded.length) await db().storage.from(BUCKET).remove(uploaded).catch(() => {});
  }
}

/** A claim older than this without result was interrupted (Meta calls take seconds). */
const STALE_MS = 15 * 60 * 1000;

export type PlatformOutcome = { status: "published" | "failed" | "already"; error?: string };
export type PublishResult = {
  /** "partial": at least one platform worked and at least one did not (see results). */
  status: "published" | "partial";
  mediaId: string;
  permalink?: string;
  repeated: boolean;
  results: Partial<Record<SocialPlatform, PlatformOutcome>>;
};

/**
 * Claim key per platform in instagram_publications (unique per workspace and
 * key while publishing/published): Instagram, and every claim made before
 * this change, use the post id; Facebook its own key. So each platform is
 * published at most once, and a failed Facebook part can be retried without
 * posting to Instagram again. Post ids never contain ":".
 */
export const claimKey = (postId: string, platform: SocialPlatform) => (platform === "facebook" ? postId.slice(0, 77) + ":fb" : postId);

const PLATFORM_NAME: Record<SocialPlatform, string> = { instagram: "Instagram", facebook: "Facebook" };

/**
 * Publishes one approved or scheduled Mafix post to each chosen platform, at
 * most once per platform. Every platform gets its own result: when Instagram
 * works and Facebook fails, the post is not marked fully published.
 * `trigger` is "manual" (a user clicked Publish) or "automation" (scheduler,
 * only with an explicit automation permission, see automation.ts).
 */
export async function publishPost(o: { workspaceId: string; userId: string | null; trigger: "manual" | "automation"; platforms?: ("instagram" | "facebook")[] }, postId: string): Promise<PublishResult> {
  if (!/^[\w-]{1,80}$/.test(postId)) throw new HttpError(404, "Deze post bestaat niet.");
  await requireAccess(o.workspaceId);
  const ws = await readWorkspace(o.workspaceId);
  const post = ((ws.posts || []) as Post[]).find((p) => p.id === postId);
  if (!post) throw new HttpError(404, "Deze post bestaat niet.");
  // Instagram, Facebook or both: the choice made now, else the post's own.
  const targets: SocialPlatform[] = o.platforms?.length ? [...new Set(o.platforms)] : postPlatforms(post);

  const { data: rows, error: readError } = await db().from("instagram_publications").select("id,post_id,status,media_id,permalink,updated_at").eq("workspace_id", o.workspaceId).in("post_id", [...new Set(targets.map((t) => claimKey(postId, t)))]).in("status", ["publishing", "published"]);
  if (readError) throw new HttpError(503, "Mafix kan de publicatiestatus niet controleren.");
  const rowOf = (t: SocialPlatform) => (rows || []).find((r) => r.post_id === claimKey(postId, t));
  // Done: recorded on the post, or a published claim whose record write failed.
  const done = (t: SocialPlatform) => (t === "instagram" ? !!post.instagram?.mediaId || (rowOf(t)?.status === "published" && !post.facebook?.postId) : !!post.facebook?.postId || rowOf(t)?.status === "published");
  const pending = targets.filter((t) => !done(t));
  if (!pending.length) {
    // It is online, but recording that on the post failed at the time.
    if (post.status === "scheduled") {
      const online = (t: SocialPlatform) => ({ id: String(rowOf(t)?.media_id || ""), permalink: (rowOf(t)?.permalink as string) || undefined, publishedAt: String(rowOf(t)?.updated_at || new Date().toISOString()) });
      const ig = !post.instagram?.mediaId && targets.includes("instagram") && rowOf("instagram") ? online("instagram") : null;
      const fb = !post.facebook?.postId && targets.includes("facebook") && rowOf("facebook") ? online("facebook") : null;
      await mutateWorkspace(o.workspaceId, (data) => ({
        data: { ...data, posts: ((data.posts || []) as Post[]).map((p) => (p.id === postId && p.status === "scheduled" ? { ...p, status: "published" as const, failureReason: undefined, ...(ig ? { instagram: { mediaId: ig.id, permalink: ig.permalink, publishedAt: ig.publishedAt } } : {}), ...(fb ? { facebook: { postId: fb.id, permalink: fb.permalink, publishedAt: fb.publishedAt } } : {}) } : p)) },
        result: null,
      }));
    }
    const results = Object.fromEntries(targets.map((t) => [t, { status: "already" as const }]));
    return { status: "published", mediaId: post.instagram?.mediaId || post.facebook?.postId || String(rowOf(targets[0])?.media_id || ""), permalink: post.instagram?.permalink || post.facebook?.permalink, repeated: true, results };
  }
  for (const t of pending) {
    const r = rowOf(t);
    if (r?.status !== "publishing") continue;
    if (Date.now() - Date.parse(r.updated_at as string) < STALE_MS) throw new BusyError("Deze post wordt al gepubliceerd.");
    // Interrupted (restart, time-out): Mafix cannot know whether the platform
    // received it. Release the claim with a warning instead of publishing
    // again on its own; the user checks and decides.
    const message = `Het publiceren op ${PLATFORM_NAME[t]} is onderbroken. Controleer op ${PLATFORM_NAME[t]} of de post er al staat voordat je opnieuw publiceert.`;
    if (o.trigger === "automation") throw new CheckFirstError(message);
    await db().from("instagram_publications").update({ status: "failed", error: message, updated_at: new Date().toISOString() }).eq("id", r.id).eq("status", "publishing");
    await mutateWorkspace(o.workspaceId, (data) => ({ data: { ...data, posts: ((data.posts || []) as Post[]).map((p) => (p.id === postId ? { ...p, failureReason: message } : p)) }, result: null })).catch(() => null);
    console.error(JSON.stringify({ event: "instagram_publish_interrupted", platform: t }));
    throw new HttpError(409, message);
  }

  if (pending.includes("instagram")) {
    const cap = await publishCapability(o.workspaceId);
    if (!cap.ready) throw new HttpError(409, cap.message);
  }
  if (pending.includes("facebook")) {
    const cap = await facebookCapability(o.workspaceId);
    if (!cap.ready) throw new HttpError(409, cap.message);
  }
  // Approved or scheduled; "published" only for a platform still open after an earlier partial publication.
  const partialBefore = targets.some(done);
  if (post.status !== "approved" && post.status !== "scheduled" && !(post.status === "published" && partialBefore)) throw new HttpError(409, "Keur de post eerst goed. Alleen goedgekeurde of ingeplande posts kunnen worden gepubliceerd.");
  const problems = [...(pending.includes("instagram") ? publishProblems(forPlatform(post, "instagram")) : []), ...(pending.includes("facebook") ? facebookProblems(forPlatform(post, "facebook")) : [])];
  if (problems.length) throw new HttpError(400, problems[0]);

  // Claim every pending platform before calling Meta.
  const claims: Partial<Record<SocialPlatform, string>> = {};
  for (const t of pending) {
    const { data: claim, error: claimError } = await db()
      .from("instagram_publications")
      .insert({ workspace_id: o.workspaceId, post_id: claimKey(postId, t), status: "publishing", trigger: o.trigger, created_by: o.userId, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .select("id")
      .single();
    if (claimError || !claim) {
      const ids = Object.values(claims);
      if (ids.length) await db().from("instagram_publications").update({ status: "failed", error: "Niet gestart.", updated_at: new Date().toISOString() }).in("id", ids);
      if (claimError?.code === "23505") throw new BusyError("Deze post wordt al gepubliceerd.");
      throw new HttpError(503, "Publiceren is in Mafix nog niet ingericht. Probeer het later opnieuw.");
    }
    claims[t] = claim.id;
  }
  console.info(JSON.stringify({ event: "instagram_publish_started", trigger: o.trigger, platforms: pending }));

  // Instagram first, then Facebook; one failing does not undo or repeat the other.
  const results: Partial<Record<SocialPlatform, PlatformOutcome>> = Object.fromEntries(targets.filter(done).map((t) => [t, { status: "already" as const }]));
  let ig: { mediaId: string; permalink?: string } | null = null;
  let fb: { postId: string; permalink?: string } | null = null;
  for (const t of pending) {
    const now = new Date().toISOString();
    try {
      if (t === "instagram") ig = await publishToInstagram(o.workspaceId, forPlatform(post, "instagram"));
      else fb = await publishToFacebook(o.workspaceId, forPlatform(post, "facebook"));
      const id = t === "instagram" ? ig!.mediaId : fb!.postId;
      await db().from("instagram_publications").update({ status: "published", media_id: id, permalink: (t === "instagram" ? ig?.permalink : fb?.permalink) || null, updated_at: now }).eq("id", claims[t]!);
      results[t] = { status: "published" };
    } catch (e) {
      const message = e instanceof HttpError ? e.message : `${PLATFORM_NAME[t]} gaf een fout.`;
      await db().from("instagram_publications").update({ ...(e instanceof UnconfirmedPublication ? {} : { status: "failed" }), error: message.slice(0, 300), updated_at: now }).eq("id", claims[t]!);
      results[t] = { status: "failed", error: message };
    }
  }

  const failed = pending.filter((t) => results[t]?.status === "failed");
  const worked = pending.filter((t) => results[t]?.status === "published");
  const now = new Date().toISOString();
  const failureText = failed.map((t) => `${PLATFORM_NAME[t]}: ${results[t]!.error}`).join(" ");
  if (!worked.length) {
    // Nothing was published this time.
    const message = failed.length === 1 ? results[failed[0]]!.error! : "Publiceren is niet gelukt. " + failureText;
    await mutateWorkspace(o.workspaceId, (data) => ({
      data: { ...data, posts: ((data.posts || []) as Post[]).map((p) => (p.id === postId ? { ...p, failureReason: message, publishResults: { ...(p.publishResults || {}), ...Object.fromEntries(failed.map((t) => [t, { status: "failed", error: results[t]!.error, at: now }])) } } : p)) },
      result: null,
    })).catch(() => {});
    // The scheduler tries again later and reports once, when it stops trying.
    if (o.trigger === "manual") await notify({ workspaceId: o.workspaceId, event: "content_failed", title: "Publiceren mislukt", body: message, link: "/social", entity: { type: "post", id: postId } });
    throw new HttpError(502, message);
  }

  const allDone = targets.every((t) => done(t) || results[t]?.status === "published");
  // A scheduled post with an open platform becomes "approved": the scheduler
  // does not retry a failing platform on its own; the user decides.
  const nextStatus: Post["status"] = allDone ? "published" : post.status === "scheduled" ? "approved" : post.status;
  const partialText = allDone ? undefined : `Geplaatst op ${worked.map((t) => PLATFORM_NAME[t]).join(" en ")}, niet op ${failed.map((t) => PLATFORM_NAME[t]).join(" en ")}. ${failureText}`.trim();
  await mutateWorkspace(o.workspaceId, (data) => ({
    data: {
      ...data,
      posts: ((data.posts || []) as Post[]).map((p) =>
        p.id === postId
          ? {
              ...p,
              status: nextStatus,
              failureReason: partialText,
              updatedAt: now,
              publishResults: { ...(p.publishResults || {}), ...Object.fromEntries(pending.map((t) => [t, results[t]!.status === "published" ? { status: "published", at: now } : { status: "failed", error: results[t]!.error, at: now }])) },
              ...(ig ? { instagram: { mediaId: ig.mediaId, permalink: ig.permalink, publishedAt: now } } : {}),
              ...(fb ? { facebook: { ...fb, publishedAt: now } } : {}),
            }
          : p,
      ),
    },
    result: null,
  })).catch((e) => console.error(JSON.stringify({ event: "instagram_publish_record_failed", code: (e as HttpError).status || "error" })));
  console.info(JSON.stringify({ event: "instagram_published", trigger: o.trigger, platforms: worked, failed }));
  await notify({ workspaceId: o.workspaceId, event: allDone ? "content_published" : "content_failed", title: allDone ? "Post geplaatst" : "Deels geplaatst", body: (partialText || "Je post staat online op " + platformsLabel(targets) + ".") + " " + (post.title || post.prompt || "").slice(0, 120), link: "/social", entity: { type: "post", id: postId } });
  return { status: allDone ? "published" : "partial", mediaId: ig?.mediaId || fb?.postId || "", permalink: ig?.permalink || fb?.permalink, repeated: false, results };
}

/** Latest publish attempts (for status screens). */
export async function recentPublications(workspaceId: string, limit = 20) {
  const { data, error } = await db().from("instagram_publications").select("post_id,status,trigger,permalink,error,created_at,updated_at").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(limit);
  if (error) return [];
  return data || [];
}
