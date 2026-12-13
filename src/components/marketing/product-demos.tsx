import Image from "next/image";
import { Bookmark, CalendarDays, Check, Clock, FileText, MessageCircle, MoreHorizontal, Send, Star, ToggleLeft } from "lucide-react";
import { BrandIcon } from "@/components/brand-icon";
import { InView } from "./in-view";
import { DemoLike } from "./demo-like";

// Product illustrations for the homepage. They mirror real Mafix screens; all
// names, reviews, posts and e-mails are illustrative examples and are labelled
// as such, never presented as customers or results.

function MafixMark({ size = 13 }: { size?: number }) {
  return <Image src="/mafix-mark.svg" alt="" width={size} height={size} unoptimized aria-hidden="true" />;
}

function Stars({ n = 5 }: { n?: number }) {
  return (
    <span className="hs-stars" aria-label={`${n} van 5 sterren`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} size={14} fill={i < n ? "currentColor" : "none"} aria-hidden="true" />
      ))}
    </span>
  );
}

export function ReviewDemo() {
  return (
    <InView className="hs-shot hs-review">
      <div className="hs-review-card">
        <div className="hs-review-top">
          <span className="hs-avatar" style={{ background: "#0f766e" }} aria-hidden="true">
            S
          </span>
          <span>
            <strong>Sanne de V.</strong>
            <small>2 dagen geleden</small>
          </span>
          <BrandIcon brand="google_reviews" size={18} title="Google-review" />
        </div>
        <Stars />
        <p>Heerlijke pizza en supersnel bezorgd. De truffelpizza is echt een aanrader, we komen zeker terug!</p>
      </div>
      <div className="hs-reply">
        <span className="hs-reply-label">
          <MafixMark /> Voorstel van Mafix
        </span>
        <p>
          <span className="hs-type">Wat leuk om te lezen, Sanne! Fijn dat de truffelpizza zo goed beviel.</span>{" "}
          <span className="hs-type hs-type-2">Tot de volgende keer, het team van Nonna Lucia</span>
        </p>
        <div className="hs-reply-actions" aria-hidden="true">
          <span className="is-primary">Plaatsen</span>
          <span>Bewerken</span>
        </div>
      </div>
      <span className="hs-sample">Voorbeeld</span>
    </InView>
  );
}

export function SocialDemo() {
  return (
    <InView className="hs-shot hs-social">
      <div className="hs-ig">
        <div className="hs-ig-head">
          <span className="hs-ig-ring">
            <Image src="/showcase/nonna-lucia.svg" alt="" width={30} height={30} unoptimized />
          </span>
          <span>
            <strong>trattoria.nonnalucia</strong>
            <small>Rotterdam</small>
          </span>
          <MoreHorizontal size={16} aria-hidden="true" />
        </div>
        <div className="hs-ig-media">
          <Image src="/showcase/social-pizza-post.svg" alt="Voorbeeldpost: het plan is één stukje pizza, de werkelijkheid is een hele pizza" width={400} height={400} unoptimized />
        </div>
        <div className="hs-ig-icons" aria-hidden="true">
          <DemoLike />
          <MessageCircle size={19} />
          <Send size={19} />
          <Bookmark size={19} className="hs-ig-save" />
        </div>
        <p className="hs-ig-caption">
          <strong>trattoria.nonnalucia</strong> We kennen het allemaal. 🍕 Elke maandag krijg je de tweede pizza voor de halve prijs. Tag je pizzamaatje!
          <span className="hs-ig-tags"> #pizzamaandag #rotterdam</span>
        </p>
      </div>
      <span className="hs-sample">Voorbeeld, niet gepubliceerd</span>
    </InView>
  );
}

export function EmailDemo() {
  return (
    <InView className="hs-shot hs-email">
      <div className="hs-mail">
        <div className="hs-mail-meta">
          <span>
            <small>Van</small> <span>Bakkerij De Korenaar</span>
          </span>
          <span>
            <small>Onderwerp</small> <strong>Dit weekend: verse croissants voor €1</strong>
          </span>
        </div>
        <div className="hs-mail-body">
          <div className="hs-mail-brand">
            <Image src="/showcase/de-korenaar.svg" alt="" width={34} height={34} unoptimized />
            <span>De Korenaar</span>
          </div>
          <Image className="hs-mail-hero" src="/showcase/newsletter-bakery.svg" alt="Illustratie van croissants en koffie" width={480} height={220} unoptimized />
          <h4>Ons weekendontbijt is terug</h4>
          <p>Zaterdag en zondag begin je de dag bij ons: roomboter&shy;croissants voor €1 bij elke koffie.</p>
          <span className="hs-mail-cta">Bekijk het weekendmenu</span>
        </div>
      </div>
      <span className="hs-sample">Voorbeeld</span>
    </InView>
  );
}

const WEEK: { day: string; item?: { label: string; status: "wait" | "ok" | "plan" } }[] = [
  { day: "ma", item: { label: "Post", status: "plan" } },
  { day: "di" },
  { day: "wo", item: { label: "Review", status: "ok" } },
  { day: "do", item: { label: "Mail", status: "wait" } },
  { day: "vr" },
  { day: "za", item: { label: "Post", status: "wait" } },
  { day: "zo" },
];
const STATUS = { wait: ["Wacht op goedkeuring", Clock], ok: ["Goedgekeurd", Check], plan: ["Ingepland", CalendarDays] } as const;

/** Calendar week, one item waiting for approval and auto-publish switched off. */
export function ControlDemo() {
  return (
    <InView className="hs-how-visual hs-control">
      <div className="hs-cal">
        <div className="hs-cal-head">
          <CalendarDays size={15} aria-hidden="true" /> Kalender · deze week
        </div>
        <ol className="hs-cal-week">
          {WEEK.map((d) => {
            const s = d.item && STATUS[d.item.status];
            const Icon = s?.[1];
            return (
              <li key={d.day}>
                <span className="hs-cal-day">{d.day}</span>
                {d.item && Icon && (
                  <span className={"hs-cal-item is-" + d.item.status} title={s[0]}>
                    <Icon size={11} aria-hidden="true" />
                    <span>{d.item.label}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="hs-approve">
        <FileText size={16} aria-hidden="true" />
        <span>
          <strong>Weekendmail</strong>
          <small>Wacht op goedkeuring</small>
        </span>
        <span className="hs-approve-btn">Goedkeuren</span>
      </div>
      <div className="hs-pref">
        <ToggleLeft size={22} aria-hidden="true" />
        <span>
          <strong>Automatisch publiceren</strong>
          <small>Uit: alles wacht op jouw akkoord</small>
        </span>
      </div>
      <span className="hs-sample">Voorbeeldweergave</span>
    </InView>
  );
}
