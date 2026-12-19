// Startactie: 3 maanden gratis bij jaarbetaling voor nieuwe klanten.
// De korting van 10% geldt voor de jaarprijs in src/lib/plans.ts.
// Uitzetten: STARTACTIE_ENABLED=0 in de omgevingsvariabelen.
export const STARTACTIE = {
  trialDays: 90,
} as const;
export const FREE_TRIAL_DAYS = 30;

export function freeTrialEnd(start = new Date()) {
  return new Date(start.getTime() + FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function startactieEnabled(env: Record<string, string | undefined> = process.env) {
  return env.STARTACTIE_ENABLED !== "0";
}

// Alleen nieuwe klanten: wie al eens een abonnement had, krijgt geen tweede proefperiode.
export function startactieEligible(previousSubscriptions: number, enabled = startactieEnabled()) {
  return enabled && previousSubscriptions === 0;
}

export const STARTACTIE_LABEL = `${Math.round(STARTACTIE.trialDays / 30)} maanden gratis bij jaarbetaling voor nieuwe klanten`;
