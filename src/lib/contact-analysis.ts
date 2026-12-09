import type { Contact } from "./types";
import { consentOf } from "./contact-segments.ts";

// Contact housekeeping without AI: duplicates, incomplete records, rule-based
// segments, tags, CSV export and table sorting. Pure functions, so they are
// shared by the browser (Contacten) and the tests. The AI analysis
// (/api/contacts/analyze) only proposes segments and tags on top of this; it
// never decides about duplicates or consent.

const DAY = 86400000;
const days = (iso: string | undefined, now: number) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / DAY)) : null;
};

export const fullName = (c: Contact) => [c.firstName, c.lastName].filter(Boolean).join(" ").trim();
export const phoneKey = (p?: string) => {
  const d = (p || "").replace(/\D/g, "");
  // 0612345678 and +31612345678 are the same number.
  return d.length >= 8 ? d.replace(/^(00)?31/, "0").slice(-9) : "";
};
export const lastActivity = (c: Contact) => c.lastActivityAt || c.newsletter?.subscribedAt || c.createdAt;

/** Segments Mavix e-mail marketing already understands (segmentForGroup in contact-data.ts). */
export const ANALYSIS_SEGMENTS = ["Nieuw", "Vaste klanten", "Inactief", "Klant"] as const;
export type AnalysisSegment = (typeof ANALYSIS_SEGMENTS)[number];
export const SEGMENT_HELP: Record<AnalysisSegment, string> = {
  Nieuw: "Toegevoegd in de afgelopen 30 dagen",
  "Vaste klanten": "Al langer klant en recent nog actief",
  Inactief: "Al meer dan 90 dagen geen activiteit",
  Klant: "Klant, maar (nog) niet vast",
};

/**
 * Rule-based segment for one contact, from data Mavix actually stores:
 * added within 30 days = Nieuw; no activity for 90+ days = Inactief; known
 * for 180+ days and active within 60 = Vaste klanten; otherwise Klant.
 */
export function ruleSegment(c: Contact, now = Date.now()): AnalysisSegment {
  const age = days(c.createdAt, now) ?? 0;
  const idle = days(lastActivity(c), now) ?? age;
  if (age <= 30) return "Nieuw";
  if (idle > 90) return "Inactief";
  if (age >= 180 && idle <= 60) return "Vaste klanten";
  return "Klant";
}

export type DuplicateGroup = { reason: "email" | "phone" | "name"; ids: string[] };

/** Groups of contacts that are probably the same person (same e-mail, phone or full name). */
export function findDuplicates(contacts: Contact[]): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const taken = new Set<string>();
  const by = (reason: DuplicateGroup["reason"], key: (c: Contact) => string) => {
    const map = new Map<string, string[]>();
    for (const c of contacts) {
      if (taken.has(c.id)) continue;
      const k = key(c);
      if (k) map.set(k, [...(map.get(k) || []), c.id]);
    }
    for (const ids of map.values())
      if (ids.length > 1) {
        groups.push({ reason, ids });
        ids.forEach((id) => taken.add(id));
      }
  };
  by("email", (c) => c.email.trim().toLowerCase());
  by("phone", (c) => phoneKey(c.phone));
  by("name", (c) => {
    const n = fullName(c).toLowerCase().replace(/\s+/g, " ");
    // Only full names: two people called "Sanne" are not a duplicate.
    return n.includes(" ") ? n : "";
  });
  return groups;
}

export type Incomplete = { id: string; missing: ("naam" | "telefoon" | "toestemming")[] };

/** Contacts missing a name, a phone number or provable marketing consent. */
export function findIncomplete(contacts: Contact[]): Incomplete[] {
  return contacts
    .map((c) => {
      const missing: Incomplete["missing"] = [];
      if (!fullName(c)) missing.push("naam");
      if (!phoneKey(c.phone)) missing.push("telefoon");
      if (consentOf(c) !== "proven") missing.push("toestemming");
      return { id: c.id, missing };
    })
    .filter((x) => x.missing.includes("naam") || x.missing.length >= 2);
}

/**
 * Merges a duplicate group into one contact. The primary is the contact with
 * newsletter proof (if any), else the oldest; it keeps its own e-mail, status
 * and consent. Empty fields are filled from the others, tags are combined.
 * Returns null when two contacts both carry a newsletter record: those stay
 * separate, so no consent evidence is lost.
 */
export function mergeGroup(contacts: Contact[]): { keep: Contact; remove: string[] } | null {
  if (contacts.length < 2) return null;
  if (contacts.filter((c) => c.newsletter).length > 1) return null;
  const sorted = [...contacts].sort((a, b) => (a.newsletter ? -1 : b.newsletter ? 1 : Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  const [primary, ...rest] = sorted;
  const keep: Contact = { ...primary };
  for (const other of rest) {
    for (const k of ["firstName", "lastName", "phone", "company", "group", "origin"] as const) {
      const v = (other[k] || "").trim();
      if (!(keep[k] || "").trim() && v) keep[k] = v;
    }
  }
  const tags = [...new Set(sorted.flatMap((c) => c.tags || []))].slice(0, 20);
  if (tags.length) keep.tags = tags;
  const activity = sorted.map(lastActivity).sort().pop();
  if (activity && activity !== keep.createdAt) keep.lastActivityAt = activity;
  // A newer unsubscribe always wins: never turn an unsubscribe back on.
  if (rest.some((c) => c.status === "Uitgeschreven")) keep.status = "Uitgeschreven";
  return { keep, remove: rest.map((c) => c.id) };
}

export const cleanTag = (t: string) => t.trim().replace(/\s+/g, " ").slice(0, 40);
export function addTag(c: Contact, tag: string): Contact {
  const t = cleanTag(tag);
  if (!t) return c;
  const tags = c.tags || [];
  if (tags.some((x) => x.toLowerCase() === t.toLowerCase()) || tags.length >= 20) return c;
  return { ...c, tags: [...tags, t] };
}
export const distinctTags = (contacts: Contact[]) =>
  [...new Set(contacts.flatMap((c) => c.tags || []))].sort((a, b) => a.localeCompare(b, "nl"));

/** Marketing permission in one word, for the table and the export. */
export function optInLabel(c: Contact) {
  const k = consentOf(c);
  return k === "proven" ? "Ja" : k === "pending" ? "In afwachting" : k === "none" ? "Afgemeld" : "Nee";
}

// CSV for Excel (semicolon, BOM); formula-like cells are escaped so a name
// such as "=HYPERLINK(...)" is shown as text instead of being executed.
const cell = (v: string) => {
  let s = v.replace(/\r?\n/g, " ");
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return /[";]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function contactsCsv(contacts: Contact[], sourceName: (c: Contact) => string) {
  const head = ["Voornaam", "Achternaam", "E-mailadres", "Telefoon", "Bedrijf", "Segment", "Tags", "Bron", "Marketingtoestemming", "Toegevoegd op", "Laatste activiteit"];
  const rows = contacts.map((c) => [c.firstName, c.lastName, c.email, c.phone || "", c.company || "", c.group || "", (c.tags || []).join(", "), sourceName(c), optInLabel(c), c.createdAt.slice(0, 10), lastActivity(c).slice(0, 10)]);
  return "﻿" + [head, ...rows].map((r) => r.map((v) => cell(String(v ?? ""))).join(";")).join("\r\n");
}

export type SortKey = "name" | "email" | "phone" | "group" | "source" | "createdAt" | "activity";
export function sortContacts(list: Contact[], key: SortKey, dir: "asc" | "desc", sourceName: (c: Contact) => string) {
  const val = (c: Contact) =>
    key === "name" ? fullName(c) || c.email : key === "email" ? c.email : key === "phone" ? c.phone || "" : key === "group" ? c.group || (c.tags || [])[0] || "" : key === "source" ? sourceName(c) : key === "createdAt" ? c.createdAt : lastActivity(c);
  const sign = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = val(a),
      y = val(b);
    // Empty values always last.
    if (!x !== !y) return x ? -1 : 1;
    return sign * x.localeCompare(y, "nl", { sensitivity: "base" });
  });
}

export const MAX_AI_CONTACTS = 300;
/** Features sent to the AI: no names, e-mail addresses or phone numbers. */
export function analysisFeatures(contacts: Contact[], sourceName: (c: Contact) => string, now = Date.now()) {
  // At most 300 per request (input and output budget); the rest keep the rule-based proposal.
  return contacts.slice(0, MAX_AI_CONTACTS).map((c, i) => ({
    i,
    days_since_added: days(c.createdAt, now),
    days_since_activity: days(lastActivity(c), now),
    source: sourceName(c),
    segment: c.group || null,
    tags: c.tags || [],
    has_company: !!c.company,
    marketing_opt_in: consentOf(c) === "proven",
  }));
}
