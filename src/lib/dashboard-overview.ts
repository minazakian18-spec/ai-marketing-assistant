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

/** How the source explains a missing number: not connected, a choice to make, or a hiccup. */
export function unavailableState(block: SourceBlock | undefined): { stateTitle: string; cta: string } {
  switch (block?.reasonCode) {
    case "not_connected": return { stateTitle: "Niet gekoppeld", cta: "Koppelen" };
    case "selection_required": return { stateTitle: "Keuze nodig", cta: "Kiezen" };
    case "access_lost": case "expired": return { stateTitle: "Opnieuw verbinden", cta: "Verbinding herstellen" };
    case "permission_missing": return { stateTitle: "Toestemming nodig", cta: "Toestemming bekijken" };
    case "approval_required": return { stateTitle: "Goedkeuring vereist", cta: "Status bekijken" };
    case "no_measurements": return { stateTitle: "Nog niets gemeten", cta: "Bekijken" };
    case "quota": case "temporary": case "unknown": case "unavailable":
      return { stateTitle: "Tijdelijk niet beschikbaar", cta: "Bekijken" };
  }
  const reason = block?.reason || "";
  if (!block || /^koppel/i.test(reason)) return { stateTitle: "Niet gekoppeld", cta: "Koppelen" };
  if (/^kies/i.test(reason)) return { stateTitle: "Keuze nodig", cta: "Kiezen" };
  return { stateTitle: "Tijdelijk niet beschikbaar", cta: "Bekijken" };
}
