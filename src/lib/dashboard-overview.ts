// Pure helpers for the dashboard "Overzicht" cards (also used by tests).
import type { SourceBlock } from "./insights";

/**
 * This month up to now, and the same stretch of last month (the 1st up to
 * the same day and time), so a running month is never compared with a
 * complete one.
 */
export function monthToDate(times: number[], now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const prevEnd = Math.min(new Date(now.getFullYear(), now.getMonth() - 1, now.getDate(), now.getHours(), now.getMinutes()).getTime(), start);
  const at = now.getTime();
  return {
    value: times.filter((t) => t >= start && t <= at).length,
    previous: times.filter((t) => t >= prevStart && t < prevEnd).length,
  };
}

/**
 * How the source explains a missing number. The typed reasonCode from
 * /api/insights is leading; the reason text is only a fallback for an older
 * server that does not send one yet.
 */
export function unavailableState(block: SourceBlock | undefined): { stateTitle: string; cta: string } {
  const code = block?.reasonCode;
  const reason = block?.reason || "";
  if (!block || code === "not_connected" || (!code && /^koppel/i.test(reason))) return { stateTitle: "Niet gekoppeld", cta: "Koppelen" };
  if (code === "selection_required" || (!code && /^kies/i.test(reason))) return { stateTitle: "Keuze nodig", cta: "Kiezen" };
  if (code === "permission_missing") return { stateTitle: "Toestemming nodig", cta: "Toestemming geven" };
  if (code === "expired" || code === "access_lost") return { stateTitle: "Opnieuw verbinden", cta: "Opnieuw verbinden" };
  if (code === "approval_required") return { stateTitle: "Wacht op goedkeuring", cta: "Bekijken" };
  if (code === "quota") return { stateTitle: "Limiet bereikt", cta: "Bekijken" };
  return { stateTitle: "Tijdelijk niet beschikbaar", cta: "Bekijken" };
}

/** The dashboard metric the server computes itself, if this server already sends it. */
export type ServerDashboard = { activeCampaigns?: { value: number; previous: number | null; asOf: string; source: string } };
