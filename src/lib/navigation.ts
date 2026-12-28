import type { ComponentType } from "react";
import { GOOGLE_EXTRAS } from "@/lib/google-extras";
import {
  Inbox,
  LayoutDashboard,
  PenLine,
  CalendarDays,
  Share2,
  Mail,
  Star,
  Megaphone,
  Search,
  Users,
  ChartNoAxesCombined,
  Palette,
  Images,
  Plug,
  Settings,
  ShieldCheck,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
};
export type NavGroup = { label?: string; items: NavItem[] };

// Four groups, in the order a business works: the daily work (no label),
// making and planning content, growth channels and measurement, and the
// business set-up that everything else draws on.
export const navigationGroups: NavGroup[] = [
  {
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/inbox", label: "Inbox", icon: Inbox },
      { href: "/contacten", label: "Contacten", icon: Users },
    ],
  },
  {
    label: "Marketing",
    items: [
      { href: "/studio", label: "Content Studio", icon: PenLine },
      { href: "/social", label: "Social media", icon: Share2 },
      { href: "/email", label: "E-mailmarketing", icon: Mail },
      { href: "/calendar", label: "Contentkalender", icon: CalendarDays },
    ],
  },
  {
    label: "Groei",
    items: [
      { href: "/reviews", label: "Reviews", icon: Star },
      ...(GOOGLE_EXTRAS ? [{ href: "/ads", label: "Google Ads", icon: Megaphone }] : []),
      { href: "/seo", label: "SEO Intelligence", icon: Search },
      { href: "/inzichten", label: "Inzichten", icon: ChartNoAxesCombined },
    ],
  },
  {
    // Not "Werkruimte": that word means the business account (team, billing).
    label: "Bedrijf",
    items: [
      { href: "/brand-hub", label: "Brand Hub", icon: Palette },
      { href: "/library", label: "Bibliotheek", icon: Images },
      { href: "/account/integraties", label: "Integraties", icon: Plug },
    ],
  },
];

export const systemNavigation: NavItem[] = [
  { href: "/account", label: "Instellingen", icon: Settings },
];

// "Beheer" only for Mafix staff: the server decides (platform_admins), the
// link stays hidden until it has confirmed. /beheer and /api/admin/* keep
// refusing everyone else on their own.
export const ADMIN_ITEM: NavItem = { href: "/beheer", label: "Beheer", icon: ShieldCheck };

const aliases: Record<string, string> = {
  "/bedrijfsprofiel": "/brand-hub",
  "/ai-content": "/social",
  "/instagram-ai": "/social",
  "/email-ai": "/email",
  "/review-ai": "/reviews",
  "/contentkalender": "/calendar",
};

export function navigationPath(path: string) {
  return aliases[path] || path;
}

// Exact match or a nested route, except that the Integraties settings page
// belongs to its own system item rather than to "Instellingen" (/account).
/** Pages that belong to a module without their own sidebar item: Video Studio is part of Content Studio. */
export const subPages: readonly (readonly [string, string, string])[] = [];

export function isActive(href: string, path: string) {
  if (subPages.some(([sub, , parent]) => parent === href && (path === sub || path.startsWith(sub + "/")))) return true;
  if (href === "/account" && path.startsWith("/account/integraties")) return false;
  return path === href || path.startsWith(href + "/");
}

/**
 * Name of the page at path, for the top bar and the browser tab: the most
 * specific matching item, so nested routes (/studio/nieuw, /seo/rapport/…)
 * keep their module name. extra = further [href, label] pairs (settings pages).
 */
export function pageLabel(path: string, extra: readonly (readonly [string, string])[] = []) {
  // extra first: on equal paths the specific settings name wins (/account).
  const all = [...extra, ...[...navigationGroups.flatMap((g) => g.items), ...systemNavigation].map((i) => [i.href, i.label] as const), ...subPages.map(([href, label]) => [href, label] as const), ["/beheer", "Beheer"] as const];
  const p = navigationPath(path);
  const match = all.filter(([href]) => p === href || p.startsWith(href + "/")).sort((a, b) => b[0].length - a[0].length)[0];
  return match?.[1] || "";
}

/** Cookie with the folded desktop sidebar ("collapsed" | "open"), read by the (app) layout so the first paint is right. */
export const SIDEBAR_COOKIE = "mafix-sidebar";
