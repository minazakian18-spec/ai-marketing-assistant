import { ArrowRight, Gift } from "lucide-react";
import Link from "next/link";
import { Reveal } from "./reveal";
import { startactieEnabled } from "@/lib/promo";

// Startactie op de homepage: 3 maanden gratis bij jaarbetaling.
export function OfferBanner() {
  if (!startactieEnabled()) return null;
  return (
    <section className="mkt-container offer" id="actie" aria-labelledby="offer-title">
      <Reveal>
        <div className="offer-card">
          <span className="offer-icon" aria-hidden="true"><Gift size={28} /></span>
          <div className="offer-copy">
            <p className="offer-kicker">Startactie</p>
            <h2 id="offer-title" className="offer-title">
              <span className="offer-big">3 maanden gratis</span> bij jaarbetaling
            </h2>
            <p className="offer-text">
              Als nieuwe klant gebruik je Mafix eerst drie maanden gratis. Daarna start je jaarabonnement met 10% korting.
              Betaal je maandelijks, dan geldt meteen de reguliere maandprijs.
            </p>
          </div>
          <Link href="/#prijzen" className="mkt-btn mkt-btn-primary mkt-btn-lg offer-cta">
            Bekijk de prijzen <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
