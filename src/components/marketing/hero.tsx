import Link from "next/link";
import { ArrowRight, CalendarDays, ChartNoAxesCombined, Inbox, LayoutDashboard, Mail, Megaphone, PenLine, Search, ShieldCheck, Star } from "lucide-react";
import { Reveal } from "./reveal";
import { PromoLine } from "./promo-line";
import { InstagramLogo, GmailLogo } from "@/components/brand-logos";
import { CountUp, SuccessRing, Tilt, WordSwap } from "@/components/motion";
import { HeroPublishButton } from "./hero-publish";

// Homepage hero: one clear promise, two actions, and the product itself on
// the right (built from HTML, in the app's own design), with illustrative
// figures that are labelled as such.
export function Hero() {
  return (
    <section className="mkt-hero2" id="overzicht">
      <div className="mkt-hero2-band" aria-hidden="true">
        <span className="fx-blob fx-blob-1" />
        <span className="fx-blob fx-blob-2" />
      </div>
      <div className="mkt-container mkt-hero2-grid">
        <div className="mkt-hero2-copy">
          <Reveal>
            <PromoLine />
          </Reveal>
          <Reveal delay={60}>
            <h1 className="mkt-hero2-title">
              Alle <WordSwap words={["marketing.", "content.", "reviews.", "e-mails.", "ads."]} />
              <br />
              Eén intelligent platform.
            </h1>
          </Reveal>
          <Reveal delay={120}>
            <p className="mkt-hero2-lede">
              Beheer je content, klantberichten, reviews en advertenties vanuit één omgeving. Mafix AI schrijft mee in
              jouw stijl, jij houdt de regie.
            </p>
          </Reveal>
          <Reveal delay={180}>
            <div className="mkt-hero2-actions">
              <Link href="/demo" className="mkt-btn mkt-btn-primary mkt-btn-lg">
                Plan een demo
              </Link>
              <Link href="/#product" className="mkt-link-arrow">
                Ontdek Mafix <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <p className="mkt-hero2-note">
              <ShieldCheck size={14} aria-hidden="true" />
              Opzegbaar wanneer je wilt
            </p>
          </Reveal>
        </div>
        <Reveal delay={200} className="mkt-hero2-visual">
          <Tilt className="mkt-hero2-tilt" max={5}>
            <HeroProduct />
          </Tilt>
        </Reveal>
      </div>
    </section>
  );
}

const NAV = [
  { icon: LayoutDashboard, label: "Dashboard", on: true },
  { icon: Inbox, label: "Inbox" },
  { icon: PenLine, label: "Content Studio" },
  { icon: CalendarDays, label: "Contentkalender" },
  { icon: Star, label: "Reviews" },
  { icon: Megaphone, label: "Google Ads" },
  { icon: ChartNoAxesCombined, label: "Inzichten" },
];

function HeroProduct() {
  return (
    <figure className="hp" aria-label="Illustratie van het Mafix-dashboard met voorbeeldgegevens">
      <div className="hp-window" aria-hidden="true">
        <div className="hp-top">
          <span className="hp-logo">
            <img src="/mafix-mark.svg" alt="" width={18} height={18} /> De Korenaar · voorbeeld
          </span>
          <span className="hp-search">
            <Search size={12} /> Zoeken
          </span>
        </div>
        <div className="hp-body">
          <ul className="hp-nav">
            {NAV.map((n) => (
              <li key={n.label} className={n.on ? "is-on" : ""}>
                <n.icon size={13} /> {n.label}
              </li>
            ))}
          </ul>
          <div className="hp-main">
            <div className="hp-head">
              <strong>Dashboard</strong>
              <span className="hp-tag">Voorbeeldgegevens</span>
            </div>
            <dl className="hp-kpis">
              <div>
                <dt>Reviewscore</dt>
                <dd><CountUp value={4.7} decimals={1} /></dd>
                <small>128 reviews</small>
              </div>
              <div>
                <dt>Gepland</dt>
                <dd><CountUp value={6} /></dd>
                <small>deze week</small>
              </div>
              <div>
                <dt>Geopend</dt>
                <dd><CountUp value={46} suffix="%" /></dd>
                <small>nieuwsbrief</small>
              </div>
              <div>
                <dt>Ads-klikken</dt>
                <dd><CountUp value={1284} /></dd>
                <small>30 dagen</small>
              </div>
            </dl>
            <div className="hp-cols">
              <div className="hp-card">
                <p className="hp-card-title">
                  <Star size={12} /> Nieuwe review
                </p>
                <p className="hp-stars">★★★★★</p>
                <p className="hp-quote">“Heerlijk desembrood en altijd vriendelijk geholpen.”</p>
                <div className="hp-reply">
                  <span>Voorstel van Mafix</span>
                  Dank je wel! Fijn dat het brood zo goed bevalt. Tot snel in de winkel.
                </div>
                <div className="hp-btns">
                  <span className="hp-btn">Bewerken</span>
                  <HeroPublishButton />
                </div>
              </div>
              <div className="hp-card">
                <p className="hp-card-title">
                  <CalendarDays size={12} /> Deze week
                </p>
                <ul className="hp-plan">
                  <li>
                    <InstagramLogo size={14} />
                    <span>
                      Kerststol is terug
                      <small>Do 09:30 · Ingepland</small>
                    </span>
                  </li>
                  <li>
                    <GmailLogo size={14} />
                    <span>
                      Nieuwsbrief december
                      <small>Vr 08:00 · Concept</small>
                    </span>
                  </li>
                  <li>
                    <Mail size={14} />
                    <span>
                      Openingstijden feestdagen
                      <small>Za 10:00 · Ingepland</small>
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="hp-agent" aria-hidden="true">
        <p className="hp-agent-q">Plan content voor de feestdagen</p>
        <p className="hp-agent-a">
          <img src="/mafix-mark.svg" alt="" width={14} height={14} /> Ik heb 3 posts en 1 nieuwsbrief als concept klaargezet. Wil je ze bekijken?
        </p>
      </div>
      <div className="hp-success">
        <SuccessRing value={98} label="Publicaties geslaagd" size={52} />
        <span>
          <strong>Publicaties geslaagd</strong>
          <small>laatste 30 dagen · voorbeeld</small>
        </span>
      </div>
      <figcaption className="hp-caption">Illustratie met voorbeeldgegevens, geen klantresultaten.</figcaption>
    </figure>
  );
}
