// Startactie (december 2026): 3 maanden gratis bij maandbetaling.
// De korting van 10% geldt voor de jaarprijs in src/lib/plans.ts.
// Uitzetten: STARTACTIE_ENABLED=0 in de omgevingsvariabelen.
export const STARTACTIE = {
  trialDays: 90,
} as const;

export function startactieEnabled(env: Record<string, string | undefined> = process.env) {
  return env.STARTACTIE_ENABLED !== "0";
}

// Alleen nieuwe klanten: wie al eens een abonnement had, krijgt geen tweede proefperiode.
export function startactieEligible(previousSubscriptions: number, enabled = startactieEnabled()) {
  return enabled && previousSubscriptions === 0;
}

export const STARTACTIE_LABEL = `${Math.round(STARTACTIE.trialDays / 30)} maanden gratis`;

/** Wat de klant betaalt met de maandelijkse startactie. */
export function startactiePrice(monthlyPrice: number) {
  const freeMonths = Math.round(STARTACTIE.trialDays / 30);
  return { freeMonths, normal: monthlyPrice };
}
