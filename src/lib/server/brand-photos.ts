import "server-only";
import { createHash } from "node:crypto";
import { HttpError } from "./access";
import { findImage, quotaFor, readLibraryFile, storeImage, usedBytes } from "./library";
import { mutateWorkspace, readWorkspace } from "./workspace-store";
import { brandPhotoHash, brandPhotoName, brandPhotosOf, inlineBrandPhotos, putBackBrandPhotos, replaceBrandPhotos } from "../brand-photos";
import { isMediaRef, mediaIdOf, mediaRef } from "../media-ref";

// Moves Brand Hub pictures from the workspace document to the Bibliotheek,
// and back. Order: copy, read the copy back and compare every byte, and only
// then replace the text. A failure anywhere leaves the document as it was;
// copies that were already made are found again by the next run.

const DATA = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 2 * 1024 * 1024;
const hashOf = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const asText = (b: Buffer, mime: string) => `data:${mime};base64,${b.toString("base64")}`;

export type MoveResult = { moved: number; skipped: number; full: boolean };

export async function moveBrandPhotos(ctx: { workspaceId: string; userId: string }): Promise<MoveResult> {
  const profile = (await readWorkspace(ctx.workspaceId)).profile;
  const all = inlineBrandPhotos(profile);
  const photos = all.flatMap(({ src, label }) => {
    const m = DATA.exec(src);
    if (!m) return [];
    const bytes = Buffer.from(m[2], "base64");
    // Only text that can be rebuilt letter for letter: otherwise there is no exact way back.
    if (!bytes.length || asText(bytes, m[1]) !== src) return [];
    return [{ src, mime: m[1], bytes, label, name: brandPhotoName(label, hashOf(bytes)) }];
  });
  const skipped = all.length - photos.length;
  if (!photos.length) return { moved: 0, skipped, full: false };

  // All or nothing: photos a customer already had may never push the storage over its limit.
  const known = await Promise.all(photos.map((p) => findImage(ctx.workspaceId, p.name, p.bytes.length)));
  const extra = photos.reduce((n, p, i) => n + (known[i] ? 0 : p.bytes.length), 0);
  if (extra) {
    const [used, quota] = await Promise.all([usedBytes(ctx.workspaceId), quotaFor(ctx.workspaceId)]);
    if (used + extra > quota) return { moved: 0, skipped, full: true };
  }

  const refs = new Map<string, string>();
  for (const p of photos) {
    const id = await storeImage(ctx, p.bytes, { kind: p.label === "Logo" ? "logo" : "image", mime: p.mime, exactName: p.name, album: "brand" });
    const copy = await readLibraryFile(ctx.workspaceId, id, TYPES, MAX);
    if (copy.mime !== p.mime || !copy.data.equals(p.bytes)) throw new HttpError(502, "Een foto kwam niet goed aan in de Bibliotheek. Er is niets gewijzigd. Probeer het later opnieuw.");
    refs.set(p.src, mediaRef(id));
  }
  // Replaces only what was copied and checked; a save at the same moment is retried, never overwritten.
  await mutateWorkspace(ctx.workspaceId, (data) => {
    const r = replaceBrandPhotos(data, refs);
    return { data: r.data, result: r.replaced };
  });
  return { moved: refs.size, skipped, full: false };
}

/** The text of moved pictures, checked against the fingerprint in their name. */
async function moved(workspaceId: string, profile: unknown) {
  const images = new Map<string, string>();
  for (const { src } of brandPhotosOf(profile).filter((p) => isMediaRef(p.src))) {
    try {
      const f = await readLibraryFile(workspaceId, mediaIdOf(src)!, TYPES, MAX);
      const hash = brandPhotoHash(f.name);
      // Without the fingerprint it was chosen from the Bibliotheek, not moved there.
      if (hash && hashOf(f.data).startsWith(hash)) images.set(src, asText(f.data, f.mime));
    } catch {
      // Stays a reference: nothing is lost, it is counted as "left".
    }
  }
  return images;
}

/** The way back: the same text as before the move. The files stay in the Bibliotheek. */
export async function restoreBrandPhotos(workspaceId: string): Promise<{ restored: number; left: number }> {
  const profile = (await readWorkspace(workspaceId)).profile;
  const refs = brandPhotosOf(profile).filter((p) => isMediaRef(p.src)).length;
  const images = await moved(workspaceId, profile);
  if (images.size)
    await mutateWorkspace(workspaceId, (data) => {
      const r = putBackBrandPhotos(data, images);
      return { data: r.data, result: r.replaced };
    });
  return { restored: images.size, left: refs - images.size };
}

/** For the privacy export: the download keeps the pictures themselves. */
export async function withBrandPhotos(workspaceId: string, data: Record<string, unknown>) {
  return putBackBrandPhotos(data, await moved(workspaceId, data?.profile)).data;
}
