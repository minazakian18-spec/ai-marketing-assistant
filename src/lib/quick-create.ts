// Snel maken in Content Studio: platform first, then the type. One table, so
// the page, the old /studio/nieuw links and the tests agree.

export type QuickPlatform = "instagram" | "facebook" | "email" | "copy";
export const QUICK_PLATFORMS: { id: QuickPlatform; label: string; types: { id: string; label: string; hint: string }[] }[] = [
  {
    id: "instagram",
    label: "Instagram",
    types: [
      { id: "post", label: "Post", hint: "Foto of carrousel met tekst" },
      { id: "story", label: "Story", hint: "Staande foto, 24 uur zichtbaar" },
    ],
  },
  {
    id: "facebook",
    label: "Facebook",
    types: [
      { id: "post", label: "Post", hint: "Tekst en foto op je pagina" },
      { id: "story", label: "Story", hint: "Staande foto, 24 uur zichtbaar" },
    ],
  },
  { id: "email", label: "E-mail", types: [{ id: "newsletter", label: "Nieuwsbrief", hint: "Onderwerp, tekst en een knop" }] },
  { id: "copy", label: "Andere tekst", types: [{ id: "text", label: "Tekst", hint: "Website, advertentie of flyer" }] },
];

/** Old "kanaal" values (/studio/nieuw?kanaal=…) as platform + type. */
export function quickPreset(kanaal: string | null): { platform: QuickPlatform; type: string } | null {
  switch (kanaal) {
    case "instagram":
      return { platform: "instagram", type: "post" };
    case "story":
      return { platform: "instagram", type: "story" };
    case "facebook":
      return { platform: "facebook", type: "post" };
    case "facebook-story":
      return { platform: "facebook", type: "story" };
    case "email":
      return { platform: "email", type: "newsletter" };
    case "copy":
      return { platform: "copy", type: "text" };
    default:
      return null;
  }
}

/** Where the chosen platform and type are made. */
export function quickCreateHref(platform: QuickPlatform, type: string, o: { brief: string; start: "ai" | "manual"; kind?: string }) {
  const q = new URLSearchParams({ brief: o.brief, start: o.start });
  if (platform === "email") return "/email?tab=assist&" + q;
  if (platform === "copy") return "/studio/tekst?" + q + "&kind=" + encodeURIComponent(o.kind || "website");
  q.set("type", type === "story" ? "Story" : "Post");
  if (platform === "facebook") q.set("platform", "facebook");
  return "/studio/maken?" + q;
}

/** Content Studio tabs, in working order. "video" is its own page (/media). */
export const STUDIO_TABS = [
  { id: "maken", label: "Snel maken" },
  { id: "in-een", label: "Alles in één keer" },
  { id: "ideeen", label: "Ideeën" },
  { id: "video", label: "Video Studio" },
  { id: "alles", label: "Alle content" },
  { id: "notities", label: "Notities" },
] as const;
export type StudioTab = (typeof STUDIO_TABS)[number]["id"];
/** The tab for a ?tab= value; "campagne" is the old name of "Alles in één keer". */
export function studioTab(raw: string | null): StudioTab {
  if (raw === "campagne") return "in-een";
  return STUDIO_TABS.some((t) => t.id === raw && t.id !== "video") ? (raw as StudioTab) : "maken";
}
