// Dashboard aanpassen: which widgets show, in which order and at which size,
// plus the order of the key-figure (KPI) cards. A personal choice: signed-in
// users keep it on their account (/api/dashboard/preferences), the browser
// keeps a fallback copy. Unknown or missing entries are repaired, so a new
// widget always appears and an old saved layout never breaks.
//
// Older layouts used the block ids agent/overview/todos/channels/planning;
// those ids are kept (overview = the KPI row, todos = "Aandacht nodig",
// channels = social media), so saved choices carry over.

import { GOOGLE_EXTRAS } from "./google-extras.ts";

export const DASHBOARD_BLOCKS = [
  { id: "overview", label: "Kerncijfers", group: "Algemeen", sizes: ["l"] },
  { id: "website", label: "Websitebezoekers", group: "Website", sizes: ["m", "l"] },
  { id: "sources", label: "Verkeersbronnen", group: "Website", sizes: ["s", "m"] },
  { id: "pages", label: "Meest bezochte pagina's", group: "Website", sizes: ["s", "m"] },
  { id: "todos", label: "Aandacht nodig", group: "Algemeen", sizes: ["s", "m"] },
  { id: "search", label: "Zoekresultaten (SEO)", group: "Website", sizes: ["m", "l"] },
  { id: "channels", label: "Social media", group: "Kanalen", sizes: ["s", "m"] },
  { id: "reviews", label: "Google-reviews", group: "Kanalen", sizes: ["s", "m"] },
  { id: "ads", label: "Google Ads", group: "Kanalen", sizes: ["m", "l"] },
  { id: "email", label: "E-mailmarketing", group: "Kanalen", sizes: ["s", "m", "l"] },
  { id: "content", label: "Content Studio", group: "Mafix", sizes: ["s", "m"] },
  { id: "planning", label: "Aankomende planning", group: "Mafix", sizes: ["s", "m"] },
  { id: "inbox", label: "Inbox", group: "Mafix", sizes: ["s"] },
  { id: "contacts", label: "Contacten", group: "Mafix", sizes: ["s"] },
  { id: "agent", label: "Vraag Mafix", group: "Mafix", sizes: ["s", "m"] },
] as const;
export type DashboardBlock = (typeof DASHBOARD_BLOCKS)[number]["id"];
export type WidgetSize = "s" | "m" | "l";

export const KPI_CARDS = [
  { id: "visitors", label: "Websitebezoekers" },
  { id: "reach", label: "Social bereik" },
  { id: "rating", label: "Google-score" },
  { id: "unread", label: "Ongelezen gesprekken" },
  { id: "published", label: "Gepubliceerde content" },
  { id: "campaigns", label: "Actieve campagnes" },
  { id: "clicks", label: "Klikken uit Google" },
  { id: "adspend", label: "Advertentiekosten" },
  { id: "openrate", label: "Open rate e-mail" },
  { id: "contacts", label: "Contacten" },
] as const;
export type KpiCard = (typeof KPI_CARDS)[number]["id"];
export const DEFAULT_KPIS: KpiCard[] = ["visitors", "reach", "rating", "unread", "published", "campaigns"];

export type DashboardLayout = {
  order: DashboardBlock[];
  hidden: DashboardBlock[];
  /** Only sizes that differ from the widget's default. */
  sizes?: Partial<Record<DashboardBlock, WidgetSize>>;
  /** Shown KPI cards in order; absent = the default set. */
  kpis?: KpiCard[];
};

export const DASHBOARD_LAYOUT_KEY = "mafix.dashboard.layout.v1";
const IDS = DASHBOARD_BLOCKS.map((b) => b.id) as DashboardBlock[];
const KPI_IDS = KPI_CARDS.map((k) => k.id) as KpiCard[];
/** Vraag Mafix has its own page; on the dashboard it is an optional widget. */
const DEFAULT_HIDDEN: DashboardBlock[] = ["agent"];
export const DEFAULT_LAYOUT: DashboardLayout = { order: [...IDS], hidden: [...DEFAULT_HIDDEN] };

const known = (v: unknown): v is DashboardBlock => typeof v === "string" && (IDS as string[]).includes(v);
const knownKpi = (v: unknown): v is KpiCard => typeof v === "string" && (KPI_IDS as string[]).includes(v);
export const blockInfo = (id: DashboardBlock) => DASHBOARD_BLOCKS.find((b) => b.id === id)!;
// Default widths: the visitors chart sits next to the traffic-sources donut, the
// top pages next to "Aandacht nodig" (3 columns: 2 + 1).
const DEFAULT_SIZES: Partial<Record<DashboardBlock, WidgetSize>> = { website: "m", sources: "s", pages: "m", todos: "s", search: "l", channels: "s", reviews: "s", ads: "l", email: "m", content: "m", planning: "s", agent: "s" };
export const defaultSize = (id: DashboardBlock): WidgetSize => DEFAULT_SIZES[id] ?? (blockInfo(id).sizes[blockInfo(id).sizes.length > 1 ? 1 : 0] as WidgetSize);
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

/** A usable layout from whatever was stored (or nothing). */
const LEGACY_DEFAULT_ORDER: DashboardBlock[] = ["agent", "overview", "todos", "channels", "planning"];

export function normalizeLayout(raw: unknown): DashboardLayout {
  const r = (raw && typeof raw === "object" ? raw : {}) as { order?: unknown; hidden?: unknown; sizes?: unknown; kpis?: unknown };
  let order = [...new Set(Array.isArray(r.order) ? r.order.filter(known) : [])];
  let hidden = Array.isArray(r.hidden) ? [...new Set(r.hidden.filter(known))] : [...DEFAULT_HIDDEN];
  // A layout saved before the redesign in its untouched default order
  // (agent, overview, todos, channels, planning) gets the new default order;
  // "Vraag Mafix" is now optional and hidden, other hidden choices stay.
  if (order.join() === LEGACY_DEFAULT_ORDER.join()) {
    order = [];
    hidden = [...new Set([...hidden, ...DEFAULT_HIDDEN])];
  }
  for (const id of IDS) if (!order.includes(id)) order.push(id);
  const out: DashboardLayout = { order, hidden };
  if (r.sizes && typeof r.sizes === "object") {
    const sizes: Partial<Record<DashboardBlock, WidgetSize>> = {};
    for (const [id, size] of Object.entries(r.sizes as Record<string, unknown>))
      if (known(id) && (blockInfo(id).sizes as readonly string[]).includes(size as string) && size !== defaultSize(id)) sizes[id] = size as WidgetSize;
    if (Object.keys(sizes).length) out.sizes = sizes;
  }
  if (Array.isArray(r.kpis)) out.kpis = [...new Set(r.kpis.filter(knownKpi))];
  return out;
}

export function moveBlock(l: DashboardLayout, id: DashboardBlock, dir: -1 | 1): DashboardLayout {
  const i = l.order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= l.order.length) return l;
  const order = [...l.order];
  [order[i], order[j]] = [order[j], order[i]];
  return { ...l, order };
}

/** Drag and drop: put block `id` on the place of `target`. */
export function moveBlockTo(l: DashboardLayout, id: DashboardBlock, target: DashboardBlock): DashboardLayout {
  const from = l.order.indexOf(id);
  const to = l.order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return l;
  const order = [...l.order];
  order.splice(from, 1);
  order.splice(to, 0, id);
  return { ...l, order };
}

export function toggleBlock(l: DashboardLayout, id: DashboardBlock): DashboardLayout {
  return { ...l, hidden: l.hidden.includes(id) ? l.hidden.filter((x) => x !== id) : [...l.hidden, id] };
}

export function resizeBlock(l: DashboardLayout, id: DashboardBlock, size: WidgetSize): DashboardLayout {
  if (!(blockInfo(id).sizes as readonly string[]).includes(size)) return l;
  const sizes = { ...(l.sizes || {}) };
  if (size === defaultSize(id)) delete sizes[id];
  else sizes[id] = size;
  const next: DashboardLayout = { ...l };
  if (Object.keys(sizes).length) next.sizes = sizes;
  else delete next.sizes;
  return next;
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
export function moveKpi(l: DashboardLayout, id: KpiCard, dir: -1 | 1): DashboardLayout {
  const list = [...kpisOf(l)];
  const i = list.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return l;
  [list[i], list[j]] = [list[j], list[i]];
  return withKpis(l, list);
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
  !l.sizes && !l.kpis &&
  l.hidden.length === DEFAULT_LAYOUT.hidden.length && l.hidden.every((id) => DEFAULT_LAYOUT.hidden.includes(id)) &&
  l.order.every((id, i) => id === IDS[i]);
