// Dashboard aanpassen: which blocks show, in which order. A personal choice,
// so it is kept in this browser (localStorage), not in the shared workspace
// data that every team member sees. Unknown or missing blocks are repaired,
// so a new block always appears and an old saved layout never breaks.

export const DASHBOARD_BLOCKS = [
  { id: "agent", label: "Vraag Mafix" },
  { id: "overview", label: "Overzicht" },
  { id: "todos", label: "Jouw to-do's" },
  { id: "channels", label: "Per kanaal" },
  { id: "planning", label: "Aankomende planning" },
] as const;
export type DashboardBlock = (typeof DASHBOARD_BLOCKS)[number]["id"];
export type DashboardLayout = { order: DashboardBlock[]; hidden: DashboardBlock[] };

export const DASHBOARD_LAYOUT_KEY = "mafix.dashboard.layout.v1";
const IDS = DASHBOARD_BLOCKS.map((b) => b.id) as DashboardBlock[];
export const DEFAULT_LAYOUT: DashboardLayout = { order: [...IDS], hidden: [] };

const known = (v: unknown): v is DashboardBlock => typeof v === "string" && (IDS as string[]).includes(v);

/** A usable layout from whatever was stored (or nothing). */
export function normalizeLayout(raw: unknown): DashboardLayout {
  const r = (raw && typeof raw === "object" ? raw : {}) as { order?: unknown; hidden?: unknown };
  const order = [...new Set(Array.isArray(r.order) ? r.order.filter(known) : [])];
  for (const id of IDS) if (!order.includes(id)) order.push(id);
  const hidden = [...new Set(Array.isArray(r.hidden) ? r.hidden.filter(known) : [])];
  return { order, hidden };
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

export const visibleBlocks = (l: DashboardLayout) => l.order.filter((id) => !l.hidden.includes(id));
export const isDefaultLayout = (l: DashboardLayout) => !l.hidden.length && l.order.every((id, i) => id === IDS[i]);
