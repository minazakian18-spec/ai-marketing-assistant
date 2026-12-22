// Inbox types and channel rules shared by server and browser code. No Node
// APIs here (core.ts holds the server-side parsing and crypto).

export type Channel = "gmail" | "instagram" | "messenger";
export const CHANNELS: Channel[] = ["gmail", "instagram", "messenger"];
export type ConversationStatus = "open" | "pending" | "resolved";
export type Direction = "inbound" | "outbound" | "note";
export type DeliveryStatus = "received" | "pending" | "sent" | "delivered" | "read" | "failed";

export type Attachment = {
  kind: "image" | "video" | "audio" | "file";
  name: string;
  mimeType: string;
  size?: number;
  // Provider reference fetched through Mafix' authenticated proxy (Gmail
  // attachment id). Never a token.
  ref?: string;
  // Meta CDN link for Instagram media (https only, short-lived).
  url?: string;
};

export type Party = { id: string; name?: string; email?: string; phone?: string; username?: string };

export type Capabilities = {
  label: string;
  // Hours a business may reply freely after the customer's last message.
  window: number | null;
  templates: boolean;
  outboundAttachments: boolean;
  subject: boolean;
  delivery: "provider" | "sent-only";
  live: "webhook" | "polling";
};

// What each channel can really do in Mafix. The UI reads this instead of
// assuming every channel behaves like e-mail.
export const capabilities: Record<Channel, Capabilities> = {
  gmail: { label: "E-mail", window: null, templates: false, outboundAttachments: true, subject: true, delivery: "sent-only", live: "polling" },
  instagram: { label: "Instagram", window: 24, templates: false, outboundAttachments: false, subject: false, delivery: "provider", live: "webhook" },
  // Facebook Page messages (Messenger), via the Page of the Instagram connection.
  messenger: { label: "Facebook", window: 24, templates: false, outboundAttachments: false, subject: false, delivery: "provider", live: "webhook" },
};

export const MAX_TEXT = 20000;
export const CONVERSATION_PAGE = 30;
export const MESSAGE_PAGE = 50;

export const ALLOWED_UPLOADS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_TOTAL = 15 * 1024 * 1024;
export type Upload = { name: string; mimeType: string; data: string /* base64 */ };

export function preview(text: string, attachments: Attachment[] = []): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line) return line.slice(0, 140);
  if (attachments.length) return attachments.length === 1 ? "Bijlage: " + attachments[0].name : attachments.length + " bijlagen";
  return "";
}

export function windowState(channel: Channel, lastInboundAt: string | null | undefined, now = Date.now()) {
  const hours = capabilities[channel].window;
  if (hours === null) return { applies: false as const, open: true, closesAt: null as string | null };
  if (!lastInboundAt) return { applies: true as const, open: false, closesAt: null };
  const closes = new Date(lastInboundAt).getTime() + hours * 3600_000;
  return { applies: true as const, open: closes > now, closesAt: new Date(closes).toISOString() };
}

export type ConversationView = {
  id: string;
  channel: Channel;
  accountId: string;
  contact: { name: string; handle: string; email?: string; phone?: string };
  contactId: string | null;
  subject: string;
  status: ConversationStatus;
  assignedUserId: string | null;
  lastMessageAt: string;
  lastInboundAt: string | null;
  preview: string;
  lastDirection: Direction;
  unread: number;
  labels: string[];
};

/**
 * "Te beantwoorden": the customer wrote last and the conversation is not
 * handled yet. Read or unread does not matter, and an internal note is not an
 * answer (notes never change the last direction). E-mail does not count: Mafix
 * does not read it, so it cannot know whether you already answered.
 * The server filters on the same rule (listConversations, replyCount).
 */
export function needsReply(c: Pick<ConversationView, "channel" | "status" | "lastDirection">) {
  return c.channel !== "gmail" && c.lastDirection === "inbound" && c.status !== "resolved";
}

export const REPLY_SOON_HOURS = 6;
/** Shown in the list for an unanswered conversation: little time left
 *  ("nog 3 u") or no time left ("Venster gesloten"). Otherwise null. */
export function replyDeadline(
  c: Pick<ConversationView, "channel" | "status" | "lastDirection" | "lastInboundAt">,
  now = Date.now(),
): { state: "soon" | "closed"; label: string; title: string } | null {
  if (!needsReply(c)) return null;
  const win = windowState(c.channel, c.lastInboundAt, now);
  if (!win.applies) return null;
  if (!win.open || !win.closesAt) return { state: "closed", label: "Venster gesloten", title: "De 24 uur om te antwoorden zijn voorbij" };
  const left = Date.parse(win.closesAt) - now;
  if (left >= REPLY_SOON_HOURS * 3600_000) return null;
  const hours = Math.floor(left / 3600_000), minutes = Math.max(1, Math.floor(left / 60_000));
  return hours >= 1
    ? { state: "soon", label: `nog ${hours} u`, title: `Je kunt nog ${hours} uur antwoorden` }
    : { state: "soon", label: `nog ${minutes} min`, title: `Je kunt nog ${minutes} ${minutes === 1 ? "minuut" : "minuten"} antwoorden` };
}

export type MessageView = {
  id: string;
  direction: Direction;
  author: string;
  body: string;
  attachments: (Attachment & { href?: string })[];
  status: DeliveryStatus;
  error: string | null;
  createdAt: string;
  clientId?: string | null;
};

export function displayName(channel: Channel, contact: Party | Record<string, unknown>) {
  const c = contact as Party;
  return c.name || (c.username ? "@" + c.username : "") || c.email || c.phone || "Onbekende klant";
}
