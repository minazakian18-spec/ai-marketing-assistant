"use client";
import { apiFetch, lastAnswer } from "@/lib/api-cache";
import { memo, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { isBrowserDemo } from "@/lib/demo";
import {
  ADMIN_ITEM,
  isActive,
  navigationGroups,
  systemNavigation,
  type NavItem,
} from "@/lib/navigation";
import { useInboxUnread } from "@/lib/use-inbox-unread";
import { useMenuLink, useMenuPath } from "@/components/menu-speed";

// Only the item left and the item chosen draw again on a click.
const Item = memo(function Item({
  item,
  active,
  onNavigate,
  badge = 0,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  badge?: number;
}) {
  const Icon = item.icon;
  const quick = useMenuLink(item.href);
  return (
    <Link
      {...quick}
      href={item.href}
      className={"nav-item" + (active ? " is-active" : "")}
      aria-current={active ? "page" : undefined}
      aria-label={item.label + (badge > 0 ? ` ${badge > 99 ? "99+" : badge} ongelezen gesprekken` : "")}
      data-label={item.label}
      onClick={onNavigate}
    >
      <Icon size={17} />
      <span>{item.label}</span>{" "}
      {badge > 0 && (
        <span className="nav-badge">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </Link>
  );
});

export function SidebarNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const path = useMenuPath();
  const unread = useInboxUnread();
  // Groepen in- en uitklappen; onthouden in deze browser.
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
              active={isActive(item.href, path)}
              onNavigate={onNavigate}
              badge={item.href === "/inbox" ? unread : 0}
            />
          ))}
        </section>
      ))}
    </nav>
  );
}

// One request per page load, shared by every sidebar instance (sidebar and
// "Meer" on a phone) and kept across client-side navigation.
let adminCheck: Promise<boolean> | null = null;
export function usePlatformAdmin() {
  // Known from before: "Meer" on a phone is complete at once.
  const [admin, setAdmin] = useState(() => lastAnswer<{ admin?: boolean }>("/api/admin/me")?.admin === true);
  useEffect(() => {
    if (isBrowserDemo()) return;
    let live = true;
    adminCheck ??= apiFetch("/api/admin/me")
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

export function SystemNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const path = useMenuPath();
  const admin = usePlatformAdmin();
  const items = admin ? systemNavigation.flatMap((item) => (item.href === "/account" ? [ADMIN_ITEM, item] : [item])) : systemNavigation;
  return (
    <nav className="side-nav side-nav-system" aria-label="Systeem">
      {items.map((item) => (
        <Item key={item.href} item={item} active={isActive(item.href, path)} onNavigate={onNavigate} />
      ))}
    </nav>
  );
}
