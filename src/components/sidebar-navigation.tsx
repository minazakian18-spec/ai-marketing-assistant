"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { isBrowserDemo } from "@/lib/demo";
import {
  isActive,
  navigationGroups,
  navigationPath,
  systemNavigation,
  type NavItem,
} from "@/lib/navigation";
import { useInboxUnread } from "@/lib/use-inbox-unread";

function Item({
  item,
  path,
  onNavigate,
  badge = 0,
}: {
  item: NavItem;
  path: string;
  onNavigate: () => void;
  badge?: number;
}) {
  const active = isActive(item.href, path);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={"nav-item" + (active ? " is-active" : "")}
      aria-current={active ? "page" : undefined}
      aria-label={item.label}
      data-label={item.label}
      onClick={onNavigate}
    >
      <Icon size={17} />
      <span>{item.label}</span>
      {badge > 0 && (
        <span className="nav-badge" aria-label={badge + " ongelezen gesprekken"}>
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
}

export function SidebarNavigation({ onNavigate }: { onNavigate: () => void }) {
  const path = navigationPath(usePathname());
  const unread = useInboxUnread();
  // Groepen in- en uitklappen (zoals hPanel); onthouden in deze browser.
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => {
    try {
      setClosed(JSON.parse(window.localStorage.getItem("mafix.nav.closed") || "[]"));
    } catch {
      /* ignore */
    }
  }, []);
  const toggle = (label: string) =>
    setClosed((c) => {
      const next = c.includes(label) ? c.filter((x) => x !== label) : [...c, label];
      try {
        window.localStorage.setItem("mafix.nav.closed", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  return (
    <nav className="side-nav" aria-label="Hoofdnavigatie">
      {navigationGroups.map((group, i) => (
        <section
          className="side-nav-group"
          aria-label={group.label || "Overzicht"}
          key={group.label || i}
        >
          {group.label && (
            <h2 className="side-nav-label">
              <button
                type="button"
                className="side-nav-toggle"
                aria-expanded={!closed.includes(group.label)}
                onClick={() => toggle(group.label!)}
              >
                {group.label}
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </h2>
          )}
          {(!group.label || !closed.includes(group.label) || group.items.some((item) => isActive(item.href, path))) && group.items.map((item) => (
            <Item
              key={item.href}
              item={item}
              path={path}
              onNavigate={onNavigate}
              badge={item.href === "/inbox" ? unread : 0}
            />
          ))}
        </section>
      ))}
    </nav>
  );
}

// "Beheer" only for Mafix staff: the server decides (platform_admins), the
// link stays hidden until it has confirmed. /beheer and /api/admin/* keep
// refusing everyone else on their own.
const ADMIN_ITEM: NavItem = { href: "/beheer", label: "Beheer", icon: ShieldCheck };
// One request per page load, shared by every sidebar instance (desktop and
// mobile) and kept across client-side navigation.
let adminCheck: Promise<boolean> | null = null;
function usePlatformAdmin() {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (isBrowserDemo()) return;
    let live = true;
    adminCheck ??= fetch("/api/admin/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { admin: false }))
      .then((d) => d.admin === true)
      .catch(() => false);
    void adminCheck.then((a) => live && setAdmin(a));
    return () => {
      live = false;
    };
  }, []);
  return admin;
}

export function SystemNavigation({ onNavigate }: { onNavigate: () => void }) {
  const path = navigationPath(usePathname());
  const admin = usePlatformAdmin();
  const items = admin ? systemNavigation.flatMap((item) => (item.href === "/account" ? [ADMIN_ITEM, item] : [item])) : systemNavigation;
  return (
    <nav className="side-nav side-nav-system" aria-label="Systeem">
      {items.map((item) => (
        <Item key={item.href} item={item} path={path} onNavigate={onNavigate} />
      ))}
    </nav>
  );
}
