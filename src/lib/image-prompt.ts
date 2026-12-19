// Prompt for AI images (OpenAI Images API). The user's brief is the subject;
// Brand Hub data is OPTIONAL context for style, identity, audience and
// colours. Nothing from Brand Hub is required: without it Mafix still makes
// a new image from the brief alone. Business photos are never required.

export type ImageFormat = "square" | "portrait" | "story";
const STORY = "Vertical 9:16 Instagram story composition, full-bleed; keep the main subject in the centre and leave calm space at the top and bottom for text and stickers.";
export type ImageMode = "generate" | "edit" | "inspire";
/** What the reference images are: the business's own photos (brand) or loose inspiration. */
export type ReferenceKind = "brand" | "inspiration";
/** One slide of a carousel: the shared visual brief keeps all slides consistent. */
export type SlideContext = { visualStyle: string; slideBrief: string; index: number; total: number; styleReference: boolean };
export type BrandStyle = {
  name?: string;
  industry?: string;
  audience?: string;
  colors?: string[];
  designStyles?: string[];
  marketingStyle?: string;
};

const HEX = /^#[0-9a-f]{6}$/i;
const clip = (s: string | undefined, n: number) => (s || "").replace(/\s+/g, " ").trim().slice(0, n);

/** Brand context worth passing to the image model (empty when nothing is filled in). */
export function brandStyleOf(profile: { name?: string; industry?: string; audience?: string; brandVoice?: { colors?: string[]; marketingStyle?: string }; strategy?: { designStyles?: string[] } } | null | undefined): BrandStyle {
  if (!profile) return {};
  return {
    name: clip(profile.name, 80) || undefined,
    industry: clip(profile.industry, 120) || undefined,
    audience: clip(profile.audience, 200) || undefined,
    colors: (profile.brandVoice?.colors || []).filter((c) => HEX.test(c)).slice(0, 4),
    designStyles: (profile.strategy?.designStyles || []).slice(0, 3),
    marketingStyle: clip(profile.brandVoice?.marketingStyle, 160) || undefined,
  };
}

export function buildImagePrompt(o: { brief: string; mode: ImageMode; format: ImageFormat; brand?: BrandStyle; slide?: SlideContext; references?: number; referenceKind?: ReferenceKind; location?: string; productContext?: string }): string {
  const b = o.brand || {};
  const lines: string[] = [];
  if (o.slide) {
    lines.push(`Slide ${o.slide.index} of ${o.slide.total} of one Instagram carousel. Shared visual style for every slide: ${clip(o.slide.visualStyle, 600)}.`);
    lines.push(`This slide shows: ${clip(o.slide.slideBrief, 600)}.`);
    if (o.slide.styleReference) lines.push("The last input image is an earlier slide of this carousel: match its lighting, colour grade, photographic style and mood exactly so the slides belong together, but show this slide's own subject.");
  }
  if (o.location) {
    // Shot on location: the first input image is the real place of this business.
    lines.push(`Create a professional marketing photograph for this business's Instagram, shot on location at "${clip(o.location, 80)}" of their own venue: ${clip(o.brief, 800)}.`);
    lines.push(
      "The FIRST input image is a real photo of this exact location. Keep the venue exactly as it is: same architecture, walls, floor, furniture, materials, colours, windows, lighting fixtures and signage style. Do not invent another venue, do not change the interior design and do not add a different style of furniture. Place the subject of the brief naturally in this real scene, at a sensible spot, in correct scale and perspective, as if a professional photographer shot it there.",
    );
    if ((o.references || 0) > 0) lines.push("The other input images show this business's real products: show the products exactly as they look there (same recipe, shape, toppings, plating, packaging).");
    lines.push("Make it creative and appealing like a top agency would: a strong hero subject, beautiful light that fits the venue, a refined colour grade, shallow depth of field where it helps, realistic textures and reflections. No people's faces, no copied text or watermarks.");
    lines.push(o.format === "story" ? STORY : o.format === "portrait" ? "Vertical 4:5 composition, important content inside the frame." : "Square composition with a clear focal point.");
  } else if (o.mode === "inspire" && o.referenceKind === "brand") {
    // Branded content: the references ARE this business. The result must show
    // its real products and place, never a generic look-alike.
    lines.push(`Create a NEW professional marketing photograph for this business's Instagram: ${clip(o.brief, 800)}.`);
    lines.push(
      `The ${o.references && o.references > 1 ? "reference photos are" : "reference photo is"} of this exact business: its real products, dishes, packaging, interior, materials and colours. Show THE SAME products and setting as they really look in the references (same recipe, shape, toppings, plating, packaging, furniture, signage style). Do not invent other products, another venue, another cuisine or a generic stock-photo version. You may change the camera angle, composition, lighting, styling and props so it looks like a top-agency shoot.`,
    );
    lines.push("No people's faces from the references; no copied text or watermarks.");
    lines.push(o.format === "story" ? STORY : o.format === "portrait" ? "Vertical 4:5 composition, important content inside the frame." : "Square composition with a clear focal point.");
    lines.push("Crisp detail, realistic textures, appetising and true to life, refined colour grade.");
  } else if (o.mode === "inspire") {
    lines.push(`Create a NEW, original professional photograph for Instagram: ${clip(o.brief, 800)}.`);
    lines.push(
      `Use the ${o.references && o.references > 1 ? "reference images" : "reference image"} only as visual inspiration for composition, lighting, colour palette, photographic style, mood, camera angle and styling. Do not reproduce them: no copied people, objects, logos, text, watermarks, brand marks or distinctive designs from the references.`,
    );
    lines.push(o.format === "story" ? STORY : o.format === "portrait" ? "Vertical 4:5 composition, important content inside the frame." : "Square composition with a clear focal point.");
    lines.push("Crisp detail, realistic textures, refined colour grade, like a top marketing agency shot it.");
  } else if (o.mode === "edit") {
    lines.push(`Edit this photo for an Instagram marketing post: ${clip(o.brief, 800)}.`);
    lines.push("Keep the main subject, products and setting recognisable and realistic; only change what the instruction asks for. Finish it like a professional retoucher: natural colours, clean light, crisp detail.");
  } else {
    lines.push(`Professional commercial photograph for an Instagram campaign, as produced by a top marketing agency: ${clip(o.brief, 800)}.`);
    lines.push(
      o.format === "story"
        ? STORY
        : o.format === "portrait"
        ? "Vertical composition; keep the main subject and everything important inside the central 4:5 area, because the top and bottom will be cropped."
        : "Square composition with a clear focal point and balanced negative space.",
    );
    lines.push(
      "Art direction: one clear hero subject, styled with care; soft directional key light with gentle shadows; shallow depth of field; true-to-life colours with a refined, cohesive colour grade; crisp detail and realistic textures; clean, uncluttered background that supports the subject. Authentic and appetising, never artificial, plastic or over-saturated. Shot on a full-frame camera with a high-quality lens.",
    );
  }
  // Optional brand context: guides the look, never a hard requirement.
  const style: string[] = [];
  if (b.industry) style.push(`for a ${b.industry}${b.name ? ` called "${b.name}"` : ""}`);
  if (b.audience) style.push(`appealing to ${b.audience}`);
  if (b.designStyles?.length) style.push(`visual style: ${b.designStyles.join(", ").toLowerCase()}`);
  if (b.marketingStyle) style.push(`mood: ${b.marketingStyle}`);
  if (b.colors?.length) style.push(`use ${b.colors.join(", ")} as subtle accent colours in props or background`);
  if (style.length) lines.push("Brand context (optional, use as visual direction): " + style.join("; ") + ".");
  if (o.productContext) lines.push("Verified product details from this business, relevant to the brief: " + clip(o.productContext, 400) + ". Use only these details; do not invent features or claims.");
  lines.push("No text, letters, words, prices, logos, watermarks or brand names in the image. No recognisable real people or celebrities.");
  return lines.join(" ");
}
