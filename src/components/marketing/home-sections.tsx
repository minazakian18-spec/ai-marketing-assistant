import type { ReactNode } from "react";
import { PromoPrice } from "./promo-price";
import { startactieEnabled } from "@/lib/promo";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { BrandIcon, type Brand } from "@/components/brand-icon";
import { PLAN_IDS, PLANS } from "@/lib/plans";
import { siBrevo, siBuffer, siSemrush } from "simple-icons";
import { ALSO_IN_MAFIX, TOOL_PRICES, TOOLS_TOTAL_EUR, type ToolLogo } from "@/lib/tool-prices";
import { Reveal } from "./reveal";
import { CountUp, Tilt } from "@/components/motion";
import { ControlDemo, EmailDemo, ReviewDemo, SocialDemo } from "./product-demos";

// Homepage sections (December 2026 redesign). Rules the copy follows:
// - only real proof: one verified beta-partner quote, no logos or numbers;
// - every claim matches what the app does today, with planned parts named;
// - one message per section, no repeated "all-in-one" promises.

/* ---------- Proof: the one real quote, and what the beta is ---------- */

// Telepizza Amstelveen (beta partner): Mario's words, lightly edited for
// readability with the owner's intent kept. Add quotes only when they are
// real and approved; never invent them.
const QUOTE = {
  text: "Na het werk ging ik thuis altijd nog door met mijn marketing. Dat hoeft nu niet meer, want het gaat grotendeels automatisch. En door de uitstekende service voel ik me er helemaal op mijn gemak bij.",
  name: "Mario",
  role: "Eigenaar, Telepizza Amstelveen",
};

export function HomeProof() {
  return (
    <section className="home-proof" id="reviews" aria-labelledby="home-proof-title">
      <div className="mkt-container home-proof-grid">
        <figure className="home-quote">
          <blockquote>
            <p>{QUOTE.text}</p>
          </blockquote>
          <figcaption>
            <span className="home-quote-avatar" aria-hidden="true">
              {QUOTE.name.slice(0, 1)}
            </span>
            <span>
              <strong>{QUOTE.name}</strong>
              <span>{QUOTE.role} · beta-partner</span>
            </span>
          </figcaption>
        </figure>
        <div className="home-proof-aside">
          <h2 id="home-proof-title">Gebouwd met ondernemers</h2>
          <p>Mafix is in besloten beta en wordt gebouwd samen met de ondernemers die meedoen. Deelnemers betalen tijdens de beta niets en krijgen persoonlijke hulp bij de start.</p>
          <Link href="/aanvragen" className="home-link">
            Doe mee als beta-partner <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------- Product: reviews, Instagram, e-mail ---------- */

type Row = { id: string; brand: Brand; channel: string; title: string; text: string; points: string[]; demo: ReactNode };

const ROWS: Row[] = [
  {
    id: "home-reviews",
    brand: "google_reviews",
    channel: "Google-reviews",
    title: "Een persoonlijk antwoord op elke review.",
    text: "Nieuwe reviews komen binnen in Mafix. Bij elke review staat een antwoord in jouw toon klaar. Je past het aan of plaatst het meteen op Google.",
    points: ["Voorstel van Mafix, of laat je eigen tekst verbeteren", "Score, verdeling en onbeantwoorde reviews in één overzicht", "Automatisch beantwoorden alleen als jij het aanzet"],
    demo: <ReviewDemo />,
  },
  {
    id: "home-social",
    brand: "instagram",
    channel: "Instagram",
    title: "Posts en carrousels, van idee tot planning.",
    text: "Vertel wat je wilt delen. Mafix schrijft de caption, maakt een beeld in je huisstijl en zet de post klaar in de kalender.",
    points: ["Captions, AI-afbeeldingen en carrousels", "Inplannen in de contentkalender", "Direct publiceren volgt na goedkeuring door Meta"],
    demo: <SocialDemo />,
  },
  {
    id: "home-email",
    brand: "gmail",
    channel: "E-mailmarketing",
    title: "Nieuwsbrieven zonder zelf te hoeven opmaken.",
    text: "Mafix schrijft de campagne met onderwerpregel, tekst, beeld en knop, met je logo erboven. Jij kiest de ontvangers en het moment van versturen.",
    points: ["Tekst in de toon uit je Brand Hub", "Versturen vanaf je eigen adres via Gmail", "Contacten en groepen beheer je in Mafix"],
    demo: <EmailDemo />,
  },
];

export function HomeProduct() {
  return (
    <section className="home-section" id="product" aria-labelledby="home-product-title">
      <div className="mkt-container">
        <Reveal className="home-head">
          <h2 id="home-product-title">Reviews, Instagram en e-mail op één plek.</h2>
          <p>Mafix bereidt het werk voor op basis van wat je over je bedrijf vertelt. Jij leest mee, past aan en beslist wat er naar buiten gaat.</p>
        </Reveal>
        <div className="home-rows">
          {ROWS.map((r, i) => (
            <article key={r.id} className={"home-row" + (i % 2 ? " is-flipped" : "")} aria-labelledby={r.id}>
              <Reveal className="home-row-text">
                <p className="home-channel">
                  <span className="home-ico" aria-hidden="true">
                    <BrandIcon brand={r.brand} size={16} />
                  </span> {r.channel}
                </p>
                <h3 id={r.id}>{r.title}</h3>
                <p>{r.text}</p>
                <ul className="home-points">
                  {r.points.map((p) => (
                    <li key={p}>
                      <Check size={15} aria-hidden="true" /> {p}
                    </li>
                  ))}
                </ul>
              </Reveal>
              <Reveal delay={80} className="home-visual">
                {r.demo}
              </Reveal>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Who it is for ---------- */

const AUDIENCES = [
  ["Horeca", "Reageer op elke review, deel het weekmenu of een actie op Instagram en houd vaste gasten op de hoogte met een nieuwsbrief."],
  ["Winkels en webshops", "Kondig nieuwe collecties aan, plan productposts en beantwoord vragen van klanten vanuit één inbox."],
  ["Salons, praktijken en dienstverleners", "Laat zien wat je doet, herinner klanten aan je aanbod en bouw met persoonlijke reacties aan je reputatie."],
] as const;

export function HomeAudiences() {
  return (
    <section className="home-section home-section-pale" id="voor-wie" aria-labelledby="home-audience-title">
      <div className="mkt-container home-split">
        <Reveal className="home-head">
          <h2 id="home-audience-title">Voor ondernemers zonder marketingafdeling.</h2>
          <p>Zaken waar de eigenaar de marketing zelf doet, naast al het andere werk.</p>
        </Reveal>
        <Reveal>
          <dl className="home-list">
            {AUDIENCES.map(([name, text]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- How it works: you stay in control ---------- */

const STEPS = [
  ["Koppel je kanalen", "Je Google-bedrijfsprofiel, Gmail, Instagram, Google Agenda en Search Console. Een aantal koppelingen wacht nog op goedkeuring van Google of Meta; in Mafix zie je per koppeling de actuele status."],
  ["Mafix bereidt voor", "Reviewantwoorden, posts en campagnes verschijnen als concept, geschreven met de kennis uit je Brand Hub."],
  ["Jij keurt goed", "Je past aan, keurt goed of plant in de kalender. Automatisch publiceren staat uit tot je het zelf aanzet."],
] as const;

export function HomeControl() {
  return (
    <section className="home-section" id="hoe-het-werkt" aria-labelledby="home-how-title">
      <div className="mkt-container home-control">
        <Reveal>
          <div className="home-head">
            <h2 id="home-how-title">Niets gaat naar buiten zonder jouw akkoord.</h2>
            <p>Mafix doet het voorbereidende werk. Wat er geplaatst of verstuurd wordt, bepaal jij.</p>
          </div>
          <ol className="home-steps">
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </Reveal>
        <Reveal delay={80} className="home-visual">
          <ControlDemo />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- The rest of the workspace ---------- */

const MODULES: { name: string; text: string; status?: string }[] = [
  { name: "Mafix Agent", text: "Vraag in gewone taal wat je nodig hebt, bijvoorbeeld content voor volgende week. De Agent zet het klaar als concept." },
  { name: "Inbox", text: "Klantgesprekken uit je gekoppelde kanalen op één plek, met hulp bij het antwoorden. Kanalen komen stap voor stap beschikbaar." },
  { name: "Contentkalender", text: "Posts, campagnes en afspraken per dag of week, met bij elk item de status." },
  { name: "Contacten", text: "Je klanten en e-mailcontacten, in groepen voor gerichte campagnes." },
  { name: "SEO Intelligence", text: "Een scan van je website met concrete verbeterpunten. Met Search Console zie je hoe je in Google gevonden wordt." },
  { name: "Inzichten", text: "Gemeten resultaten per kanaal, met uitleg over wat er gebeurt en wat je kunt doen." },
  { name: "Bibliotheek", text: "Je foto's, AI-beelden en logo's op één plek, klaar om opnieuw te gebruiken." },
  { name: "Google Ads", text: "Campagnecijfers en voorstellen om je budget in te zetten, die jij goedkeurt.", status: "In ontwikkeling" },
];

const INTEGRATIONS: { brand: Brand; name: string; use: string; soon?: boolean }[] = [
  { brand: "google_business", name: "Google Bedrijfsprofiel", use: "Reviews lezen en beantwoorden" },
  { brand: "instagram", name: "Instagram", use: "Posts en carrousels" },
  { brand: "gmail", name: "Gmail", use: "Mailen vanaf je eigen adres" },
  { brand: "google_calendar", name: "Google Agenda", use: "Afspraken in je kalender" },
  { brand: "search_console", name: "Search Console", use: "Vindbaarheid in Google" },
  { brand: "google_ads", name: "Google Ads", use: "Campagneresultaten", soon: true },
];

export function HomeWorkspace() {
  return (
    <section className="home-section" id="werkruimte" aria-labelledby="home-more-title">
      <div className="mkt-container">
        <div className="home-split" id="functies">
          <Reveal className="home-head">
            <h2 id="home-more-title">De rest van je marketing, in dezelfde werkruimte.</h2>
            <p>Wat je verder in Mafix vindt, zoals het vandaag werkt.</p>
          </Reveal>
          <Reveal>
            <ul className="home-modules">
              {MODULES.map((m) => (
                <li key={m.name}>
                  <h3>
                    {m.name}
                    {m.status && <em>{m.status}</em>}
                  </h3>
                  <p>{m.text}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
        <Reveal className="home-int">
          <div className="home-int-head" id="integraties">
            <h3>Koppelingen</h3>
            <p>Je koppelt je accounts één keer aan je werkruimte. Een aantal koppelingen wacht nog op goedkeuring van Google of Meta; in Mafix zie je per koppeling wat al werkt.</p>
          </div>
          <ul className="home-integrations">
            {INTEGRATIONS.map((it) => (
              <li key={it.name}>
                <span className="home-ico" aria-hidden="true">
                  <BrandIcon brand={it.brand} size={22} />
                </span>
                <span>
                  <strong>{it.name}</strong>
                  <small>{it.soon ? "In ontwikkeling" : it.use}</small>
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- Pricing teaser (all figures from src/lib/plans.ts) ---------- */

/* ---------- All in one workspace: what you would otherwise arrange apart ---------- */

const SI_LOGOS = { buffer: siBuffer, brevo: siBrevo, semrush: siSemrush } as const;

function ToolMark({ logo, name }: { logo: ToolLogo; name: string }) {
  if ("icon" in logo) {
    const icon = SI_LOGOS[logo.icon];
    return (
      <svg className="home-aio-logo" width={32} height={32} viewBox="-4 -4 32 32" role="img" aria-label={name}>
        <path d={icon.path} fill={"#" + icon.hex} />
      </svg>
    );
  }
  return (
    <span className="home-aio-logo is-mono" style={{ background: logo.color }} role="img" aria-label={name}>
      {logo.monogram}
    </span>
  );
}

// Prices of separate tools (see src/lib/tool-prices.ts for sources, the check
// date and the dollar rate) against one Mafix Growth subscription.
export function HomeAllInOne() {
  const growth = PLANS.growth;
  const times = Math.floor((TOOLS_TOTAL_EUR / growth.monthlyPrice) * 10) / 10;
  return (
    <section className="home-section home-aio" id="alles-in-een" aria-labelledby="home-aio-title">
      <div className="mkt-container">
        <Reveal className="home-head">
          <h2 id="home-aio-title">Alles in één werkruimte.</h2>
          <p>
            Wat je anders met {TOOL_PRICES.length} losse abonnementen regelt, doe je in Mafix op één plek. Geen gewissel tussen apps en logins: je merk, je content en je klanten staan bij elkaar.
          </p>
        </Reveal>
        <Reveal>
          <div className="home-aio-grid">
            <div className="home-aio-apart">
              <h3>Anders regel je het apart</h3>
              <ul>
                {TOOL_PRICES.map((t) => (
                  <li key={t.tool}>
                    <ToolMark logo={t.logo} name={t.tool} />
                    <span className="home-aio-tool">
                      <small>{t.task}</small>
                      <strong>{t.tool}</strong>
                    </span>
                    <span className="home-aio-price">{t.price}</span>
                  </li>
                ))}
              </ul>
              <p className="home-aio-total">
                <span>
                  {TOOL_PRICES.length} abonnementen, {TOOL_PRICES.length} logins
                </span>
                <strong>ca. <CountUp value={TOOLS_TOTAL_EUR} currency /> per maand</strong>
              </p>
            </div>
            <Tilt className="home-aio-mafix" max={4}>
              <h3>In Mafix {growth.name}</h3>
              <ul>
                {[...TOOL_PRICES.map((t) => t.task), ...ALSO_IN_MAFIX].map((task) => (
                  <li key={task}>
                    <Check size={15} aria-hidden="true" /> {task}
                  </li>
                ))}
              </ul>
              <p className="home-plan-price">
                <strong><CountUp value={growth.monthlyPrice} currency /></strong> per maand, exclusief btw
              </p>
              <p className="home-aio-win">
                Losse tools kosten ruim {String(times).replace(".", ",")}× zoveel. En je bent veel minder tijd kwijt: één werkruimte die je merk al kent.
              </p>
            </Tilt>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// Label per plan on the homepage cards.
const PLAN_BADGE: Record<string, string> = { starter: "Voordeligst", growth: "Meest gekozen", autopilot: "Beste keuze" };

const AVATAR_COLORS = ["#5b3fd6", "#0f766e", "#db2777", "#d97706", "#2563eb"];
const AVATAR_LETTERS = "ASMJL";

export function HomePricing() {
  return (
    <section className="home-section" id="prijzen" aria-labelledby="home-price-title">
      <div className="mkt-container">
        <Reveal className="home-head">
          <h2 id="home-price-title">Drie pakketten, maandelijks opzegbaar.</h2>
          <p>Prijzen per maand, exclusief btw. Nu met startactie: de eerste 3 maanden gratis.</p>
        </Reveal>
        <Reveal>
          <ul className="home-plans fx-stack">
            {PLAN_IDS.map((id) => {
              const p = PLANS[id];
              return (
                <li key={id} className={"home-plan-clickable" + (p.recommended ? " is-recommended" : "")}>
                  <div className="home-plan-top">
                    <h3>
                      <Link href="/pricing" className="home-plan-link">
                        {p.name}
                      </Link>
                    </h3>
                    <span className={"home-plan-badge is-" + id}>{PLAN_BADGE[id]}</span>
                  </div>
                  <p className="home-plan-for">{p.audience}</p>
                  <div className="fx-avatars" aria-label={p.users + (p.users === 1 ? " gebruiker" : " gebruikers")}>
                    {Array.from({ length: p.users }, (_, i) => (
                      <span key={i} style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }} aria-hidden="true">
                        {AVATAR_LETTERS[i]}
                      </span>
                    ))}
                    <small>
                      {p.users} {p.users === 1 ? "gebruiker" : "gebruikers"}
                    </small>
                  </div>
                  {startactieEnabled() ? (
                    <PromoPrice monthlyPrice={p.monthlyPrice} />
                  ) : (
                    <p className="home-plan-price">
                      <strong><CountUp value={p.monthlyPrice} currency /></strong> per maand
                    </p>
                  )}
                  <ul>
                    {p.highlights.slice(0, 4).map((h) => (
                      <li key={h}>
                        <Check size={15} aria-hidden="true" /> {h}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </Reveal>
        <div className="home-actions">
          <Link href="/pricing" className="mkt-btn mkt-btn-secondary">
            Bekijk de abonnementen
          </Link>
          <Link href="/pricing#vergelijk" className="home-link">
            Vergelijk alle functies <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------- Closing call to action, with the real onboarding ---------- */

const ONBOARDING = ["Je vraagt een demo of account aan", "We nemen persoonlijk contact op", "Je werkruimte gaat open en we helpen je op weg"];

export function HomeCta() {
  return (
    <section className="home-cta" aria-labelledby="home-cta-title">
      <div className="mkt-container home-cta-grid">
        <div>
          <h2 id="home-cta-title">Bekijk Mafix met je eigen bedrijf als voorbeeld.</h2>
          <p>In een persoonlijke demo van ongeveer 30 minuten laten we zien wat Mafix voor jouw zaak kan doen. Vrijblijvend.</p>
          <div className="home-cta-actions">
            <Link href="/demo" className="mkt-btn home-btn-light">
              Plan een demo <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link href="/aanvragen" className="home-link home-link-light">
              Account aanvragen <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <ol className="home-cta-steps" aria-label="Zo start je">
          {ONBOARDING.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}
