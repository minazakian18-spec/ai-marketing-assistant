import { ArrowRight, Gift } from "lucide-react";
import { Reveal } from "./reveal";

// Startactie op de homepage: 3 maanden gratis bij maandbetaling.
// Jaarbetaling heeft 10% korting op de reguliere prijs.
export function OfferBanner() {
  return (
    <section className="mkt-container offer" id="actie" aria-labelledby="offer-title">
      <Reveal>
        <div className="offer-card">
          <span className="offer-icon" aria-hidden="true"><Gift size={28} /></span>
          <div className="offer-copy">
            <p className="offer-kicker">Startactie</p>
            <h2 id="offer-title" className="offer-title">
              <span className="offer-big">3 maanden gratis</span> bij maandbetaling
            </h2>
            <p className="offer-text">
              Probeer Mafix drie maanden zonder te betalen. Daarna betaal je de reguliere maandprijs.
              Kies je voor jaarlijks betalen, dan krijg je 10% korting op de jaarprijs.
            </p>
          </div>
          <a href="/#prijzen" className="mkt-btn mkt-btn-primary mkt-btn-lg offer-cta">
            Bekijk de prijzen <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>
      </Reveal>
    </section>
  );
}
