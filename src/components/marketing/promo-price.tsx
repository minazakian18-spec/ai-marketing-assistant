import { Gift } from "lucide-react";
import { euro } from "@/lib/plans";
import { STARTACTIE_LABEL, startactiePrice } from "@/lib/promo";

// Startactie bij een pakket: normale prijs doorgestreept, actieprijs, badge
// en wat de klant concreet betaalt. Waarden komen uit src/lib/promo.ts.
export function PromoPrice({ monthlyPrice }: { monthlyPrice: number }) {
  const a = startactiePrice(monthlyPrice);
  return (
    <div className="promo-price">
      <span className="promo-badge">
        <Gift size={14} aria-hidden="true" /> {STARTACTIE_LABEL}
      </span>
      <p className="promo-amount">
        <s aria-label={"Normaal " + euro(a.normal)}>{euro(a.normal)}</s> <strong>{euro(a.discounted)}</strong> <span>per maand</span>
      </p>
      <p className="promo-explain">
        Maand 1–{a.freeMonths}: {euro(0)}, daarna {euro(a.discounted)} p/m tot maand {a.untilMonth}, daarna {euro(a.normal)} p/m.
      </p>
    </div>
  );
}
