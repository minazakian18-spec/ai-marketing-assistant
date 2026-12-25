import { brandPhotoName, type BrandPhoto } from "./brand-photos";
import { isBrowserDemo } from "./demo";
import { isDataImage, mediaRef } from "./media-ref";

/**
 * New Brand Hub pictures go straight to the Bibliotheek; the Brand Hub keeps
 * the reference. If that does not work (storage full or not reachable) the
 * picture stays in the workspace, as before, so adding one never fails on it.
 */
export async function storeBrandPhotos(images: string[], label: BrandPhoto["label"] = "Merkfoto"): Promise<string[]> {
  if (isBrowserDemo() || !images.length || !images.every(isDataImage)) return images;
  try {
    const form = new FormData();
    for (const src of images) {
      const blob = await (await fetch(src)).blob();
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join("");
      form.append("files", new File([blob], `${brandPhotoName(label, hash)}.${blob.type.split("/")[1]}`, { type: blob.type }));
    }
    form.append("kind", label === "Logo" ? "logo" : "image");
    const r = await fetch("/api/library/files", { method: "POST", body: form });
    const d = (await r.json().catch(() => ({}))) as { ids?: string[] };
    return r.ok && d.ids?.length === images.length ? d.ids.map(mediaRef) : images;
  } catch {
    return images;
  }
}
