// One message about the start, the same everywhere on the site: Mafix is in a
// closed beta; taking part is free and starts with a request for access.
// Change PROMO_TEXT when paid plans open; nothing else needs to change.
const PROMO_TEXT = "Startactie: 3 maanden gratis + 10% korting op je eerste jaar.";

export function PromoLine() {
  if (!PROMO_TEXT) return null;
  return <p className="mkt-promo-line fx-shimmer">{PROMO_TEXT}</p>;
}
