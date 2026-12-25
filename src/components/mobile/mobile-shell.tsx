"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { memo, Suspense, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { ArrowLeft, Building2, Ellipsis, Inbox, LayoutDashboard, LogOut, PenLine, ReceiptText, Search, Star, X } from "lucide-react";
import { accountLinks } from "@/components/account/account-nav";
import { CreditsLink } from "@/components/account/credits-link";
import { ThemeSwatches } from "@/components/account/theme-picker";
import { MafixBlobIcon } from "@/components/agent/agent-fullscreen";
import { searchPages } from "@/components/global-search";
import { usePlatformAdmin } from "@/components/sidebar-navigation";
import { useWorkspace } from "@/components/workspace-provider";
import { ADMIN_ITEM, isActive, navigationGroups, navigationPath, pageLabel, systemNavigation, type NavGroup, type NavItem } from "@/lib/navigation";
import { useInboxUnread } from "@/lib/use-inbox-unread";
import { useMenuLink, useMenuPath } from "@/components/menu-speed";
import { useKeyboard } from "./use-keyboard";
import { usePageTitle } from "./page-title";
import { countPage } from "./came-from-app";
import { useTabsInView } from "./use-tabs-in-view";
import { PanelHistory, usePanel } from "./use-panel";

// Everything around the page below 1024px: a top bar with the title, a bar
// at the bottom with the four parts used every day, and "Meer" with the
// rest. The sidebar takes over from 1024px (mobile.css).
const DAILY: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/studio", label: "Studio", icon: PenLine },
  { href: "/reviews", label: "Reviews", icon: Star },
];

// Settings people look for by name, straight from "Meer".
const SETTINGS: NavItem[] = [
  { href: "/account/bedrijf", label: "Bedrijf", icon: Building2 },
  { href: "/account/facturatie", label: "Facturen", icon: ReceiptText },
];
// Everyday words for the same pages.
const OTHER_WORDS: [RegExp, string][] = [
  [/^(factu|reken|betal|opzeg|kosten|prijs|prijzen)/i, "facturatie"],
  [/^(telef|btw|kvk|bedrijfsg|vestig)/i, "bedrijfsinstellingen"],
  [/^(uitlog|inlog|profiel|naam)/i, "account en profiel"],
];

export function MobileTopBar() {
  const pathname = usePathname();
  const path = useMenuPath();
  // The title of the page just chosen; the page that is still open says its own.
  const named = usePageTitle();
  const page = path === navigationPath(pathname) ? named : null;
  const quick = useMenuLink("/agent");
  const agent = path === "/agent";
  const title = agent ? "Vraag Mafix" : page?.title || pageLabel(path, accountLinks.map(([href, label]) => [href, label] as const));
  const back = page?.back;
  return (
    <header className={"mb-top" + (agent ? " is-agent" : "")}>
      {back && (
        <Link href={back.href} className="mb-top-button" aria-label={"Terug naar " + back.label}>
          <ArrowLeft size={22} aria-hidden="true" />
        </Link>
      )}
      {/* The page has its own h1 with the same words. */}
      <p className="mb-top-title" aria-hidden="true">
        {title}
      </p>
      {/* The agent page puts its own buttons here (chats, close). */}
      <div className="mb-top-actions" id="mb-top-actions" />
      {!agent && (
        <Link {...quick} href="/agent" className="mb-top-agent" aria-label="Vraag Mafix">
          <MafixBlobIcon />
        </Link>
      )}
    </header>
  );
}

export function MobileBottomBar() {
  const path = useMenuPath();
  const unread = useInboxUnread();
  const [more, setMore] = useState(false);
  useKeyboard();
  useTabsInView();
  // Tapping the current page in "Meer" does not change the path: closing
  // happens there (onClick); every other link closes here.
  useEffect(() => {
    setMore(false);
    countPage();
  }, [path]);
  const daily = DAILY.some((i) => isActive(i.href, path));
  return (
    <>
      <Suspense>
        <PanelHistory />
      </Suspense>
      <nav className="mb-bar" aria-label="Snelmenu">
        {DAILY.map((item) => <BarItem key={item.href} item={item} active={isActive(item.href, path)} unread={item.href === "/inbox" ? unread : 0} />)}
        <button type="button" className={"mb-bar-item" + (daily ? "" : " is-active")} aria-haspopup="dialog" aria-expanded={more} onClick={() => setMore(true)}>
          <span className="mb-bar-icon">
            <Ellipsis size={22} aria-hidden="true" />
          </span>
          Meer
        </button>
      </nav>
      {more && <MorePanel path={path} onClose={() => setMore(false)} />}
    </>
  );
}

const BarItem = memo(function BarItem({ item, active, unread }: { item: NavItem; active: boolean; unread: number }) {
  const quick = useMenuLink(item.href);
  const Icon = item.icon;
  return (
    <Link {...quick} href={item.href} className="mb-bar-item" aria-current={active ? "page" : undefined}>
      <span className="mb-bar-icon">
        <Icon size={22} />
        {unread > 0 && (
          <span className="mb-bar-badge">
            {unread > 99 ? "99+" : unread}
            <span className="sr-only"> ongelezen</span>
          </span>
        )}
      </span>
      {item.label}
    </Link>
  );
});
function MoreItem({ item, current, onClick }: { item: NavItem; current: boolean; onClick: (e: MouseEvent) => void }) {
  const quick = useMenuLink(item.href);
  const Icon = item.icon;
  return (
    <Link {...quick} replace href={item.href} aria-current={current ? "page" : undefined} onClick={onClick}>
      <Icon size={20} />
      {item.label}
    </Link>
  );
}

function MorePanel({ path, onClose }: { path: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { logout } = useWorkspace();
  const admin = usePlatformAdmin();
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    if (!query.trim()) return null;
    const found = searchPages(query);
    const other = !found.length && OTHER_WORDS.find(([word]) => query.trim().length > 2 && word.test(query.trim()));
    return other ? searchPages(other[1]) : found;
  }, [query]);
  usePanel(true, onClose);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    // close() puts the focus back on the button "Meer".
    return () => el?.close();
  }, []);
  const groups: NavGroup[] = [
    ...navigationGroups.map((g) => ({ ...g, items: g.items.filter((i) => !DAILY.some((d) => d.href === i.href)) })),
    { label: "Account", items: [...systemNavigation, ...SETTINGS, ...(admin ? [ADMIN_ITEM] : [])] },
  ].filter((g) => g.items.length);
  // replace: the open panel already added a step to the history (usePanel);
  // the new page takes its place, so Back returns to where you came from.
  const leave = (e: MouseEvent, href: string) => {
    if (navigationPath(href) === path) onClose();
    // Already there: only close, and keep the marked entry (usePanel).
    if (href === window.location.pathname + window.location.search) e.preventDefault();
  };
  return (
    <dialog
      ref={dialog}
      className="mb-more"
      aria-labelledby="mb-more-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={(e) => !e.currentTarget.open && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="mb-more-box">
        <header className="mb-more-head">
          <h2 id="mb-more-title">Meer</h2>
          <button type="button" className="mb-top-button" aria-label="Sluiten" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        <div className="mb-more-scroll">
          <label className="mb-more-search">
            <Search size={18} aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Zoek een pagina of instelling" aria-label="Zoek een pagina of instelling" enterKeyHint="search" autoComplete="off" spellCheck={false} />
          </label>
          {results ? (
            <ul className="mb-more-results" aria-label="Gevonden pagina's">
              {results.map((r) => (
                <li key={r.href}>
                  <Link replace href={r.href} onClick={(e) => (r.href.includes("?") ? onClose() : leave(e, r.href))}>
                    <strong>{r.label}</strong>
                    <small>{r.hint || r.group}</small>
                  </Link>
                </li>
              ))}
              {!results.length && <li className="mb-more-none">Geen pagina gevonden voor “{query.trim()}”.</li>}
            </ul>
          ) : (
            <>
              <nav aria-label="Alle onderdelen">
                {groups.map((g, i) => (
                  <section key={g.label || i} className="mb-more-group">
                    {g.label && <h3>{g.label}</h3>}
                    <div className="mb-more-links">
                      {g.items.map((item) => <MoreItem key={item.href} item={item} current={isActive(item.href, path) && !(item.href === "/account" && SETTINGS.some((s) => s.href === path))} onClick={(e) => leave(e, item.href)} />)}
                      {g.label === "Account" && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            void logout();
                          }}
                        >
                          <LogOut size={20} aria-hidden="true" />
                          Uitloggen
                        </button>
                      )}
                    </div>
                  </section>
                ))}
              </nav>
              <CreditsLink replace onClick={(e) => leave(e, "/account/ai")} />
              <div className="menu-theme mb-more-theme">
                <span>Thema</span>
                <ThemeSwatches />
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
