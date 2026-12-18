import { Gift } from "lucide-react";
import { euro } from "@/lib/plans";
import { STARTACTIE_LABEL, startactiePrice } from "@/lib/promo";

// Startactie bij maandbetaling: proefperiode en de reguliere maandprijs.
export function PromoPrice({ monthlyPrice }: { monthlyPrice: number }) {
  const a = startactiePrice(monthlyPrice);
  return (
    <div className="promo-price">
      <span className="promo-badge">
        <Gift size={14} aria-hidden="true" /> {STARTACTIE_LABEL}
      </span>
      <p className="promo-amount">
        <strong>{euro(a.normal)}</strong> <span>per maand na de proefperiode</span>
      </p>
      <p className="promo-explain">
        Maand 1–{a.freeMonths}: {euro(0)}, daarna {euro(a.normal)} per maand.
      </p>
    </div>
  );
}
