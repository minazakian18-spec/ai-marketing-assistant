import { isBrowserDemo } from "./demo";
import { mediaRef } from "./media-ref";
import { isLight, loadImage, wrap } from "./carousel-download";
import type { RouteStyle } from "./content-route";

// A story shows no caption on Instagram or Facebook: its text has to be part
// of the picture. This draws the photo (9:16) with the text in the chosen
// style, in the browser and without AI. The preview and the final image come
// from the same drawing, so the customer sees exactly what goes out.

const W = 1080;
const H = 1920;
// Instagram and Facebook lay their own bars over the top and the bottom.
const SAFE_TOP = 260;
const SAFE_BOTTOM = 360;
const PAD = 84;

type Story = { photo?: string; text: string; style: RouteStyle; accent: string };

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
/** The largest size at which the text fits in `max` lines. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number, font: (px: number) => string, from: number, max: number) {
  for (let px = from; ; px -= 6) {
    ctx.font = font(px);
    const lines = wrap(ctx, text, width);
    if ((lines.length <= max && lines.every((l) => ctx.measureText(l).width <= width)) || px <= 40) return { px, lines: lines.slice(0, max + 2) };
  }
}

/** Always the same pieces, so the preview and the placed picture are equal. */
function confetti(ctx: CanvasRenderingContext2D, accent: string) {
  const colors = ["#ffd45e", "#ffffff", "#ff8fa3", accent, "#7fd8be"];
  for (let i = 0; i < 46; i++) {
    const x = (i * 397 + 83) % W;
    const y = SAFE_TOP * 0.9 + ((i * 613) % Math.round(H * 0.42));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i * 47 * Math.PI) / 180);
    ctx.fillStyle = colors[i % colors.length];
    if (i % 3) box(ctx, -15, -7, 30, 14, 4);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

async function draw(s: Story, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("De story kon niet worden gemaakt.");
  ctx.scale(scale, scale);
  if (s.photo) {
    const img = await loadImage(s.photo);
    const k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    ctx.drawImage(img, (W - img.naturalWidth * k) / 2, (H - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, s.accent);
    g.addColorStop(1, "#1d1030");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // A price stays on one line: "€ 14,50" never breaks after the euro sign.
  const text = s.text.trim().replace(/€\s+(?=\d)/g, "€\u00a0");
  if (text) {
    await document.fonts.ready;
    const sans = getComputedStyle(document.body).fontFamily || "sans-serif";
    ctx.textBaseline = "alphabetic";
    if (s.style === "aanbieding") {
      const inner = W - PAD * 2 - 120;
      const { px, lines } = fit(ctx, text, inner, (n) => `800 ${n}px ${sans}`, 112, 4);
      const line = px * 1.14;
      const h = lines.length * line + 120;
      const y = H - SAFE_BOTTOM - h;
      ctx.fillStyle = s.accent;
      box(ctx, PAD, y, W - PAD * 2, h, 44);
      ctx.fillStyle = isLight(s.accent) ? "#1d1e20" : "#ffffff";
      lines.forEach((l, i) => ctx.fillText(l, PAD + 60, y + 60 + line * i + px * 0.9));
    } else if (s.style === "persoonlijk") {
      const inner = W - PAD * 2 - 112;
      const { px, lines } = fit(ctx, text, inner, (n) => `600 ${n}px ${sans}`, 76, 5);
      const line = px * 1.28;
      const wide = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 112;
      const h = lines.length * line + 92;
      const y = H - SAFE_BOTTOM - h;
      ctx.fillStyle = "#ffffff";
      box(ctx, PAD, y, wide, h, 48);
      ctx.beginPath();
      ctx.moveTo(PAD + 70, y + h - 4);
      ctx.lineTo(PAD + 70, y + h + 48);
      ctx.lineTo(PAD + 136, y + h - 4);
      ctx.fill();
      ctx.fillStyle = "#1d1e20";
      lines.forEach((l, i) => ctx.fillText(l, PAD + 56, y + 46 + line * i + px * 0.95));
    } else if (s.style === "strak") {
      // A white area over the full width, a short line in the brand colour, tight letters.
      const { px, lines } = fit(ctx, text, W - PAD * 2, (n) => `700 ${n}px ${sans}`, 92, 4);
      const line = px * 1.14;
      const y = H - SAFE_BOTTOM - lines.length * line - 118;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, y, W, H - y);
      ctx.fillStyle = s.accent;
      ctx.fillRect(PAD, y + 62, 96, 10);
      ctx.fillStyle = "#1d1e20";
      lines.forEach((l, i) => ctx.fillText(l, PAD, y + 112 + line * i + px * 0.9));
    } else if (s.style === "feestelijk") {
      const g = ctx.createLinearGradient(0, H * 0.4, 0, H);
      g.addColorStop(0, "rgba(29,16,48,0)");
      g.addColorStop(0.6, "rgba(29,16,48,0.72)");
      g.addColorStop(1, "rgba(29,16,48,0.9)");
      ctx.fillStyle = g;
      ctx.fillRect(0, H * 0.4, W, H * 0.6);
      confetti(ctx, s.accent);
      const { px, lines } = fit(ctx, text, W - PAD * 2, (n) => `800 ${n}px ${sans}`, 120, 4);
      const line = px * 1.1;
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      const y = H - SAFE_BOTTOM - lines.length * line;
      lines.forEach((l, i) => ctx.fillText(l, W / 2, y + line * i + px * 0.9));
      ctx.textAlign = "left";
    } else if (s.style === "tip") {
      // A card at the top, so the photo below shows what it is about.
      const top = SAFE_TOP + 30;
      const inner = W - PAD * 2 - 120;
      const { px, lines } = fit(ctx, text, inner, (n) => `700 ${n}px ${sans}`, 82, 5);
      const line = px * 1.2;
      ctx.fillStyle = "#ffffff";
      box(ctx, PAD, top, W - PAD * 2, lines.length * line + 190, 44);
      ctx.fillStyle = s.accent;
      box(ctx, PAD + 60, top + 52, 150, 74, 37);
      ctx.fillStyle = isLight(s.accent) ? "#1d1e20" : "#ffffff";
      ctx.font = `800 42px ${sans}`;
      ctx.textAlign = "center";
      ctx.fillText("Tip", PAD + 135, top + 104);
      ctx.textAlign = "left";
      ctx.font = `700 ${px}px ${sans}`;
      ctx.fillStyle = "#1d1e20";
      lines.forEach((l, i) => ctx.fillText(l, PAD + 60, top + 142 + line * i + px * 0.95));
    } else {
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, "rgba(12,6,20,0)");
      g.addColorStop(1, "rgba(12,6,20,0.78)");
      ctx.fillStyle = g;
      ctx.fillRect(0, H * 0.45, W, H * 0.55);
      const { px, lines } = fit(ctx, text, W - PAD * 2, (n) => `400 ${n}px Georgia, "Times New Roman", serif`, 112, 4);
      const line = px * 1.16;
      ctx.fillStyle = "#ffffff";
      const y = Math.max(SAFE_TOP, H - SAFE_BOTTOM - lines.length * line);
      lines.forEach((l, i) => ctx.fillText(l, PAD, y + line * i + px * 0.9));
    }
  }
  return canvas;
}

/** A small version for on the screen. */
export async function storyPreview(s: Story) {
  return (await draw(s, 0.5)).toDataURL("image/jpeg", 0.85);
}
/** The picture that is placed, stored in the Bibliotheek. */
export async function storyFinal(s: Story) {
  const canvas = await draw(s, 1);
  if (isBrowserDemo()) return canvas.toDataURL("image/jpeg", 0.8);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  if (!blob) throw new Error("De story kon niet worden gemaakt.");
  return uploadImage(blob, "story.jpg");
}

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX = 8 * 1024 * 1024;
/** Stores a photo in the Bibliotheek and returns its reference. Large photos (most phones) are made smaller first. */
export async function uploadImage(file: Blob, name = "foto.jpg"): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error("Gebruik een JPG-, PNG- of WebP-foto.");
  const demo = isBrowserDemo();
  let blob = file;
  if (file.size > MAX || demo) {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url).catch(() => {
        throw new Error("Deze foto kon niet worden gelezen. Kies een andere foto.");
      });
      const k = Math.min(1, (demo ? 1080 : 2400) / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * k);
      canvas.height = Math.round(img.naturalHeight * k);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (demo) return canvas.toDataURL("image/jpeg", 0.82);
      blob = (await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9))) || file;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const form = new FormData();
  form.append("files", new File([blob], name, { type: blob.type }));
  form.append("kind", "image");
  const r = await fetch("/api/library/files", { method: "POST", body: form });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ids?.[0]) throw new Error(d.error || "De foto kon niet worden opgeslagen.");
  return mediaRef(d.ids[0] as string);
}
/** A photo as it may be stored on a post: pictures inside the page (Brand Hub) go to the Bibliotheek first. */
export async function storedImage(src: string) {
  return src.startsWith("data:") && !isBrowserDemo() ? uploadImage(await (await fetch(src)).blob()) : src;
}
