// Dashboard aanpassen: which blocks show, in which order and at which width,
// the order of the sections they belong to and the chosen key figures. A
// personal choice: signed-in users keep it on their account
// (/api/dashboard/preferences), the browser keeps a fallback copy. Unknown or
// missing entries are repaired, so a new block always appears and an old saved
// layout never breaks.
//
// `order` is one list over all sections, as it always was. Every block belongs
// to one fixed section, so an older layout keeps its order within each section
// without being rewritten. Older layouts used the block ids
// agent/overview/todos/channels/planning; those ids are kept (overview = the
// key figures, todos = "Aandacht nodig", channels = social media).

import { GOOGLE_EXTRAS } from "./google-extras.ts";

export const DASHBOARD_SECTIONS = [
  { id: "figures", label: "Kerncijfers" },
  { id: "today", label: "Vandaag" },
  { id: "results", label: "Resultaten" },
  { id: "mafix", label: "Mafix" },
] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number]["id"];

/** Order = default order. Widths: s = one of three columns, m = two, l = all. */
export const DASHBOARD_BLOCKS = [
  { id: "overview", section: "figures", label: "Kerncijfers", about: "De belangrijkste cijfers op een rij.", sizes: ["l"] },
  { id: "todos", section: "today", label: "Aandacht nodig", about: "Wat er vandaag op je wacht.", sizes: ["s", "m", "l"] },
  { id: "planning", section: "today", label: "Aankomende planning", about: "Wat er de komende 7 dagen verschijnt.", sizes: ["s", "m"] },
  { id: "inbox", section: "today", label: "Inbox", about: "Gesprekken die op je antwoord wachten.", sizes: ["s", "m"] },
  { id: "channels", section: "results", label: "Social media", about: "Volgers, posts en interacties op Instagram en Facebook.", sizes: ["s", "m"] },
  { id: "reviews", section: "results", label: "Google-reviews", about: "Je score en reviews die nog een antwoord missen.", sizes: ["s", "m"] },
  { id: "email", section: "results", label: "E-mailmarketing", about: "Verstuurde campagnes, opens en klikken.", sizes: ["s", "m", "l"] },
  { id: "search", section: "results", label: "Zoekresultaten in Google", about: "Hoe vaak je in Google te zien bent en klikken krijgt.", sizes: ["m", "l"] },
  { id: "website", section: "results", label: "Websitebezoekers", about: "Bezoekers en sessies op je website.", sizes: ["m", "l"] },
  { id: "sources", section: "results", label: "Verkeersbronnen", about: "Waar je websitebezoekers vandaan komen.", sizes: ["s", "m"] },
  { id: "pages", section: "results", label: "Meest bezochte pagina's", about: "De pagina's die het vaakst worden bekeken.", sizes: ["s", "m"] },
  { id: "ads", section: "results", label: "Google Ads", about: "Kosten, klikken en conversies van je advertenties.", sizes: ["m", "l"] },
  { id: "content", section: "mafix", label: "Content Studio", about: "Wat je hebt gemaakt, ingepland en gepubliceerd.", sizes: ["s", "m"] },
  { id: "contacts", section: "mafix", label: "Contacten", about: "Hoeveel contacten je hebt en wat erbij kwam.", sizes: ["s"] },
  { id: "agent", section: "mafix", label: "Vraag Mafix", about: "Stel Mafix meteen een vraag.", sizes: ["s", "m", "l"] },
] as const;
export type DashboardBlock = (typeof DASHBOARD_BLOCKS)[number]["id"];
export type WidgetSize = "s" | "m" | "l";

export const KPI_CARDS = [
  { id: "reach", label: "Social bereik", about: "Hoeveel mensen je Instagram-posts zagen." },
  { id: "rating", label: "Google-score", about: "Je gemiddelde score volgens Google." },
  { id: "unread", label: "Ongelezen gesprekken", about: "Gesprekken met nieuwe berichten in je Inbox." },
  { id: "published", label: "Gepubliceerde content", about: "Geplaatste posts en verstuurde e-mails." },
  { id: "campaigns", label: "Actieve campagnes", about: "Campagnes die nu lopen of klaarstaan." },
  { id: "clicks", label: "Klikken uit Google", about: "Klikken naar je website vanuit Google." },
  { id: "openrate", label: "Geopende e-mails", about: "Welk deel van je e-mails is geopend." },
  { id: "contacts", label: "Contacten", about: "Hoeveel contacten je nu hebt." },
  { id: "visitors", label: "Websitebezoekers", about: "Bezoekers op je website." },
  { id: "adspend", label: "Advertentiekosten", about: "Wat je uitgaf aan Google Ads." },
] as const;
export type KpiCard = (typeof KPI_CARDS)[number]["id"];
export const DEFAULT_KPIS: KpiCard[] = ["reach", "rating", "unread", "published"];

export type DashboardLayout = {
  order: DashboardBlock[];
  hidden: DashboardBlock[];
  /** Order of the sections; absent = the default order. */
  sections?: DashboardSection[];
  /** Only widths the user chose. */
  sizes?: Partial<Record<DashboardBlock, WidgetSize>>;
  /** Shown key figures in order; absent = the default set. */
  kpis?: KpiCard[];
};

export const DASHBOARD_LAYOUT_KEY = "mafix.dashboard.layout.v1";
const IDS = DASHBOARD_BLOCKS.map((b) => b.id) as DashboardBlock[];
const KPI_IDS = KPI_CARDS.map((k) => k.id) as KpiCard[];
const SECTION_IDS = DASHBOARD_SECTIONS.map((x) => x.id) as DashboardSection[];
/** Vraag Mafix has its own page; on the dashboard it is an optional block. */
const DEFAULT_HIDDEN: DashboardBlock[] = ["agent"];
export const DEFAULT_LAYOUT: DashboardLayout = { order: [...IDS], hidden: [...DEFAULT_HIDDEN] };

const known = (v: unknown): v is DashboardBlock => typeof v === "string" && (IDS as string[]).includes(v);
const knownKpi = (v: unknown): v is KpiCard => typeof v === "string" && (KPI_IDS as string[]).includes(v);
export const blockInfo = (id: DashboardBlock) => DASHBOARD_BLOCKS.find((b) => b.id === id)!;
// Default widths fill every row of three columns: Aandacht nodig; planning and
// Inbox; Social media and reviews; e-mail and search; Content and Contacten.
const DEFAULT_SIZES: Record<DashboardBlock, WidgetSize> = { overview: "l", todos: "l", planning: "m", inbox: "s", channels: "m", reviews: "s", email: "s", search: "m", website: "l", sources: "s", pages: "m", ads: "l", content: "m", contacts: "s", agent: "l" };
export const defaultSize = (id: DashboardBlock): WidgetSize => DEFAULT_SIZES[id];
export const sizeOf = (l: DashboardLayout, id: DashboardBlock): WidgetSize => l.sizes?.[id] ?? defaultSize(id);
export const kpisOf = (l: DashboardLayout): KpiCard[] => l.kpis ?? DEFAULT_KPIS;

// Blocks and cards that only read Google Analytics or Google Ads. While those
// are switched off (google-extras.ts) they are not shown or offered; a saved
// layout keeps its choices for when they return.
const EXTRA_BLOCKS: DashboardBlock[] = ["website", "sources", "pages", "ads"];
const EXTRA_KPIS: KpiCard[] = ["visitors", "adspend"];
export const blockOffered = (id: DashboardBlock) => GOOGLE_EXTRAS || !EXTRA_BLOCKS.includes(id);
export const kpiOffered = (id: KpiCard) => GOOGLE_EXTRAS || !EXTRA_KPIS.includes(id);
/** The KPI cards on screen, in order. */
export const shownKpis = (l: DashboardLayout): KpiCard[] => kpisOf(l).filter(kpiOffered);

// Default orders from before. Somebody who never moved a block has one of
// these and gets today's default order; any other order is a choice and stays.
const LEGACY_DEFAULT_ORDERS: DashboardBlock[][] = [
  ["agent", "overview", "todos", "channels", "planning"],
  ["overview", "website", "sources", "pages", "todos", "search", "channels", "reviews", "ads", "email", "content", "planning", "inbox", "contacts", "agent"],
];

/** A usable layout from whatever was stored (or nothing). */
export function normalizeLayout(raw: unknown): DashboardLayout {
  const r = (raw && typeof raw === "object" ? raw : {}) as { order?: unknown; hidden?: unknown; sections?: unknown; sizes?: unknown; kpis?: unknown };
  let order = [...new Set(Array.isArray(r.order) ? r.order.filter(known) : [])];
  let hidden = Array.isArray(r.hidden) ? [...new Set(r.hidden.filter(known))] : [...DEFAULT_HIDDEN];
  // The oldest layouts showed "Vraag Mafix"; it is optional and hidden now.
  // Other hidden choices stay.
  const legacy = LEGACY_DEFAULT_ORDERS.findIndex((x) => x.join() === order.join());
  if (legacy >= 0) order = [];
  if (legacy === 0) hidden = [...new Set([...hidden, ...DEFAULT_HIDDEN])];
  for (const id of IDS) if (!order.includes(id)) order.push(id);
  const out: DashboardLayout = { order, hidden };
  const sections = sectionList(Array.isArray(r.sections) ? r.sections : []);
  if (sections.join() !== SECTION_IDS.join()) out.sections = sections;
  if (r.sizes && typeof r.sizes === "object") {
    const sizes: Partial<Record<DashboardBlock, WidgetSize>> = {};
    for (const [id, size] of Object.entries(r.sizes as Record<string, unknown>))
      if (known(id) && (blockInfo(id).sizes as readonly string[]).includes(size as string)) sizes[id] = size as WidgetSize;
    if (Object.keys(sizes).length) out.sizes = sizes;
  }
  if (Array.isArray(r.kpis)) out.kpis = [...new Set(r.kpis.filter(knownKpi))];
  return out;
}

const sectionList = (raw: unknown[]): DashboardSection[] => [...new Set([...raw.filter((x): x is DashboardSection => (SECTION_IDS as unknown[]).includes(x)), ...SECTION_IDS])];
export const sectionsOf = (l: DashboardLayout): DashboardSection[] => l.sections ?? SECTION_IDS;
export const sectionInfo = (id: DashboardSection) => DASHBOARD_SECTIONS.find((x) => x.id === id)!;
export const sectionOf = (id: DashboardBlock): DashboardSection => blockInfo(id).section;
/** The visible blocks of a section, in order. */
export const blocksIn = (l: DashboardLayout, section: DashboardSection) => visibleBlocks(l).filter((id) => sectionOf(id) === section);

export function moveBlock(l: DashboardLayout, id: DashboardBlock, dir: -1 | 1): DashboardLayout {
  const target = neighbour(l.order.filter((x) => sectionOf(x) === sectionOf(id)), id, dir);
  return target ? moveBlockTo(l, id, target) : l;
}
const neighbour = <T>(list: T[], id: T, dir: -1 | 1): T | undefined => (list.includes(id) ? list[list.indexOf(id) + dir] : undefined);

/** Put block `id` on the place of `target`. Blocks stay in their own section. */
export function moveBlockTo(l: DashboardLayout, id: DashboardBlock, target: DashboardBlock): DashboardLayout {
  const from = l.order.indexOf(id);
  const to = l.order.indexOf(target);
  if (from < 0 || to < 0 || from === to || sectionOf(id) !== sectionOf(target)) return l;
  const order = [...l.order];
  order.splice(from, 1);
  order.splice(to, 0, id);
  return { ...l, order };
}
/** One place earlier or later among the blocks on screen. */
export function stepBlock(l: DashboardLayout, id: DashboardBlock, dir: -1 | 1): DashboardLayout {
  const target = neighbour(blocksIn(l, sectionOf(id)), id, dir);
  return target ? moveBlockTo(l, id, target) : l;
}

/** A whole section up or down, past the sections that have something to show. */
export function moveSection(l: DashboardLayout, id: DashboardSection, dir: -1 | 1): DashboardLayout {
  const target = neighbour(sectionsOf(l).filter((x) => x === id || blocksIn(l, x).length > 0), id, dir);
  if (!target) return l;
  const sections = [...sectionsOf(l)];
  const to = sections.indexOf(target);
  sections.splice(sections.indexOf(id), 1);
  sections.splice(to, 0, id);
  const next: DashboardLayout = { ...l, sections };
  if (sections.join() === SECTION_IDS.join()) delete next.sections;
  return next;
}

export function toggleBlock(l: DashboardLayout, id: DashboardBlock): DashboardLayout {
  return { ...l, hidden: l.hidden.includes(id) ? l.hidden.filter((x) => x !== id) : [...l.hidden, id] };
}

/** A width the user picks is kept, also when it is the usual one: then it never stretches. */
export function resizeBlock(l: DashboardLayout, id: DashboardBlock, size: WidgetSize): DashboardLayout {
  if (!(blockInfo(id).sizes as readonly string[]).includes(size)) return l;
  return { ...l, sizes: { ...l.sizes, [id]: size } };
}

const CHARTS: DashboardBlock[] = ["channels", "search"];
/**
 * How many columns each block takes so that rows are full: the last block of a
 * row takes what is left over, unless the user chose its width. In the narrow
 * grid of two columns s and m are half a row (a chart needs the whole row), and
 * every row is filled.
 */
export function spans(l: DashboardLayout, ids: DashboardBlock[], columns: 2 | 3): number[] {
  const want = ids.map((id) => (columns === 2 ? { s: 1, m: CHARTS.includes(id) ? 2 : 1, l: 2 } : { s: 1, m: 2, l: 3 })[sizeOf(l, id)]);
  let used = 0;
  want.forEach((n, i) => {
    const room = columns - used;
    if (n > room) used = 0;
    used += n;
    const next = want[i + 1];
    if (next === undefined || used + next > columns) {
      if (columns === 2 || !l.sizes?.[ids[i]]) want[i] = n + columns - used;
      used = 0;
    }
  });
  return want;
}

// ---------- KPI cards ----------
const withKpis = (l: DashboardLayout, kpis: KpiCard[]): DashboardLayout => {
  const next: DashboardLayout = { ...l };
  if (kpis.length === DEFAULT_KPIS.length && kpis.every((k, i) => k === DEFAULT_KPIS[i])) delete next.kpis;
  else next.kpis = kpis;
  return next;
};
export function toggleKpi(l: DashboardLayout, id: KpiCard): DashboardLayout {
  const list = kpisOf(l);
  return withKpis(l, list.includes(id) ? list.filter((k) => k !== id) : [...list, id]);
}
/** One place earlier or later among the key figures on screen. */
export function stepKpi(l: DashboardLayout, id: KpiCard, dir: -1 | 1): DashboardLayout {
  const target = neighbour(shownKpis(l), id, dir);
  return target ? moveKpiTo(l, id, target) : l;
}
export function moveKpiTo(l: DashboardLayout, id: KpiCard, target: KpiCard): DashboardLayout {
  const list = [...kpisOf(l)];
  const from = list.indexOf(id);
  const to = list.indexOf(target);
  if (from < 0 || to < 0 || from === to) return l;
  list.splice(from, 1);
  list.splice(to, 0, id);
  return withKpis(l, list);
}

export const visibleBlocks = (l: DashboardLayout) => l.order.filter((id) => !l.hidden.includes(id) && blockOffered(id));
export const isDefaultLayout = (l: DashboardLayout) =>
  !l.sizes && !l.kpis && !l.sections &&
  l.hidden.length === DEFAULT_LAYOUT.hidden.length && l.hidden.every((id) => DEFAULT_LAYOUT.hidden.includes(id)) &&
  l.order.every((id, i) => id === IDS[i]);
