import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { AskMafixButton } from "./ask-mafix-button";
import { Reveal } from "./reveal";
import { PLAN_IDS, PLANS, euro } from "@/lib/plans";

export type FaqItem = { q: string; a: string; link?: { href: string; label: string } };

const prices = PLAN_IDS.map((id) => `${PLANS[id].name} ${euro(PLANS[id].monthlyPrice)}`).join(", ");
const users = PLAN_IDS.map((id) => `${PLANS[id].name} ${PLANS[id].users}`).join(", ");

// Homepage FAQ. Answers describe what works today and say plainly what is
// still waiting for approval by Google or Meta, without dropping the plan.
export const generalFaq: FaqItem[] = [
  {
    q: "Wat is Mafix precies?",
    a: "Mafix is een AI-marketingwerkruimte voor ondernemers. Je beantwoordt er Google-reviews, maakt en plant Instagram-content, schrijft e-mailcampagnes en houdt je resultaten bij. De AI bereidt het werk voor op basis van jouw Brand Hub; jij beslist wat er gebeurt.",
    link: { href: "/#product", label: "Bekijk het product" },
  },
  {
    q: "Voor welke bedrijven is Mafix geschikt?",
    a: "Voor kleine en middelgrote bedrijven zonder eigen marketingafdeling: restaurants, winkels, salons, sportscholen, praktijken en andere lokale dienstverleners. Mafix is gemaakt voor ondernemers die hun marketing goed willen doen, maar er niet elke dag uren aan kunnen besteden.",
    link: { href: "/#voor-wie", label: "Voor wie is Mafix" },
  },
  {
    q: "Welke marketingkanalen kan ik beheren?",
    a: "Google-reviews, Instagram (posts, AI-afbeeldingen en carrousels), e-mailmarketing en klantgesprekken in je Inbox. Daarnaast helpen SEO Intelligence en Inzichten je met vindbaarheid en resultaten. Google Ads is in ontwikkeling.",
    link: { href: "/#functies", label: "Alle functies" },
  },
  {
    q: "Kan ik mijn bestaande accounts koppelen?",
    a: "Ja. Je koppelt onder meer je Google Bedrijfsprofiel, Gmail, Google Agenda, Search Console en Instagram aan je werkruimte. Een aantal koppelingen wacht nog op goedkeuring van Google of Meta; in Mafix zie je per koppeling of hij al actief is. Tot die tijd plan je content in Mafix en plaats je die zelf.",
    link: { href: "/#integraties", label: "Bekijk de koppelingen" },
  },
  {
    q: "Heb ik technische kennis nodig?",
    a: "Nee. Je werkt met gewone formulieren en knoppen, en je kunt de Mafix Agent in gewone taal vragen wat je wilt. Bij de start helpen we je persoonlijk met je Brand Hub en je eerste koppelingen.",
    link: { href: "/demo", label: "Plan een demo" },
  },
  {
    q: "Hoe leert Mafix mijn bedrijf kennen?",
    a: "Via de Brand Hub. Daarin leg je vast wat je doet, voor wie, hoe je klinkt, welke producten je hebt, wat je doelen zijn en wat Mafix wel of niet mag zeggen. Elke AI-functie gebruikt die informatie, zodat je content consistent en herkenbaar blijft.",
    link: { href: "/#brand-hub", label: "Over de Brand Hub" },
  },
  {
    q: "Kan ik AI-content controleren voordat deze wordt gebruikt?",
    a: "Ja. Wat Mafix maakt, komt eerst als concept bij jou binnen. Je leest het, past het aan of keurt het goed. Pas daarna wordt het ingepland of verstuurd.",
    link: { href: "/#hoe-het-werkt", label: "Zo werkt het" },
  },
  {
    q: "Kan Mafix automatisch taken uitvoeren?",
    a: "Je kiest zelf hoeveel Mafix doet. In Assist werkt Mafix alleen als jij een opdracht geeft. Met Auto Create bereidt Mafix volgens je planning zelf concepten voor die op je goedkeuring wachten; die functie is nu als voorbeeld te bekijken en wordt verder uitgebouwd. Volledig automatisch publiceren volgt zodra de koppelingen met Google en Meta zijn goedgekeurd, en altijd binnen de regels die jij instelt.",
    link: { href: "/#hoe-het-werkt", label: "Zo werkt het" },
  },
  {
    q: "Hoe werkt de contentkalender?",
    a: "In de kalender zie je al je posts, campagnes en afspraken per dag of week. Bij elk item staat de status: concept, wacht op goedkeuring, goedgekeurd of ingepland. Je verplaatst items, opent ze om ze te bewerken en ziet in één oogopslag waar nog gaten zitten.",
    link: { href: "/#werkruimte", label: "Bekijk de werkruimte" },
  },
  {
    q: "Kan ik meerdere medewerkers of locaties beheren?",
    a: `Je nodigt collega's uit met een eigen rol: eigenaar, beheerder of lid. Het aantal gebruikers hangt af van je pakket (${users}). Elke werkruimte hoort bij één bedrijf; heb je meerdere vestigingen, neem dan contact op, dan bekijken we samen wat het beste werkt.`,
    link: { href: "/pricing", label: "Vergelijk de pakketten" },
  },
  {
    q: "Hoe werken de abonnementen?",
    a: `Er zijn drie pakketten: ${prices} per maand, excl. btw. Elk pakket heeft een maandtegoed aan AI-credits en een maximum per functie. Je zegt maandelijks op. Tijdens de besloten beta betalen deelnemers niets.`,
    link: { href: "/pricing", label: "Bekijk de prijzen" },
  },
  {
    q: "Zijn er extra kosten voor externe platformen?",
    a: "Mafix rekent zelf geen extra kosten voor koppelingen. Kosten die je bij een ander platform maakt, zoals advertentiebudget, betaal je rechtstreeks aan dat platform.",
    link: { href: "/pricing", label: "Bekijk de prijzen" },
  },
  {
    q: "Hoe veilig zijn mijn bedrijfsgegevens?",
    a: "Elke werkruimte is afgeschermd: je ziet en bewerkt alleen de gegevens van je eigen bedrijf. Foto's staan in privéopslag en worden alleen via tijdelijke, beveiligde links getoond. Hoe we met gegevens omgaan, lees je in ons privacybeleid.",
    link: { href: "/privacy", label: "Lees het privacybeleid" },
  },
  {
    q: "Kan ik op elk moment opzeggen?",
    a: "Ja. Elk abonnement is maandelijks opzegbaar, zonder opzegkosten.",
    link: { href: "/voorwaarden", label: "Lees de voorwaarden" },
  },
  {
    q: "Kan ik eerst een demo aanvragen?",
    a: "Graag zelfs. Vraag een demo aan en we laten in een persoonlijk gesprek zien hoe Mafix werkt voor jouw bedrijf. Daarna beslis je of je wilt starten; we zetten je werkruimte dan samen met je klaar.",
    link: { href: "/demo", label: "Demo aanvragen" },
  },
];

// The homepage shows only the questions a first-time visitor asks; the rest
// is on /faq.
const HOME_QUESTIONS = ["Wat is Mafix precies?", "Voor welke bedrijven is Mafix geschikt?", "Kan ik AI-content controleren voordat deze wordt gebruikt?", "Hoe werken de abonnementen?", "Kan ik eerst een demo aanvragen?"];
export const homeFaq: FaqItem[] = HOME_QUESTIONS.map((q) => generalFaq.find((f) => f.q === q)!);

// layout "split" (homepage): heading on the left, questions on the right.
export function Faq({ items = generalFaq, heading = "Veelgestelde vragen", layout = "stacked", allLink = false }: { items?: FaqItem[]; heading?: string; layout?: "stacked" | "split"; allLink?: boolean }) {
  const split = layout === "split";
  return (
    <section className="mkt-section" id="faq">
      <div className={"mkt-container fq" + (split ? " fq-split" : "")}>
        <Reveal className="fq-head">
          {!split && <span className="mkt-eyebrow">Vragen</span>}
          <h2 className="mkt-h2">{heading}</h2>
          <p>Staat je vraag er niet bij? Vraag het direct aan Mafix, of plan een demo en stel hem persoonlijk.</p>
          <div className="fq-actions">
            {allLink && (
              <Link href="/faq" className="mkt-btn mkt-btn-secondary">
                Alle vragen (FAQ)
              </Link>
            )}
            <AskMafixButton />
          </div>
        </Reveal>
        <Reveal>
          <div className="mkt-faq fq-list">
            {items.map((item) => (
              <details className="mkt-faq-item fq-item" key={item.q}>
                <summary>
                  <span>{item.q}</span>
                  <Plus size={18} aria-hidden="true" />
                </summary>
                <div className="fq-answer">
                  <p>{item.a}</p>
                  {item.link && (
                    <Link href={item.link.href} className="fq-link">
                      {item.link.label} <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
