import type { Contact } from "./types";

export function sampleContacts(): Contact[] {
  const base = new Date("2026-01-15T09:00:00").toISOString();
  return [
    {
      id: "contact-sample-1",
      firstName: "Sanne",
      lastName: "de Vries",
      email: "sanne@example.test",
      group: "Nieuwsbrieflezers",
      status: "Ingeschreven",
      source: "sample",
      createdAt: base,
    },
    {
      id: "contact-sample-2",
      firstName: "Daan",
      lastName: "Bakker",
      email: "daan@example.test",
      group: "Vaste klanten",
      status: "Ingeschreven",
      source: "sample",
      createdAt: base,
    },
    {
      id: "contact-sample-3",
      firstName: "Noor",
      lastName: "Jansen",
      email: "noor@example.test",
      group: "Nieuwsbrieflezers",
      status: "Niet bevestigd",
      source: "sample",
      createdAt: base,
    },
    {
      id: "contact-sample-4",
      firstName: "Milan",
      lastName: "Visser",
      email: "milan@example.test",
      group: "Vaste klanten",
      status: "Uitgeschreven",
      source: "sample",
      createdAt: base,
    },
  ];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function contactValid(c: Record<string, unknown>): boolean {
  return !!(
    c &&
    ["id", "firstName", "lastName", "email", "createdAt"].every(
      (k) => typeof c[k] === "string",
    ) &&
    EMAIL_RE.test(String(c.email)) &&
    ["Ingeschreven", "Niet bevestigd", "Uitgeschreven"].includes(
      String(c.status),
    ) &&
    ["manual", "import", "sample", "newsletter", "sync"].includes(String(c.source)) &&
    (c.sourceId === undefined || (typeof c.sourceId === "string" && c.sourceId.length <= 64)) &&
    (c.tags === undefined || (Array.isArray(c.tags) && c.tags.length <= 20 && c.tags.every((t) => typeof t === "string" && t.length > 0 && t.length <= 40))) &&
    (c.lastActivityAt === undefined || typeof c.lastActivityAt === "string") &&
    (c.phone === undefined || typeof c.phone === "string") &&
    (c.company === undefined || typeof c.company === "string") &&
    (c.group === undefined || typeof c.group === "string") &&
    (c.origin === undefined || (typeof c.origin === "string" && c.origin.length > 0 && c.origin.length <= 60)) &&
    (c.newsletter === undefined || newsletterValid(c.newsletter))
  );
}

function newsletterValid(n: unknown) {
  const v = n as Record<string, unknown> | null;
  return (
    !!v &&
    typeof v === "object" &&
    typeof v.subscriberId === "string" &&
    ["pending", "subscribed", "unsubscribed"].includes(String(v.status)) &&
    typeof v.source === "string" &&
    ["subscribedAt", "unsubscribedAt", "privacyPolicyVersion"].every((k) => v[k] === undefined || typeof v[k] === "string")
  );
}

export function contactName(c: Contact) {
  return [c.firstName, c.lastName].filter(Boolean).join(" ").trim() || c.email;
}

export function distinctGroups(contacts: Contact[]) {
  return [...new Set(contacts.map((c) => c.group).filter(Boolean))] as string[];
}

// Legacy autopilot targeting segments. These names are validated against
// persisted workspaces (see email-model.ts), so the list itself must stay
// stable; only the underlying contact data behind `recipients()` is live.
export const segments = [
  "Alle contacten",
  "Nieuwe klanten",
  "VIP klanten",
  "Inactief 60+ dagen",
  "Recente kopers",
  "Nieuwsbriefabonnees",
] as const;
export type Segment = (typeof segments)[number];

// `recipients`/`emailReadiness` etc. are called from many places (autopilot
// targeting, campaign previews, simulation) that only know a segment name,
// not the current workspace. Rather than threading the live contact list
// through every one of those call sites, WorkspaceProvider keeps this module
// in sync with the real, persisted contacts via `syncContacts`. Falls back to
// the sample set so code (and tests) that never renders the app still behaves
// exactly like the previous static mock data.
let liveContacts: Contact[] = sampleContacts();
export function syncContacts(contacts: Contact[]) {
  liveContacts = contacts;
}
export function allContacts() {
  return liveContacts;
}
const groupToSegment: Record<string, Segment> = {
  Nieuw: "Nieuwe klanten",
  "Vaste klanten": "VIP klanten",
  Inactief: "Inactief 60+ dagen",
  Klant: "Recente kopers",
  Nieuwsbrieflezers: "Nieuwsbriefabonnees",
};
export function segmentForGroup(group?: string): Segment {
  if (!group) return "Alle contacten";
  if (groupToSegment[group]) return groupToSegment[group];
  if ((segments as readonly string[]).includes(group)) return group as Segment;
  return "Alle contacten";
}

/**
 * The audience id the e-mail wizard understands for a Contacts filter: a
 * built-in segment by its stored name, an own segment by its group name, a
 * tag as "tag:Naam". "Alle contacten" only when nothing was chosen.
 */
export function audienceForFilter(filter?: string): string {
  const f = (filter || "").trim();
  if (!f || f === "all" || f === "none") return "Alle contacten";
  if (f.startsWith("tag:")) return f;
  if (groupToSegment[f]) return groupToSegment[f];
  return f;
}

export function recipients(audience: string): typeof liveContacts {
  const parts = audience.split(" + ").map((x) => x.trim()).filter(Boolean);
  if (parts.length > 1) {
    const seen = new Set<string>();
    return parts.flatMap((p) => recipients(p)).filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
  }
  const segment = parts[0] || "Alle contacten";
  return liveContacts.filter(
    (c) =>
      c.status === "Ingeschreven" &&
      (segment === "Alle contacten" ||
        (segment === "Nieuwe klanten" && c.group === "Nieuw") ||
        (segment === "VIP klanten" && c.group === "Vaste klanten") ||
        (segment === "Inactief 60+ dagen" && c.group === "Inactief") ||
        (segment === "Recente kopers" && c.group === "Klant") ||
        (segment === "Nieuwsbriefabonnees" &&
          c.group === "Nieuwsbrieflezers") ||
        (segment.startsWith("tag:") && (c.tags || []).includes(segment.slice(4))) ||
        c.group === segment),
  );
}
