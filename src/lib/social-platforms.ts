import type { Post } from "./types";
import { instagramCaption, publishProblems } from "./instagram-publish.ts";
import { isMediaRef } from "./media-ref.ts";

// Instagram and Facebook side by side in Social media. One post record can go
// to Instagram, Facebook or both (post.platforms). Facebook may have its own,
// longer text with links (post.facebookCaption); empty means "the same text
// as on Instagram". Browser and server use the same checks.

export type SocialPlatform = "instagram" | "facebook";
export const PLATFORM_LABEL: Record<SocialPlatform, string> = { instagram: "Instagram", facebook: "Facebook" };
/** Meta's limit for a Page post message. */
export const FACEBOOK_TEXT_LIMIT = 63206;

/** Where a post goes; older posts without platforms are Instagram posts. */
export function postPlatforms(p: Pick<Post, "platforms">): SocialPlatform[] {
  const list = (p.platforms || []).filter((x): x is SocialPlatform => x === "instagram" || x === "facebook");
  return list.length ? [...new Set(list)] : ["instagram"];
}

/** Post or Story, chosen per platform (post.formats); otherwise the post's own content type. */
export type SocialFormat = "Post" | "Story";
export function formatFor(p: Pick<Post, "contentType"> & { formats?: Post["formats"] }, platform: SocialPlatform): Post["contentType"] {
  return p.formats?.[platform] || p.contentType;
}
/** The post as it goes to one platform: its content type replaced by that platform's format. */
export function forPlatform<T extends Pick<Post, "contentType"> & { formats?: Post["formats"] }>(p: T, platform: SocialPlatform): T {
  return p.formats?.[platform] ? { ...p, contentType: p.formats[platform] } : p;
}

export const platformsLabel = (list: SocialPlatform[]) => (list.length === 2 ? "Instagram en Facebook" : PLATFORM_LABEL[list[0]]);

/** The text that is posted on Facebook: its own text, or the Instagram caption with hashtags. */
export function facebookText(p: Pick<Post, "caption" | "hashtags"> & { facebookCaption?: string }) {
  return p.facebookCaption?.trim() ? p.facebookCaption.trim() : instagramCaption(p);
}

const IMAGE = /^data:image\/(jpeg|png|webp);base64,/;

/** Problems that block publishing this post to the Facebook Page (empty = ok). */
export function facebookProblems(p: Pick<Post, "caption" | "hashtags" | "media" | "contentType"> & { facebookCaption?: string }): string[] {
  const out: string[] = [];
  const text = facebookText(p);
  const media = p.media || [];
  if (p.contentType && !["Post", "Image", "Carousel", "Story"].includes(p.contentType)) out.push(`${p.contentType} kan Mavix nog niet op Facebook plaatsen.`);
  if (p.contentType === "Story" && media.length !== 1) out.push("Een Facebook-story heeft precies één foto.");
  if (!text && !media.length) out.push("Voeg tekst of een foto toe voor Facebook.");
  if (media.length > 10) out.push("Plaats maximaal 10 foto's in één Facebook-post.");
  if (media.some((m) => !IMAGE.test(m) && !isMediaRef(m))) out.push("Gebruik JPG-, PNG- of WebP-foto's. Video's kan Mavix nog niet op Facebook plaatsen.");
  if (text.length > FACEBOOK_TEXT_LIMIT) out.push(`De Facebook-tekst is ${text.length} tekens; Facebook staat er ${FACEBOOK_TEXT_LIMIT} toe.`);
  return out;
}

/** Problems for every platform the post goes to, each prefixed with the platform when it goes to both. */
export function socialProblems(p: Pick<Post, "caption" | "hashtags" | "media" | "contentType" | "platforms"> & { facebookCaption?: string; carousel?: Post["carousel"]; formats?: Post["formats"] }): string[] {
  const list = postPlatforms(p);
  const both = list.length === 2;
  return [
    ...(list.includes("instagram") ? publishProblems(forPlatform(p, "instagram")).map((m) => (both ? "Instagram: " + m : m)) : []),
    ...(list.includes("facebook") ? facebookProblems(forPlatform(p, "facebook")).map((m) => (both ? "Facebook: " + m : m)) : []),
  ];
}

/** Validation of the Facebook fields on a stored post (workspace save). */
export function socialFieldsValid(p: { platforms?: unknown; facebookCaption?: unknown; formats?: unknown }) {
  const platforms = p.platforms === undefined || (Array.isArray(p.platforms) && p.platforms.length >= 1 && p.platforms.length <= 2 && p.platforms.every((x) => x === "instagram" || x === "facebook"));
  const text = p.facebookCaption === undefined || (typeof p.facebookCaption === "string" && p.facebookCaption.length <= FACEBOOK_TEXT_LIMIT);
  const f = p.formats as Record<string, unknown> | undefined;
  const formats = f === undefined || (!!f && typeof f === "object" && !Array.isArray(f) && Object.entries(f).every(([k, v]) => (k === "instagram" || k === "facebook") && (v === "Post" || v === "Story")));
  return platforms && text && formats;
}
