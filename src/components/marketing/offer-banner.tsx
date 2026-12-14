import Link from "next/link";
import { ArrowRight, Gift } from "lucide-react";
import { Reveal } from "./reveal";

// Startactie op de homepage: 3 maanden gratis (maandelijks opzegbaar) en
// daarna 10% korting in het eerste jaar. Pas de tekst hier aan als de actie stopt.
export function OfferBanner() {
  return (
    <section className="mkt-container offer" id="actie" aria-labelledby="offer-title">
      <Reveal>
        <div className="offer-card">
          <span className="offer-icon" aria-hidden="true"><Gift size={28} /></span>
          <div className="offer-copy">
            <p className="offer-kicker">Startactie</p>
            <h2 id="offer-title" className="offer-title">
              <span className="offer-big">3 maanden gratis</span> + 10% korting op je eerste jaar
            </h2>
            <p className="offer-text">
              Probeer Mafix drie maanden zonder te betalen. Niet tevreden? Gewoon opzeggen, je betaalt niets. Blijf je, dan
              krijg je de rest van het eerste jaar 10% korting op elk pakket.
            </p>
          </div>
          <Link href="/demo" className="mkt-btn mkt-btn-primary mkt-btn-lg offer-cta">
            Claim je korting <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
