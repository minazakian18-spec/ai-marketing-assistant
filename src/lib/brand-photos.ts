import type { Profile } from "./types";
import { isDataImage, isMediaRef, mediaIdOf } from "./media-ref.ts";

// Brand Hub pictures (logo, own photos, inspiration, product photos). They
// used to be text inside the workspace document; now the file is in the
// Bibliotheek and the document only keeps its reference. Old records with
// text stay valid everywhere: both forms may stand next to each other.

type Doc = Record<string, unknown>;
type BrandProfile = Pick<Partial<Profile>, "logo" | "media" | "productList" | "strategy">;
export type BrandPhoto = { src: string; label: "Logo" | "Merkfoto" };

const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Every picture of the Brand Hub, in order, each one once. */
export function brandPhotosOf(profile: unknown): BrandPhoto[] {
  const p = (profile || {}) as BrandProfile;
  const all: BrandPhoto[] = [
    { src: p.logo || "", label: "Logo" },
    ...list<string>(p.media).map((src) => ({ src, label: "Merkfoto" as const })),
    ...list<string>(p.strategy?.referenceImages).map((src) => ({ src, label: "Merkfoto" as const })),
    ...list<{ photo?: string }>(p.productList).map((x) => ({ src: x?.photo || "", label: "Merkfoto" as const })),
  ];
  const seen = new Set<string>();
  return all.filter((x) => text(x.src) && !seen.has(x.src) && (seen.add(x.src), true));
}

export const inlineBrandPhotos = (profile: unknown) => brandPhotosOf(profile).filter((p) => isDataImage(p.src));
/** Files in the Bibliotheek that the Brand Hub uses, with the location photos. */
export function brandFileIds(profile: unknown): Set<string> {
  const locations = Object.values(((profile || {}) as Partial<Profile>).locations || {}).filter(text);
  return new Set([...brandPhotosOf(profile).map((p) => p.src), ...locations].filter(isMediaRef).map((s) => mediaIdOf(s)!.toLowerCase()));
}

function swapProfile(profile: Doc, swap: (s: string) => string): Doc {
  const p = profile as BrandProfile;
  const next: BrandProfile = { ...p };
  if (text(p.logo)) next.logo = swap(p.logo);
  if (Array.isArray(p.media)) next.media = p.media.map(swap);
  if (p.strategy && Array.isArray(p.strategy.referenceImages)) next.strategy = { ...p.strategy, referenceImages: p.strategy.referenceImages.map(swap) };
  if (Array.isArray(p.productList)) next.productList = p.productList.map((x) => (text(x?.photo) ? { ...x, photo: swap(x.photo) } : x));
  return next as Doc;
}

/**
 * Text → reference, for exactly the pictures in `refs`. The same picture in a
 * post or an e-mail is replaced too: those accept both forms, and otherwise
 * the text would stay behind. Everything else in the document is untouched.
 */
export function replaceBrandPhotos(data: Doc, refs: Map<string, string>): { data: Doc; replaced: number } {
  let replaced = 0;
  const swap = (s: string) => (refs.has(s) ? (replaced++, refs.get(s)!) : s);
  const next: Doc = { ...data };
  if (data.profile) next.profile = swapProfile(data.profile as Doc, swap);
  if (Array.isArray(data.posts)) next.posts = (data.posts as Doc[]).map((p) => (Array.isArray(p?.media) ? { ...p, media: (p.media as string[]).map(swap) } : p));
  const email = data.email as Doc | undefined;
  if (email && Array.isArray(email.campaigns)) next.email = { ...email, campaigns: (email.campaigns as Doc[]).map((c) => (text(c?.hero) ? { ...c, hero: swap(c.hero) } : c)) };
  return { data: next, replaced };
}

/** Reference → text again, only in the Brand Hub (the way back). */
export function putBackBrandPhotos(data: Doc, images: Map<string, string>): { data: Doc; replaced: number } {
  let replaced = 0;
  if (!data.profile) return { data, replaced };
  const profile = swapProfile(data.profile as Doc, (s) => (images.has(s) ? (replaced++, images.get(s)!) : s));
  return { data: { ...data, profile }, replaced };
}

/** Name in the Bibliotheek: the fingerprint makes the same picture findable, and checkable on the way back. */
export const brandPhotoName = (label: BrandPhoto["label"], hash: string) => `${label} ${hash.slice(0, 16)}`;
export const brandPhotoHash = (name: string) => /^(?:Logo|Merkfoto) ([0-9a-f]{16})$/.exec(name)?.[1] || null;
