"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Clapperboard } from "lucide-react";
import { BrandIcon, type Brand } from "@/components/brand-icon";
import { useSetPageTitle } from "@/components/mobile/page-title";
import { ADMIN_ITEM, navigationGroups, navigationPath, systemNavigation, type NavItem } from "@/lib/navigation";

// The one page frame of the logged-in app. Every page in the menu renders
// <PageLayout>: the same width, gutters and distance from the top bar, and
// the same header (module icon, title, one-line subtitle, actions on the
// right). Styles: "Page layout" in app-theme.css.

// Channel modules show the official logo(s); every other module its menu icon.
const MODULE_LOGOS: Record<string, Brand[]> = {
  "/social": ["instagram", "facebook"],
  "/email": ["gmail"],
  "/reviews": ["google_reviews"],
  "/ads": ["google_ads"],
};
const EXTRA_MODULES: NavItem[] = [
  ADMIN_ITEM,
  { href: "/media", label: "Video Studio", icon: Clapperboard },
];

/** The menu item a path belongs to: the most specific match. */
export function moduleFor(path: string): NavItem | undefined {
  const p = navigationPath(path);
  return [...navigationGroups.flatMap((g) => g.items), ...systemNavigation, ...EXTRA_MODULES]
    .filter((i) => p === i.href || p.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

function ModuleIcon() {
  const item = moduleFor(usePathname());
  if (!item) return null;
  const logos = MODULE_LOGOS[item.href];
  const Icon = item.icon;
  return (
    <span className={"page-header-icon" + (logos && logos.length > 1 ? " is-pair" : "")} aria-hidden="true">
      {logos ? logos.map((b) => <BrandIcon key={b} brand={b} size={logos.length > 1 ? 18 : 22} />) : <Icon size={20} />}
    </span>
  );
}

type Back = { href: string; label: string };

export function PageHeader({ title, subtitle, actions, back, icon, mobileTitle }: { title: string; mobileTitle?: string; subtitle?: ReactNode; actions?: ReactNode; back?: Back; icon?: ReactNode }) {
  useSetPageTitle(mobileTitle ?? title, back);
  return (
    <header className={"page-header" + (actions ? "" : " has-no-actions")}>
      {icon ?? <ModuleIcon />}
      <div className="page-header-text">
        {back && (
          <Link href={back.href} className="page-header-back">
            <ArrowLeft size={14} aria-hidden="true" /> {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {subtitle && <p className="page-header-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}

/** Only the title for the phone's top bar, without a header on the page. */
function PageTitle({ title }: { title: string }) {
  useSetPageTitle(title);
  return null;
}

/**
 * fill: tools that use the full height below the header (Inbox, Agent,
 * Contentkalender). className goes on the body under the header: the
 * module's own inner layout (grid, gaps). It never changes the width, the
 * gutters or the header.
 *
 * edge: a tool that takes the whole room beside the menu, from edge to edge
 * (Inbox). It has no page header: it shows its own <h1> in its own first bar,
 * the phone shows the title in the top bar.
 */
export function PageLayout({
  title,
  mobileTitle,
  subtitle,
  actions,
  back,
  icon,
  fill = false,
  edge = false,
  className = "",
  children,
}: {
  title: string;
  /** Shorter title for the top bar on a phone. */
  mobileTitle?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Sub-pages (a step inside a module): a small link back above the title. */
  back?: Back;
  /** Eigen icoon in de kop in plaats van het module-icoon (bijv. bedrijfslogo). */
  icon?: ReactNode;
  fill?: boolean;
  edge?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={"page-layout" + (fill ? " is-fill" : "") + (edge ? " is-edge" : "")}>
      {edge ? <PageTitle title={mobileTitle ?? title} /> : <PageHeader title={title} mobileTitle={mobileTitle} subtitle={subtitle} actions={actions} back={back} icon={icon} />}
      <div className={"page-body" + (className ? " " + className : "")}>{children}</div>
    </div>
  );
}

/** Title of one settings page inside the settings frame (below the page header). */
export function SubpageHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <header className="page-subheader">
      <h2>{title}</h2>
      {subtitle && <p>{subtitle}</p>}
    </header>
  );
}
