"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { Brand } from "@/components/brand";
import { Mavi } from "@/components/mavi";
import { AgentDrawer } from "./agent-drawer";
import { OPEN_AGENT_EVENT } from "./ask-mafix-button";

// Product menu: the modules that exist today, grouped the way a business
// thinks about marketing. Every link has a real destination on this site.
type Item = { href: string; label: string; text: string };
const PRODUCT: { title: string; items: Item[] }[] = [
  {
    title: "Marketing",
    items: [
      { href: "/#product", label: "Content Studio", text: "Posts, e-mails en teksten in je eigen stijl" },
      { href: "/#product", label: "Social media", text: "Instagram en Facebook plannen en publiceren" },
      { href: "/#product", label: "E-mailmarketing", text: "Nieuwsbrieven en campagnes met je contacten" },
      { href: "/#functies", label: "Contentkalender", text: "Alles wat gepland staat op één tijdlijn" },
    ],
  },
  {
    title: "Klantcommunicatie",
    items: [
      { href: "/#functies", label: "Inbox", text: "Instagram, Facebook en Gmail op één plek" },
      { href: "/#product", label: "Reviews", text: "Google-reviews lezen en beantwoorden" },
    ],
  },
  {
    title: "Groei en prestaties",
    items: [
      { href: "/#functies", label: "Google Ads", text: "Campagnecijfers en voorstellen die jij goedkeurt" },
      { href: "/#functies", label: "Inzichten", text: "Gemeten resultaten per kanaal" },
      { href: "/#functies", label: "SEO Intelligence", text: "Hoe je website in Google gevonden wordt" },
    ],
  },
  {
    title: "Mafix AI",
    items: [
      { href: "/#werkruimte", label: "Mafix Agent", text: "Vraag het in gewone taal, Mafix zet het klaar" },
      { href: "/#brand-hub", label: "Brand Hub", text: "Het geheugen van je merk voor alle AI-teksten" },
    ],
  },
];

const LINKS = [
  { href: "/#voor-wie", label: "Oplossingen" },
  { href: "/#integraties", label: "Integraties" },
  { href: "/pricing", label: "Prijzen" },
];

export function MarketingNav() {
  const [open, setOpen] = useState(false);
  const [product, setProduct] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const closeAgent = useCallback(() => setAgentOpen(false), []);
  // Buttons elsewhere on the page (FAQ) open the same chat.
  useEffect(() => {
    const open = () => setAgentOpen(true);
    window.addEventListener(OPEN_AGENT_EVENT, open);
    return () => window.removeEventListener(OPEN_AGENT_EVENT, open);
  }, []);
  const productRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape closes the product menu and the mobile menu; a click outside
  // closes the product menu.
  useEffect(() => {
    if (!open && !product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (product) productRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
      setOpen(false);
      setProduct(false);
    };
    const onDown = (e: PointerEvent) => {
      if (product && !productRef.current?.contains(e.target as Node)) setProduct(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, product]);

  useEffect(() => {
    setProduct(false);
    setOpen(false);
  }, [pathname]);

  // Mouse users open the menu by hovering; a click then keeps it open instead
  // of toggling it shut. Touch and keyboard users toggle it with the button.
  const hoverOpen = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(closeTimer.current);
    setProduct(true);
  };
  const hoverClose = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setProduct(false), 140);
  };
  const triggerClick = (e: React.MouseEvent) => {
    const mouse = e.detail > 0 && window.matchMedia("(hover: hover)").matches;
    if (mouse) setProduct(true);
    else setProduct((p) => !p);
  };

  return (
    <>
      <header className={"mkt-nav mkt-nav-v2" + (scrolled ? " mkt-nav-scrolled" : "")}>
        <div className="mkt-nav-inner">
          <Link href="/" aria-label="Mafix, naar de homepage" className="mkt-nav-brand">
            <Brand />
          </Link>
          <nav className="mkt-nav-links" aria-label="Navigatie">
            <div className="mkt-nav-product" ref={productRef} onPointerEnter={hoverOpen} onPointerLeave={hoverClose}>
              <button
                type="button"
                className="mkt-nav-trigger"
                aria-expanded={product}
                aria-controls="mkt-product-menu"
                onClick={triggerClick}
              >
                Product <ChevronDown size={14} aria-hidden="true" />
              </button>
              {product && (
                <div className="mkt-mega" id="mkt-product-menu">
                  <div className="mkt-mega-grid">
                    {PRODUCT.map((g) => (
                      <div key={g.title} className="mkt-mega-group">
                        <p className="mkt-mega-title">{g.title}</p>
                        <ul>
                          {g.items.map((i) => (
                            <li key={i.label}>
                              <Link href={i.href} onClick={() => setProduct(false)}>
                                <strong>{i.label}</strong>
                                <span>{i.text}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                  <div className="mkt-mega-foot">
                    <span>Zie het met je eigen bedrijf als voorbeeld.</span>
                    <Link href="/demo" onClick={() => setProduct(false)}>
                      Plan een demo →
                    </Link>
                  </div>
                </div>
              )}
            </div>
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="mkt-nav-actions">
            <button
              type="button"
              className="mkt-agent-btn"
              aria-haspopup="dialog"
              aria-expanded={agentOpen}
              onClick={() => {
                setOpen(false);
                setAgentOpen(true);
              }}
            >
              <Mavi size={15} />
              Vraag Mafix
            </button>
            <Link href="/login" className="mkt-nav-login-link">
              Inloggen
            </Link>
            <Link href="/demo" className="mkt-nav-demo">
              Demo aanvragen
            </Link>
            <button
              type="button"
              className="mkt-nav-toggle"
              aria-label={open ? "Menu sluiten" : "Menu openen"}
              aria-expanded={open}
              aria-controls="mkt-mobile-menu"
              onClick={() => setOpen(!open)}
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="mkt-mobile-menu" id="mkt-mobile-menu" aria-label="Mobiele navigatie">
            {PRODUCT.map((g) => (
              <div key={g.title} className="mkt-mobile-group">
                <p>{g.title}</p>
                {g.items.map((i) => (
                  <Link key={i.label} href={i.href} onClick={() => setOpen(false)}>
                    {i.label}
                  </Link>
                ))}
              </div>
            ))}
            <div className="mkt-mobile-group">
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>
                  {l.label}
                </Link>
              ))}
            </div>
            <div className="mkt-mobile-menu-auth">
              <Link href="/login" onClick={() => setOpen(false)}>
                Inloggen
              </Link>
              <Link href="/demo" className="mkt-btn mkt-btn-primary" onClick={() => setOpen(false)}>
                Demo aanvragen
              </Link>
            </div>
          </nav>
        )}
      </header>
      <AgentDrawer open={agentOpen} onClose={closeAgent} />
    </>
  );
}
