import { ROUTE_ALL, type RoutePart } from "./content-route.ts";

// Links into Content Studio: the tabs and what a link starts with in the
// route under Maken. One table, so the page, the old /studio/nieuw links and
// the tests agree.

/** Content Studio tabs. "Notities" is part of Ideeën and keeps its own address. */
export const STUDIO_TABS = [
  { id: "maken", label: "Maken" },
  { id: "ideeen", label: "Ideeën" },
  { id: "alles", label: "Mijn content" },
] as const;
export type StudioTab = (typeof STUDIO_TABS)[number]["id"] | "notities";
/** The screen for a ?tab= value. "in-een" and "campagne" are old names of a part of Maken. */
export function studioTab(raw: string | null): StudioTab {
  return raw === "notities" || STUDIO_TABS.some((t) => t.id === raw) ? (raw as StudioTab) : "maken";
}

const KANAAL: Record<string, RoutePart[]> = {
  instagram: ["instagram"],
  story: ["instagram_story"],
  facebook: ["facebook"],
  "facebook-story": ["facebook_story"],
  email: ["email"],
  copy: ["copy"],
};
/** What a link asks for: "Alles in één keer" ticks everything, ?kanaal= one part. */
export function presetParts(tab: string | null, kanaal: string | null): RoutePart[] {
  if (tab === "in-een" || tab === "campagne") return [...ROUTE_ALL];
  return Object.hasOwn(KANAAL, kanaal || "") ? [...KANAAL[kanaal!]] : [];
}
