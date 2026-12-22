import type { Contact } from "./types";

export type MafixField =
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "company"
  | "group";

export const mafixFields: MafixField[] = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "company",
  "group",
];

export const mafixFieldLabel: Record<MafixField, string> = {
  firstName: "Voornaam",
  lastName: "Achternaam",
  email: "E-mailadres",
  phone: "Telefoonnummer",
  company: "Bedrijf",
  group: "Tag / groep",
};

export type ParsedSheet = {
  headers: string[];
  rows: string[][];
};

// Limits against files that freeze the browser: a small Excel file (a zip) can
// unpack to gigabytes, so the declared unpacked size is checked first.
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 20_000;
export const IMPORT_MAX_COLUMNS = 100;
const UNZIPPED_MAX = 200 * 1024 * 1024;
export class ImportLimitError extends Error {}

/** Declared unpacked size of a zip, from its central directory; Infinity when unreadable. */
export function unzippedSize(buffer: ArrayBuffer): number {
  const v = new DataView(buffer);
  if (v.byteLength < 22 || v.getUint32(0, true) !== 0x04034b50) return 0; // not a zip (.csv, .xls)
  let end = v.byteLength - 22;
  const stop = Math.max(0, end - 65_535);
  while (end >= stop && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop) return Infinity;
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true), total = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > v.byteLength || v.getUint32(at, true) !== 0x02014b50) return Infinity;
    total += v.getUint32(at + 24, true);
    at += 46 + v.getUint16(at + 28, true) + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return total;
}

export async function parseContactFile(file: File): Promise<ParsedSheet> {
  if (file.size > IMPORT_MAX_BYTES) throw new ImportLimitError("Dit bestand is te groot. Importeer maximaal 10 MB per keer.");
  // Loaded only when someone picks a file: the spreadsheet library is the
  // largest part of the Contacts page otherwise (measured: 309 → 187 KB of
  // compressed JavaScript on first load).
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  if (unzippedSize(buffer) > UNZIPPED_MAX) throw new ImportLimitError("Dit bestand is uitgepakt te groot of beschadigd. Bewaar het opnieuw als .csv en probeer het nog eens.");
  const workbook = XLSX.read(buffer, { type: "array", sheetRows: IMPORT_MAX_ROWS + 2, cellFormula: false, cellHTML: false, bookVBA: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return { headers: [], rows: [] };
  const sheet = workbook.Sheets[sheetName];
  const raw: unknown[][] = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
  if (!raw.length) return { headers: [], rows: [] };
  // Never import a part of the list without saying so.
  if (raw.length > IMPORT_MAX_ROWS + 1) throw new ImportLimitError("Dit bestand heeft meer dan 20.000 rijen. Splits het in kleinere bestanden.");
  if (raw[0].length > IMPORT_MAX_COLUMNS) throw new ImportLimitError("Dit bestand heeft meer dan 100 kolommen. Laat alleen de kolommen staan die je nodig hebt.");
  const headers = raw[0].map((h) => String(h ?? "").trim());
  const dataRows = raw
    .slice(1)
    .filter((row) => row.some((cell) => String(cell ?? "").trim()));
  return {
    headers,
    rows: dataRows.map((row) =>
      headers.map((_, i) => String(row[i] ?? "").trim()),
    ),
  };
}

const guessRules: [RegExp, MafixField][] = [
  [/e[-\s]?mail/i, "email"],
  [/voornaam|first\s*name|given\s*name/i, "firstName"],
  [/achternaam|last\s*name|surname|family\s*name/i, "lastName"],
  [/telefoon|phone|mobiel|mobile/i, "phone"],
  [/bedrijf|company|organisatie|organization/i, "company"],
  [/tag|groep|group|segment/i, "group"],
];

export function guessMapping(
  headers: string[],
): Record<string, MafixField | ""> {
  const mapping: Record<string, MafixField | ""> = {};
  const used = new Set<MafixField>();
  for (const header of headers) {
    const match = guessRules.find(([re]) => re.test(header));
    if (match && !used.has(match[1])) {
      mapping[header] = match[1];
      used.add(match[1]);
    } else {
      mapping[header] = "";
    }
  }
  return mapping;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ImportRowStatus = "valid" | "invalid-email" | "duplicate";
export type ImportRowResult = {
  data: Partial<Record<MafixField, string>>;
  status: ImportRowStatus;
};

export function buildImportPreview(
  sheet: ParsedSheet,
  mapping: Record<string, MafixField | "">,
  existing: Contact[],
): ImportRowResult[] {
  const existingEmails = new Set(existing.map((c) => c.email.toLowerCase()));
  const seenInFile = new Set<string>();
  return sheet.rows.map((row) => {
    const data: Partial<Record<MafixField, string>> = {};
    sheet.headers.forEach((header, i) => {
      const field = mapping[header];
      if (field && row[i]) data[field] = row[i];
    });
    const email = (data.email || "").trim();
    if (!email || !EMAIL_RE.test(email))
      return { data, status: "invalid-email" };
    const key = email.toLowerCase();
    if (existingEmails.has(key) || seenInFile.has(key))
      return { data, status: "duplicate" };
    seenInFile.add(key);
    return { data, status: "valid" };
  });
}

// Imported addresses get "Niet bevestigd" unless the user confirms that these
// people gave permission for marketing e-mail.
export function toImportedContacts(results: ImportRowResult[], consented = false): Contact[] {
  const now = new Date().toISOString();
  return results
    .filter((r): r is ImportRowResult & { status: "valid" } =>
      r.status === "valid",
    )
    .map((r, i) => ({
      id: "contact-import-" + Date.now() + "-" + i,
      firstName: r.data.firstName || "",
      lastName: r.data.lastName || "",
      email: r.data.email || "",
      phone: r.data.phone || undefined,
      company: r.data.company || undefined,
      group: r.data.group || undefined,
      status: consented ? ("Ingeschreven" as const) : ("Niet bevestigd" as const),
      source: "import" as const,
      createdAt: now,
    }));
}

/** RFC 4180 CSV (Google Sheets export): quoted cells, "" escapes, CRLF or LF. */
export function parseCsv(text: string): ParsedSheet {
  const out: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"' && !cur) quoted = true;
    else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cur);
      out.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    out.push(row);
  }
  if (!out.length) return { headers: [], rows: [] };
  const headers = out[0].map((h) => h.trim());
  const rows = out
    .slice(1)
    .filter((r) => r.some((c) => c.trim()))
    .map((r) => headers.map((_, i) => (r[i] ?? "").trim()));
  return { headers, rows };
}

/** Rows of a sheet as Mafix fields, using a header → field mapping. */
export function mapRows(sheet: ParsedSheet, mapping: Record<string, MafixField | "">) {
  return sheet.rows.map((row) => {
    const data: Partial<Record<MafixField, string>> = {};
    sheet.headers.forEach((h, i) => {
      const f = mapping[h];
      if (f && row[i]) data[f] = row[i].slice(0, f === "email" ? 254 : 120);
    });
    return data;
  });
}

export type SyncResult = { added: number; updated: number; skipped: number };

/**
 * Merges rows from a linked source (Google Sheet, website form) into the
 * contacts. New addresses are added as "Niet bevestigd": a sync never grants
 * marketing consent. Existing contacts only get empty fields filled (and the
 * activity date when `touch` is set); their status and consent never change.
 * Rows without a valid e-mail, repeats and rows beyond `limit` are skipped.
 */
export function mergeSynced(
  contacts: Contact[],
  rows: Partial<Record<MafixField, string>>[],
  o: { sourceId: string; origin: string; now: string; limit: number; newId: () => string; touch?: boolean },
): { contacts: Contact[]; result: SyncResult } {
  const result: SyncResult = { added: 0, updated: 0, skipped: 0 };
  const next = [...contacts];
  const index = new Map(next.map((c, i) => [c.email.trim().toLowerCase(), i]));
  const seen = new Set<string>();
  for (const r of rows) {
    const email = (r.email || "").trim();
    const key = email.toLowerCase();
    if (!EMAIL_RE.test(email) || seen.has(key)) {
      result.skipped++;
      continue;
    }
    seen.add(key);
    const at = index.get(key);
    if (at !== undefined) {
      const old = next[at];
      const c = { ...old };
      let changed = false;
      for (const k of ["firstName", "lastName", "phone", "company", "group"] as const) {
        const v = (r[k] || "").trim();
        if (v && !(c[k] || "").trim()) {
          c[k] = v;
          changed = true;
        }
      }
      if (o.touch && (!c.lastActivityAt || c.lastActivityAt < o.now)) {
        c.lastActivityAt = o.now;
        changed = true;
      }
      if (changed) {
        next[at] = c;
        result.updated++;
      }
      continue;
    }
    if (next.length >= o.limit) {
      result.skipped++;
      continue;
    }
    index.set(key, next.length);
    next.push({
      id: o.newId(),
      firstName: (r.firstName || "").trim(),
      lastName: (r.lastName || "").trim(),
      email,
      ...(r.phone ? { phone: r.phone.trim() } : {}),
      ...(r.company ? { company: r.company.trim() } : {}),
      ...(r.group ? { group: r.group.trim() } : {}),
      status: "Niet bevestigd",
      source: "sync",
      origin: o.origin,
      sourceId: o.sourceId,
      createdAt: o.now,
      ...(o.touch ? { lastActivityAt: o.now } : {}),
    });
    result.added++;
  }
  return { contacts: next, result };
}

/** Google Sheet link → sheet id and tab (gid); null for anything else. */
export function sheetRef(url: string): { sheetId: string; gid: string } | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.hostname !== "docs.google.com") return null;
  const m = u.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})(\/|$)/);
  if (!m) return null;
  const gid = (u.hash.match(/gid=(\d{1,12})/) || u.search.match(/gid=(\d{1,12})/) || [])[1] || "0";
  return { sheetId: m[1], gid };
}
