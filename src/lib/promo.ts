// Startactie (december 2026): 3 maanden gratis (maandelijks opzegbaar) en
// daarna 10% korting tot het eerste jaar om is. Eén plek voor site en Stripe.
// Uitzetten: STARTACTIE_ENABLED=0 in de omgevingsvariabelen.
export const STARTACTIE = {
  trialDays: 90,
  percentOff: 10,
  // Telt vanaf de start van het abonnement: 3 gratis + 9 maanden met korting.
  discountMonths: 12,
  couponId: "mafix-startactie-10",
} as const;

export function startactieEnabled(env: Record<string, string | undefined> = process.env) {
  return env.STARTACTIE_ENABLED !== "0";
}

// Alleen nieuwe klanten: wie al eens een abonnement had, krijgt geen tweede proefperiode.
export function startactieEligible(previousSubscriptions: number, enabled = startactieEnabled()) {
  return enabled && previousSubscriptions === 0;
}
