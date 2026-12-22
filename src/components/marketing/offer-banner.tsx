import { ArrowRight, KeyRound } from "lucide-react";
import Link from "next/link";
import { Reveal } from "./reveal";

// Toegang aanvragen op de homepage: niemand start zonder goedkeuring.
export function OfferBanner() {
  return (
    <section className="mkt-container offer" id="toegang" aria-labelledby="offer-title">
      <Reveal>
        <div className="offer-card">
          <span className="offer-icon" aria-hidden="true"><KeyRound size={28} /></span>
          <div className="offer-copy">
            <p className="offer-kicker">Persoonlijk beoordeeld</p>
            <h2 id="offer-title" className="offer-title">
              <span className="offer-big">Vraag toegang aan</span>
            </h2>
            <p className="offer-text">
              We beoordelen elke aanvraag persoonlijk. Je krijgt toegang zodra we die hebben goedgekeurd. Bij jaarbetaling krijg je 10% korting.
            </p>
          </div>
          <Link href="/aanvragen" className="mkt-btn mkt-btn-primary mkt-btn-lg offer-cta">
            Toegang aanvragen <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
