// Toegang tot Mafix: alleen de beheerder geeft die, eventueel met einddatum
// (workspaces.access_status / access_until / access_from, migratie
// 20261222120000_owner_access.sql). Dezelfde regel geldt voor de app, de AI en
// alle achtergrondtaken; de database past hem zelf ook toe in member_role().
import { amsterdamToUtc } from "./automation.ts";

export type AccessState = "active" | "pending" | "rejected" | "suspended" | "expired";
export type AccessRow = { access_status?: string | null; access_until?: string | null; access_from?: string | null };

/** The only text someone without access gets to see. */
export const NO_ACCESS_TEXT = "Je aanvraag is ontvangen. Je krijgt toegang zodra we die hebben goedgekeurd.";

export function accessState(w: AccessRow, now = Date.now()): AccessState {
  if (w.access_status !== "approved") return w.access_status === "rejected" || w.access_status === "suspended" ? w.access_status : "pending";
  if (!w.access_until) return "active";
  // An unreadable date counts as expired: never open by accident.
  return Date.parse(w.access_until) > now ? "active" : "expired";
}

/** The chosen last day counts in full (Dutch time). */
export function endOfDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return new Date(amsterdamToUtc(next + "T00:00")).toISOString();
}
/** Last day with access as YYYY-MM-DD (Dutch time), for showing and editing. */
export const lastDay = (until: string) => new Date(Date.parse(until) - 1000).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });

// Posts and e-mails whose moment passed while there was no access. They are
// marked, never sent later.
export const MISSED_POST = "Gemist: deze post is niet op het geplande moment geplaatst. Plaats hem nu of plan hem opnieuw in.";
export const MISSED_EMAIL = "Gemist: deze e-mail is niet op het geplande moment verstuurd. Kies een nieuw moment en keur hem opnieuw goed.";
export const isMissed = (reason?: string | null) => !!reason?.startsWith("Gemist:");
/** Planned before a moment and still not done. */
export const plannedBefore = (item: { status: string; date?: string }, before: number) => item.status === "scheduled" && !!item.date && amsterdamToUtc(item.date) < before;
/** A planned e-mail whose moment passed (15 minutes margin, like posts): shown as "Gemist". */
export const emailMissed = (c: { status: string; date?: string; reason?: string }, now = Date.now()) => (c.status === "blocked" && isMissed(c.reason)) || plannedBefore(c, now - 15 * 60_000);
