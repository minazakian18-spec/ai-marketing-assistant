// One message about the start, the same everywhere on the site: Mafix is in a
// closed beta; taking part is free and starts with a request for access.
// Change PROMO_TEXT when paid plans open; nothing else needs to change.
import { startactieEnabled } from "@/lib/promo";

export function PromoLine() {
  return <p className="mkt-promo-line fx-shimmer">{startactieEnabled() ? "Probeer 1 maand gratis. Jaarlijks: 3 maanden gratis en 10% korting. Maandelijks: reguliere prijs." : "Probeer 1 maand gratis. Jaarlijks: 10% korting. Maandelijks: reguliere prijs."}</p>;
}
