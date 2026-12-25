"use client";
import { shortName } from "@/lib/short-name";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { usePathname } from "next/navigation";
import {
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from "lucide-react";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { AccountMenu } from "@/components/account/account-menu";
import { useWorkspace } from "@/components/workspace-provider";
import { AgentProvider } from "@/components/agent/agent-provider";
import { AgentSidebarButton } from "@/components/agent/agent-sidebar-button";
import { navigationPath, SIDEBAR_COOKIE } from "@/lib/navigation";
import { MobileBottomBar, MobileTopBar } from "@/components/mobile/mobile-shell";
import { PageLoading } from "@/components/page-loading";
import { useLoadingPath, useWarmMenu } from "@/components/menu-speed";
import { GlobalSearch } from "@/components/global-search";
import {
  SidebarNavigation,
  SystemNavigation,
} from "@/components/sidebar-navigation";
export function AppShell({ children, initialCollapsed = false }: { children: ReactNode; initialCollapsed?: boolean }) {
  const path = navigationPath(usePathname());
  // Desktop: the sidebar can be folded to an icon rail (button next to the
  // logo, or Ctrl/Cmd+B). The choice is kept in a cookie, so the server
  // renders the right width and nothing jumps on reload.
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const folded = collapsed;
  // The fold control swaps between the logo (folded) and the fold button
  // (open); keep keyboard focus on whichever one is shown now.
  const foldButton = useRef<HTMLButtonElement>(null);
  const unfoldButton = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (folded ? unfoldButton : foldButton).current?.focus();
  }, [folded]);
  const rememberSidebar = (next: boolean) => {
    document.cookie = SIDEBAR_COOKIE + "=" + (next ? "collapsed" : "open") + "; path=/; max-age=31536000; samesite=lax";
  };
  useEffect(() => {
    // One-time move of the older browser-only setting into the cookie.
    if (document.cookie.includes(SIDEBAR_COOKIE + "=")) return;
    try {
      if (window.localStorage.getItem("mafix.sidebar.collapsed") === "1") {
        setCollapsed(true);
        rememberSidebar(true);
      }
    } catch {
      /* storage unavailable: start open */
    }
  }, []);
  const setSidebarCollapsed = (next: boolean) => {
    setCollapsed(next);
    rememberSidebar(next);
    try {
      window.localStorage.setItem("mafix.sidebar.collapsed", next ? "1" : "0");
    } catch {
      /* the cookie still remembers it */
    }
  };
  // Ctrl+B (Cmd+B on a Mac): fold the sidebar in or out. Not inside rich text, where Ctrl+B means bold.
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== "b"
      )
        return;
      if ((e.target as HTMLElement | null)?.isContentEditable) return;
      e.preventDefault();
      setSidebarCollapsed(!collapsedRef.current);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const { signedOut, resume, data, ready, stopped } = useWorkspace();
  const loading = useLoadingPath();
  useWarmMenu(ready);
  const workspaceName = data.profile.name?.trim() || "";
  const fullName = [data.account.firstName, data.account.lastName]
    .filter(Boolean)
    .join(" ");
  if (signedOut)
    return (
      <div className="signed-out-page">
        <section className="panel">
          <Brand />
          <h1>Je bent uitgelogd</h1>
          <p>Je lokale gegevens zijn bewaard in deze browser.</p>
          <p className="muted">
            Dit is een demo zonder echte accountbeveiliging.
          </p>
          <button className="button primary" onClick={resume}>
            Terug naar mijn werkruimte
          </button>
        </section>
      </div>
    );
  if (stopped) return stopped;
  return (
    <AgentProvider>
      <div
        className={"app-shell" + (collapsed ? " is-collapsed" : "")}
      >
        <MobileTopBar />
        <aside
          id="main-sidebar"
          className="sidebar"
        >
          <div className="sidebar-top">
            {/* Altijd zichtbaar, links van het logo: menu in- of uitklappen. */}
            <button
              type="button"
              className="sidebar-fold"
              aria-controls="main-sidebar"
              aria-expanded={!folded}
              aria-label={folded ? "Menu uitklappen" : "Menu inklappen"}
              aria-keyshortcuts="Control+B Meta+B"
              data-tip={folded ? "Menu uitklappen · Ctrl+B" : "Menu inklappen · Ctrl+B"}
              ref={folded ? unfoldButton : foldButton}
              onClick={() => {
                moveFocus.current = true;
                setSidebarCollapsed(!folded);
              }}
            >
              {folded ? <PanelLeftOpen size={16} strokeWidth={1.75} aria-hidden="true" /> : <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden="true" />}
            </button>
            <Link
              href="/dashboard"
              className="brand sidebar-head"
              aria-label={(workspaceName ? shortName(workspaceName) + " Mafix" : "Mafix") + ", naar het dashboard"}
            >
              <img className="mafix-mark" src="/mafix-mark.svg" width={28} height={28} alt="" aria-hidden="true" />
              {!folded && (
                <span className="sidebar-head-text">
                  <strong title={workspaceName || undefined}>{workspaceName ? shortName(workspaceName) : "Mafix"}</strong>{" "}
                  {workspaceName && <small>Mafix</small>}
                </span>
              )}
            </Link>
          </div>
          <AgentSidebarButton />
          <SidebarNavigation />
          <div className="sidebar-bottom">
            <SystemNavigation />
            <Link
              href="/account"
              className="sidebar-user"
            >
              <span className="sidebar-user-avatar" aria-hidden="true">
                {data.account.photo ? (
                  <img src={data.account.photo} alt="" />
                ) : (
                  <UserRound size={16} strokeWidth={1.75} />
                )}
              </span>
              <span className="sidebar-user-text">
                <strong>{fullName || "Mijn account"}</strong>
                {data.account.email && <small>{data.account.email}</small>}
              </span>
            </Link>
          </div>
        </aside>
        <div className="main-shell">
          <div className="topbar">
            <div className="topbar-inner">
              <div className="topbar-left">
                <GlobalSearch />
              </div>
              <div className="topbar-right">
                <AccountMenu />
              </div>
            </div>
          </div>
          <main>
            {/* The page just chosen is on its way: its loading screen. The old page
                stays underneath, so typed text is still there if it does not come. */}
            {loading && <PageLoading key={loading} path={loading} />}
            <div className="page-content-enter" key={path} hidden={!!loading}>
              {ready ? children : <PageLoading />}
            </div>
          </main>
        </div>
        <MobileBottomBar />
      </div>
    </AgentProvider>
  );
}
