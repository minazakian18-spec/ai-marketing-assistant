"use client";
import { shortName } from "@/lib/short-name";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { usePathname } from "next/navigation";
import {
  Menu,
  PanelLeftClose,
  UserRound,
  X,
} from "lucide-react";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { AccountMenu } from "@/components/account/account-menu";
import { useWorkspace } from "@/components/workspace-provider";
import { AgentProvider } from "@/components/agent/agent-provider";
import { AgentFullscreen } from "@/components/agent/agent-fullscreen";
import { AgentSidebarButton } from "@/components/agent/agent-sidebar-button";
import { navigationPath, SIDEBAR_COOKIE } from "@/lib/navigation";
import { GlobalSearch } from "@/components/global-search";
import {
  SidebarNavigation,
  SystemNavigation,
} from "@/components/sidebar-navigation";
export function AppShell({ children, initialCollapsed = false }: { children: ReactNode; initialCollapsed?: boolean }) {
  const path = navigationPath(usePathname());
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  // Desktop: the sidebar can be folded to an icon rail (button next to the
  // logo, or Ctrl/Cmd+B). The choice is kept in a cookie, so the server
  // renders the right width and nothing jumps on reload.
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  // Folded on a desktop screen (on a phone the menu is a drawer instead).
  const folded = collapsed && !mobile;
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
  const drawer = useRef<HTMLElement>(null);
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
  // Ctrl+B (Cmd+B on a Mac): fold the sidebar in or out; on a phone it opens
  // or closes the menu. Not inside rich text, where Ctrl+B means bold.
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
      if (window.matchMedia("(max-width: 650px)").matches) setOpen((o) => !o);
      else setSidebarCollapsed(!collapsedRef.current);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 650px)");
    const update = () => {
      setMobile(media.matches);
      if (!media.matches) setOpen(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!open || !mobile) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawer.current?.querySelector<HTMLButtonElement>("button")?.focus();
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab") {
        const items = Array.from(
          drawer.current?.querySelectorAll<HTMLElement>(
            "a[href],button:not([disabled])",
          ) || [],
        );
        const visible = items.filter(
          (item) => !item.closest("[inert]") && item.getClientRects().length,
        );
        const first = visible[0],
          last = visible[visible.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", keys);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", keys);
      toggle.current?.focus();
    };
  }, [open, mobile]);
  const { signedOut, resume, data } = useWorkspace();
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
  return (
    <AgentProvider>
      <div
        className={"app-shell" + (collapsed && !mobile ? " is-collapsed" : "")}
      >
        <button
          ref={toggle}
          className="mobile-toggle"
          aria-controls="main-sidebar"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Menu sluiten" : "Menu openen"}
          aria-expanded={open}
        >
          <Menu size={21} /> <Brand />
        </button>
        {open && (
          <button
            className="scrim"
            aria-label="Navigatie sluiten"
            onClick={() => setOpen(false)}
          />
        )}
        <aside
          id="main-sidebar"
          ref={drawer}
          inert={mobile && !open}
          className={`sidebar ${open ? "open" : ""}`}
        >
          <button
            className="sidebar-close"
            aria-label="Navigatie sluiten"
            onClick={() => setOpen(false)}
          >
            <X size={20} />
          </button>
          <div className="sidebar-top">
            {folded ? (
              // Folded: the logo itself unfolds the menu (no separate icon).
              <button
                type="button"
                className="brand sidebar-head sidebar-unfold"
                aria-controls="main-sidebar"
                aria-expanded={false}
                aria-label="Menu uitklappen"
                aria-keyshortcuts="Control+B Meta+B"
                data-tip="Menu uitklappen · Ctrl+B"
                ref={unfoldButton}
                onClick={() => {
                  moveFocus.current = true;
                  setSidebarCollapsed(false);
                }}
              >
                <img className="mafix-mark" src="/mafix-mark.svg" width={28} height={28} alt="" aria-hidden="true" />
              </button>
            ) : (
              <Link
                href="/dashboard"
                className="brand sidebar-head"
                aria-label={(workspaceName || "Mafix") + ", naar het dashboard"}
              >
                <img
                  className="mafix-mark"
                  src="/mafix-mark.svg"
                  width={28}
                  height={28}
                  alt=""
                  aria-hidden="true"
                />
                <span className="sidebar-head-text">
                  <strong title={workspaceName || undefined}>{workspaceName ? shortName(workspaceName) : "Mafix"}</strong>
                  {workspaceName && <small>Mafix</small>}
                </span>
              </Link>
            )}
            {/* Desktop only (hidden by CSS below 651px, where the menu is a drawer). */}
            {!folded && <button
              type="button"
              className="sidebar-fold"
              aria-controls="main-sidebar"
              aria-expanded={true}
              aria-label="Menu inklappen"
              aria-keyshortcuts="Control+B Meta+B"
              data-tip="Menu inklappen · Ctrl+B"
              ref={foldButton}
              onClick={() => {
                moveFocus.current = true;
                setSidebarCollapsed(true);
              }}
            >
              <PanelLeftClose size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>}
          </div>
          <AgentSidebarButton onOpen={() => setOpen(false)} />
          <SidebarNavigation onNavigate={() => setOpen(false)} />
          <div className="sidebar-bottom">
            <SystemNavigation onNavigate={() => setOpen(false)} />
            <Link
              href="/account"
              className="sidebar-user"
              onClick={() => setOpen(false)}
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
        <div className="main-shell" inert={mobile && open}>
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
            <div className="page-content-enter" key={path}>
              {children}
            </div>
          </main>
        </div>
        <AgentFullscreen />
      </div>
    </AgentProvider>
  );
}
