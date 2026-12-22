// Pure Mafix Inbox logic: provider payload normalisation, webhook signature
// checks, the messaging window, contact matching and Gmail message building.
// No I/O and no server-only imports, so it can be unit-tested with mocked
// provider payloads (tests/inbox.test.mjs).
//
// Everything a customer sends is untrusted input: it is stored and shown as
// plain text only, never rendered as HTML and never followed as instructions.
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import {
  ALLOWED_UPLOADS,
  capabilities,
  MAX_TEXT,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_TOTAL,
  preview,
  type Attachment,
  type Channel,
  type DeliveryStatus,
  type Party,
  type Upload,
} from "./shared.ts";
import { stripTags, tidyLines } from "../strip-tags.ts";
export * from "./shared.ts";
export type NormalizedMessage = {
  channel: Channel;
  accountId: string;
  threadId: string;
  messageId: string;
  direction: "inbound" | "outbound";
  // The customer this conversation is with (sender for inbound, recipient
  // for outbound/echo messages).
  customer: Party;
  from: Party;
  text: string;
  attachments: Attachment[];
  createdAt: string;
  subject?: string;
  metadata?: Record<string, string>;
};

export type StatusUpdate = {
  channel: Channel;
  accountId: string;
  status: Exclude<DeliveryStatus, "received" | "pending">;
  at: string;
  messageId?: string;
  // Meta can report reads/deliveries as a watermark for a whole thread.
  threadId?: string;
  watermark?: string;
  error?: string;
};

// Strip control characters (keep newlines/tabs) and cap the length.
export function cleanText(value: unknown, max = MAX_TEXT): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .slice(0, max);
}

export const eventKey = (...parts: string[]) =>
  createHash("sha256").update(parts.join("\u0000")).digest("hex");

const isoFromMs = (ms: unknown) => {
  const n = Number(ms);
  return Number.isFinite(n) && n > 0 && n <= 8640000000000000
    ? new Date(n).toISOString()
    : new Date().toISOString();
};

function kindOf(mime: string, hint?: string): Attachment["kind"] {
  const t = (hint || mime || "").toLowerCase();
  if (t.startsWith("image") || t === "sticker") return "image";
  if (t.startsWith("video")) return "video";
  if (t.startsWith("audio") || t === "voice") return "audio";
  return "file";
}

const safeHttps = (u: unknown) => {
  if (typeof u !== "string") return undefined;
  try {
    return new URL(u).protocol === "https:" ? u : undefined;
  } catch {
    return undefined;
  }
};

// ---------------------------------------------------------------- Meta webhooks

// X-Hub-Signature-256: "sha256=" + HMAC-SHA256(raw body, app secret).
export function verifyMetaSignature(
  raw: string | Uint8Array,
  header: string | null,
  secret: string,
): boolean {
  if (!header || !secret || !header.startsWith("sha256=")) return false;
  const given = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", secret).update(raw).digest();
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// GET verification handshake: returns the challenge to echo, or null.
export function verifyChallenge(
  params: URLSearchParams,
  verifyToken: string,
): string | null {
  const token = params.get("hub.verify_token") || "";
  const a = Buffer.from(token),
    b = Buffer.from(verifyToken);
  if (
    !verifyToken ||
    params.get("hub.mode") !== "subscribe" ||
    a.length !== b.length ||
    !timingSafeEqual(a, b)
  )
    return null;
  const challenge = params.get("hub.challenge") || "";
  return /^[\w.-]{1,200}$/.test(challenge) ? challenge : null;
}

type MetaAttachment = {
  type?: string;
  payload?: { url?: string; title?: string };
};
type MetaMessaging = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    is_deleted?: boolean;
    is_unsupported?: boolean;
    attachments?: MetaAttachment[];
    reply_to?: { mid?: string };
  };
  delivery?: { mids?: string[]; watermark?: number };
  read?: { mid?: string; watermark?: number };
};

// Instagram (object "instagram"): entry[].messaging[]. entry.id is the IG
// professional account id the connection is stored under.
export function parseMetaMessaging(
  payload: unknown,
  channel: "instagram" | "messenger",
) {
  const messages: NormalizedMessage[] = [];
  const statuses: StatusUpdate[] = [];
  const body = payload as {
    object?: string;
    entry?: { id?: string; time?: number; messaging?: MetaMessaging[] }[];
  };
  if (
    body?.object !== (channel === "messenger" ? "page" : channel) ||
    !Array.isArray(body.entry)
  )
    return { messages, statuses };
  for (const entry of body.entry) {
    const accountId = String(entry?.id || "");
    if (!accountId || !Array.isArray(entry.messaging)) continue;
    for (const m of entry.messaging) {
      const sender = String(m?.sender?.id || ""),
        recipient = String(m?.recipient?.id || "");
      if (!sender || !recipient) continue;
      const at = isoFromMs(m.timestamp);
      if (m.message?.mid) {
        if (m.message.is_deleted) continue;
        const echo = !!m.message.is_echo;
        const customerId = echo ? recipient : sender;
        // Instagram echoes can carry the business' own id as sender; skip
        // anything that is not between the account and a customer.
        if (customerId === accountId) continue;
        const attachments: Attachment[] = (m.message.attachments || [])
          .filter((a) => a && a.type !== "fallback" && a.type !== "template")
          .map((a, i) => ({
            kind: kindOf(
              "",
              a.type === "ig_reel" || a.type === "reel" ? "video" : a.type,
            ),
            name: a.payload?.title || (a.type || "bijlage") + "-" + (i + 1),
            mimeType: "",
            url: safeHttps(a.payload?.url),
          }));
        const text =
          m.message.is_unsupported && !m.message.text
            ? "[Dit berichttype wordt niet ondersteund]"
            : cleanText(m.message.text);
        if (!text && !attachments.length) continue;
        messages.push({
          channel,
          accountId,
          threadId: customerId,
          messageId: m.message.mid,
          direction: echo ? "outbound" : "inbound",
          customer: { id: customerId },
          from: { id: sender },
          text,
          attachments,
          createdAt: at,
        });
      } else if (m.delivery) {
        for (const mid of m.delivery.mids || [])
          statuses.push({
            channel,
            accountId,
            status: "delivered",
            at,
            messageId: mid,
          });
        if (!m.delivery.mids?.length && m.delivery.watermark)
          statuses.push({
            channel,
            accountId,
            status: "delivered",
            at,
            threadId: sender,
            watermark: isoFromMs(m.delivery.watermark),
          });
      } else if (m.read) {
        if (m.read.mid)
          statuses.push({
            channel,
            accountId,
            status: "read",
            at,
            messageId: m.read.mid,
            threadId: sender,
          });
        else if (m.read.watermark)
          statuses.push({
            channel,
            accountId,
            status: "read",
            at,
            threadId: sender,
            watermark: isoFromMs(m.read.watermark),
          });
      }
    }
  }
  return { messages, statuses };
}

type WaMedia = {
  id?: string;
  mime_type?: string;
  caption?: string;
  filename?: string;
};
type WaMessage = {
  id?: string;
  from?: string;
  timestamp?: string;
  type?: string;
  text?: { body?: string };
  image?: WaMedia;
  video?: WaMedia;
  audio?: WaMedia;
  document?: WaMedia;
  sticker?: WaMedia;
  voice?: WaMedia;
  button?: { text?: string };
  interactive?: {
    button_reply?: { title?: string };
    list_reply?: { title?: string };
  };
  location?: {
    latitude?: number;
    longitude?: number;
    name?: string;
    address?: string;
  };
  reaction?: { emoji?: string };
  contacts?: unknown[];
};
type WaStatus = {
  id?: string;
  status?: string;
  timestamp?: string;
  recipient_id?: string;
  errors?: { code?: number; title?: string }[];
};

// Delivery statuses only move forward; a late "delivered" never overwrites
// "read", and "failed" only replaces states before delivery.
const RANK: Record<DeliveryStatus, number> = {
  received: 0,
  pending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  failed: 2.5,
};
export function nextStatus(
  current: DeliveryStatus,
  incoming: DeliveryStatus,
): DeliveryStatus {
  if (incoming === "failed")
    return current === "pending" || current === "sent" ? "failed" : current;
  if (current === "failed" && incoming === "sent") return current;
  return RANK[incoming] > RANK[current] ? incoming : current;
}

// ---------------------------------------------------------------- Meta errors

export type ProviderError = {
  status: number;
  message: string;
  connection?: "reconnect_required" | "permission_missing";
  retryable: boolean;
};

export function mapMetaError(
  httpStatus: number,
  error: { code?: number; error_subcode?: number } | undefined,
  channel: Channel,
): ProviderError {
  const code = error?.code,
    sub = error?.error_subcode;
  if (code === 190 || httpStatus === 401)
    return {
      status: 409,
      message: "De koppeling is verlopen. Verbind het kanaal opnieuw.",
      connection: "reconnect_required",
      retryable: false,
    };
  if (
    sub === 2018278 ||
    sub === 2534022 ||
    code === 131047 ||
    code === 1545041 ||
    sub === 1545041
  )
    return {
      status: 409,
      message: "Het 24-uursvenster is gesloten. De klant moet eerst opnieuw een bericht sturen.",
      retryable: false,
    };
  if (
    code === 10 ||
    code === 200 ||
    code === 3 ||
    (code !== undefined && code >= 200 && code < 300)
  )
    return {
      status: 403,
      message:
        "Mafix heeft geen toestemming meer om berichten te versturen. Geef opnieuw toestemming.",
      connection: "permission_missing",
      retryable: false,
    };
  if (
    code === 4 ||
    code === 17 ||
    code === 32 ||
    code === 613 ||
    code === 80007 ||
    code === 130429 ||
    code === 131056 ||
    httpStatus === 429
  )
    return {
      status: 429,
      message:
        "Het kanaal verstuurt even te veel berichten. Probeer het zo opnieuw.",
      retryable: true,
    };
  if (code === 551 || sub === 1545041)
    return {
      status: 409,
      message: "Deze persoon is niet bereikbaar via dit kanaal.",
      retryable: false,
    };
  if (code === 131026)
    return {
      status: 409,
      message: "Het bericht kon niet worden afgeleverd bij dit nummer.",
      retryable: false,
    };
  if (httpStatus >= 500)
    return {
      status: 502,
      message: "Het kanaal is tijdelijk niet bereikbaar. Probeer het opnieuw.",
      retryable: true,
    };
  return {
    status: 502,
    message: "Het kanaal kon het bericht niet versturen.",
    retryable: false,
  };
}

// ---------------------------------------------------------------- Contacts

export const normalizeEmail = (e?: string | null) =>
  (e || "").trim().toLowerCase();
// Digits in international form. Dutch national numbers (06…, 020…) are
// rewritten to 31…, as Mafix contacts are Dutch-first; anything else must
// already include its country code to match.
export function normalizePhone(p?: string | null) {
  const raw = (p || "").trim();
  if (!raw) return "";
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "31" + d.slice(1);
  d = d.replace(/\D/g, "");
  return d.length >= 8 && d.length <= 15 ? d : "";
}

type ContactLike = {
  id: string;
  email?: string;
  phone?: string;
  source?: string;
  firstName?: string;
  lastName?: string;
};

// Exact matches only (normalised e-mail or phone). Example contacts are
// ignored, and an ambiguous match (two contacts) links nothing.
export function matchContact<T extends ContactLike>(
  contacts: T[],
  who: { email?: string; phone?: string },
): T | null {
  const email = normalizeEmail(who.email),
    phone = normalizePhone(who.phone);
  if (!email && !phone) return null;
  const hits = contacts.filter(
    (c) =>
      c.source !== "sample" &&
      ((email && normalizeEmail(c.email) === email) ||
        (phone && normalizePhone(c.phone) === phone)),
  );
  return hits.length === 1 ? hits[0] : null;
}

// ---------------------------------------------------------------- Gmail

type GmailHeader = { name?: string; value?: string };
export type GmailPart = {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { size?: number; data?: string; attachmentId?: string };
  parts?: GmailPart[];
};
export type GmailMessage = {
  id?: string;
  threadId?: string;
  labelIds?: string[];
  internalDate?: string;
  snippet?: string;
  payload?: GmailPart;
};

export function parseAddress(value?: string): { name?: string; email: string } {
  const v = (value || "").trim();
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^<>\s]+@[^<>\s]+)>\s*$/);
  if (m) return { name: m[1].trim() || undefined, email: m[2].toLowerCase() };
  const bare = v.match(/[^\s<>,;"]+@[^\s<>,;"]+/);
  return { email: bare ? bare[0].toLowerCase() : "" };
}

export function header(part: GmailPart | undefined, name: string) {
  return cleanMailText(
    part?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())
      ?.value || "",
  );
}

const LATIN = ["us-ascii", "ascii", "iso-8859-1", "latin1", "windows-1252", "cp1252"];
function decodeBody(data: string, charset: string) {
  const bytes = Buffer.from(data, "base64url");
  // Many mailers label UTF-8 text as us-ascii or latin-1. Bytes that are valid
  // UTF-8 are read as UTF-8; otherwise the declared charset is used.
  if (!charset || LATIN.includes(charset)) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      /* not UTF-8: fall through to the declared charset */
    }
  }
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return bytes.toString("utf8");
  }
}

/** RFC 2047 encoded words ("=?UTF-8?B?...?=" / "=?ISO-8859-1?Q?...?=") left in a header value. */
export function decodeMimeWords(value: string): string {
  return (value || "")
    .replace(/\?=\s+=\?/g, "?==?")
    .replace(/=\?([\w-]+)(?:\*[\w-]+)?\?([bq])\?([^?]*)\?=/gi, (all, charset: string, enc: string, text: string) => {
      try {
        const bytes = enc.toLowerCase() === "b" ? Buffer.from(text, "base64") : Buffer.from(text.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16))), "latin1");
        return new TextDecoder(charset.toLowerCase()).decode(bytes);
      } catch {
        return all;
      }
    });
}

/**
 * Repairs the classic double-encoding "GabriÃ«lle" (UTF-8 read as latin-1)
 * and removes invisible filler characters newsletters put in previews
 * (U+034F, U+200B-D, U+2060, U+00AD, U+FEFF).
 */
export function cleanMailText(value: string): string {
  let v = decodeMimeWords(value || "");
  if (/[ÃÂ][\u0080-\u00bf]/.test(v)) {
    const fixed = Buffer.from(v, "latin1").toString("utf8");
    if (!fixed.includes("\ufffd") && fixed.length < v.length) v = fixed;
  }
  return v.replace(/[\u034f\u200b-\u200d\u2060\u00ad\ufeff]/g, "").replace(/[ \t]{2,}/g, " ");
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  euro: "€",
  eacute: "é",
  euml: "ë",
  iuml: "ï",
  ouml: "ö",
  uuml: "ü",
  agrave: "à",
  egrave: "è",
};
export function htmlToText(html: string): string {
  const text = stripTags(html, {
    drop: ["script", "style", "head", "title"],
    replace: (tag, closing) =>
      tag === "br" && !closing
        ? "\n"
        : closing && /^(p|div|li|tr|h[1-6]|blockquote)$/.test(tag)
          ? "\n"
          : tag === "li"
            ? "• "
            : "",
  }).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] === "#") {
        const n =
          e[1] === "x" || e[1] === "X"
            ? parseInt(e.slice(2), 16)
            : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000
          ? String.fromCodePoint(n)
          : "";
      }
      return ENTITIES[e.toLowerCase()] ?? all;
    });
  return tidyLines(text);
}

// Cut the quoted history most clients append under a reply.
export function stripQuoted(text: string): string {
  const lines = text.split("\n");
  // A header line of a mail program is short; longer lines are never one.
  const short = lines.map((l) => (l.length > 500 ? "" : l));
  const cut = short.findIndex(
    (l, i) =>
      /^\s*(On|Op|Am|Le)\s.+\s(wrote|schreef|schrieb|écrit)(\s.*)?:\s*$/i.test(
        l,
      ) ||
      (/^\s*(On|Op)\s.+$/i.test(l) &&
        /(wrote|schreef)\s*:\s*$/i.test(short[i + 1] || "")) ||
      /^-{2,}\s*(Original Message|Oorspronkelijk bericht|Forwarded message)/i.test(
        l,
      ) ||
      /^_{5,}$/.test(l.trim()) ||
      (/^(From|Van):\s.+/.test(l) &&
        /^(Sent|Verzonden|Date|Datum):\s/.test(short[i + 1] || "")),
  );
  // Quoted lines at the very end are dropped, quotes between the text stay.
  const all = cut > 0 ? lines.slice(0, cut) : lines;
  let end = all.length;
  while (end > 0 && (all[end - 1].startsWith(">") || !all[end - 1].trim())) end--;
  const kept = all.filter((l, i) => i < end || !l.startsWith(">"));
  return kept.join("\n").trim() || text.trim();
}

function walk(
  part: GmailPart | undefined,
  visit: (p: GmailPart) => void,
  depth = 0,
) {
  if (!part || depth > 30) return;
  visit(part);
  for (const p of part.parts || []) walk(p, visit, depth + 1);
}

export function parseGmailMessage(
  msg: GmailMessage,
  mailbox: string,
  accountId: string,
  fullBody = false,
): NormalizedMessage | null {
  if (!msg.id || !msg.threadId || !msg.payload) return null;
  const p = msg.payload;
  const from = parseAddress(header(p, "From"));
  const to = parseAddresses(header(p, "To"))[0] || { email: "" };
  const outbound =
    (msg.labelIds || []).includes("SENT") ||
    (!!mailbox && from.email === normalizeEmail(mailbox));
  let plain = "",
    html = "";
  const attachments: Attachment[] = [];
  walk(p, (part) => {
    const mime = (part.mimeType || "").toLowerCase();
    const disposition = header(part, "Content-Disposition").toLowerCase();
    const charset = (
      header(part, "Content-Type").match(/charset="?([\w-]+)"?/i)?.[1] ||
      "utf-8"
    ).toLowerCase();
    if (part.filename && (part.body?.attachmentId || part.body?.data)) {
      attachments.push({
        kind: kindOf(mime),
        name: cleanText(part.filename, 200),
        mimeType: mime,
        size: part.body.size,
        ref: part.body.attachmentId,
      });
      return;
    }
    if (disposition.startsWith("attachment") || !part.body?.data) return;
    if (mime === "text/plain" && !plain)
      plain = decodeBody(part.body.data, charset);
    else if (mime === "text/html" && !html)
      html = decodeBody(part.body.data, charset);
  });
  const content = cleanMailText(plain || htmlToText(html) || msg.snippet || "");
  const text = cleanText(
    fullBody ? content : stripQuoted(content),
    fullBody ? 200000 : MAX_TEXT,
  );
  const customer = outbound ? to : from;
  if (!customer.email) return null;
  return {
    channel: "gmail",
    accountId,
    threadId: msg.threadId,
    messageId: msg.id,
    direction: outbound ? "outbound" : "inbound",
    customer: {
      id: customer.email,
      email: customer.email,
      name: customer.name,
    },
    from: { id: from.email, email: from.email, name: from.name },
    text,
    attachments,
    createdAt: isoFromMs(msg.internalDate),
    subject: cleanText(header(p, "Subject"), 500),
    metadata: {
      rfcMessageId: header(p, "Message-ID").slice(0, 998),
      references: header(p, "References").slice(0, 4000),
      replyTo: parseAddress(header(p, "Reply-To")).email,
    },
  };
}

// Split only outside quoted display names and angle addresses.
export function parseAddresses(value: string) {
  return (value.match(/(?:"(?:[^"\\]|\\.)*"|<[^>]*>|[^,])+/g) || [])
    .map(parseAddress)
    .filter((a) => a.email)
    .slice(0, 100);
}

export function normalizeGmailThread(
  thread: { id?: string; messages?: GmailMessage[] },
  mailbox: string,
  accountId: string,
) {
  const messages = (thread.messages || [])
    .map((message) => {
      const parsed = parseGmailMessage(message, mailbox, accountId, true);
      if (!parsed) return null;
      return {
        id: parsed.messageId,
        threadId: parsed.threadId,
        channel: "gmail" as const,
        sender: parsed.from,
        recipients: parseAddresses(header(message.payload, "To")),
        cc: parseAddresses(header(message.payload, "Cc")),
        subject: parsed.subject || "",
        timestamp: parsed.createdAt,
        body: parsed.text,
        direction: parsed.direction,
        attachments: parsed.attachments.map((a) => ({
          filename: a.name,
          mimeType: a.mimeType,
          size: a.size,
          attachmentId: a.ref,
        })),
        labels: message.labelIds || [],
      };
    })
    .filter((m) => m !== null)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const latest = messages.at(-1);
  const participants = [
    ...new Map(
      messages
        .flatMap((m) => [m.sender, ...m.recipients, ...m.cc])
        .map((p) => [p.email, p]),
    ).values(),
  ];
  return {
    id: thread.id || latest?.threadId || "",
    channel: "gmail" as const,
    subject: messages[0]?.subject || "",
    participants,
    sender: latest?.sender || null,
    preview: preview(latest?.body || ""),
    latestTimestamp: latest?.timestamp || null,
    unread: messages.some((m) => m.labels.includes("UNREAD")),
    messageCount: messages.length,
    labels: [...new Set(messages.flatMap((m) => m.labels))],
    messages,
  };
}

// Customer conversations only: inbox mail outside the promotions/social
// tabs. Sent mail is only imported into threads Mafix already shows.
/**
 * Newsletters and other bulk mail (List-Unsubscribe, Precedence: bulk/list,
 * auto-generated): not a customer conversation, unless the thread is
 * already in the Inbox.
 */
export function isBulkMail(payload: GmailPart | undefined) {
  return !!header(payload, "List-Unsubscribe") || /^(bulk|list|junk)$/i.test(header(payload, "Precedence")) || /^auto-generated/i.test(header(payload, "Auto-Submitted"));
}

/**
 * Optional per-mailbox import filter (integration_connections.metadata.importFilter):
 * only mail sent to one of the given addresses (To, Cc or Delivered-To), for
 * example reserveringen@ or info@. Without a filter every primary mail counts.
 */
export function matchesImportFilter(msg: { payload?: GmailPart }, metadata: unknown) {
  const to = ((metadata as { importFilter?: { to?: string[] } } | null)?.importFilter?.to || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  if (!to.length) return true;
  const got = [header(msg.payload, "To"), header(msg.payload, "Cc"), header(msg.payload, "Delivered-To")].join(",").toLowerCase();
  return to.some((a) => got.includes(a));
}

export function shouldImportGmail(labels: string[] = [], threadKnown: boolean) {
  if (labels.some((l) => ["SPAM", "TRASH", "DRAFT", "CHAT"].includes(l)))
    return false;
  if (labels.includes("SENT") && !labels.includes("INBOX")) return threadKnown;
  if (!labels.includes("INBOX")) return threadKnown;
  return !labels.some((l) =>
    ["CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL", "CATEGORY_FORUMS", "CATEGORY_UPDATES"].includes(l),
  );
}

const headerSafe = (v: string) => v.replace(/[\r\n]+/g, " ").trim();
const encodeWord = (v: string) =>
  /^[\x20-\x7e]*$/.test(v)
    ? v
    : "=?UTF-8?B?" + Buffer.from(v, "utf8").toString("base64") + "?=";

export function validateUploads(uploads: Upload[]): string | null {
  let total = 0;
  for (const u of uploads) {
    if (!ALLOWED_UPLOADS[u.mimeType])
      return "Dit bestandstype kan niet worden verstuurd.";
    const size = Buffer.byteLength(u.data, "base64");
    if (size > MAX_UPLOAD_BYTES) return "Een bijlage mag maximaal 10 MB zijn.";
    total += size;
  }
  if (total > MAX_UPLOAD_TOTAL)
    return "Bijlagen mogen samen maximaal 15 MB zijn.";
  if (uploads.length > 5) return "Je kunt maximaal 5 bijlagen versturen.";
  return null;
}

// RFC 2822 reply in the same Gmail thread (threadId on send + In-Reply-To /
// References), base64url for the Gmail API `raw` field. Header values are
// stripped of newlines to prevent header injection.
export function buildGmailReply(input: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
  references?: string;
  attachments?: Upload[];
  boundary?: string;
  reply?: boolean;
}) {
  const subject = headerSafe(input.subject || "");
  const headers = [
    `To: ${headerSafe(input.to)}`,
    `Subject: ${encodeWord(input.reply === false || /^re:/i.test(subject) ? subject : "Re: " + subject)}`,
    "MIME-Version: 1.0",
  ];
  const ref = headerSafe(input.inReplyTo || "");
  if (/^<[^<>\s]+>$/.test(ref)) {
    headers.push(`In-Reply-To: ${ref}`);
    const refs = headerSafe(input.references || "")
      .split(/\s+/)
      .filter((r) => /^<[^<>\s]+>$/.test(r))
      .slice(-20);
    headers.push(
      `References: ${[...refs.filter((r) => r !== ref), ref].join(" ")}`,
    );
  }
  const text = Buffer.from(input.body, "utf8")
    .toString("base64")
    .replace(/.{76}/g, "$&\r\n");
  if (!input.attachments?.length) {
    headers.push(
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
    );
    return Buffer.from([...headers, "", text].join("\r\n"), "utf8").toString(
      "base64url",
    );
  }
  const boundary = input.boundary || "mafix_" + randomBytes(12).toString("hex");
  headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  const parts = [
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    text,
  ];
  for (const a of input.attachments) {
    const name =
      headerSafe(a.name).replace(/["\\]/g, "_").slice(0, 150) || "bijlage";
    const encoded = encodeURIComponent(name);
    parts.push(
      `--${boundary}`,
      `Content-Type: ${a.mimeType}; name="${name.replace(/[^\x20-\x7e]/g, "_")}"`,
      `Content-Disposition: attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encoded}`,
      "Content-Transfer-Encoding: base64",
      "",
      a.data.replace(/\s+/g, "").replace(/.{76}/g, "$&\r\n"),
    );
  }
  parts.push(`--${boundary}--`, "");
  return Buffer.from([...headers, "", ...parts].join("\r\n"), "utf8").toString(
    "base64url",
  );
}
