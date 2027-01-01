import type { Channel } from "./shared";

// Which view the Inbox opens on. A new user starts on "Alle berichten"; after
// that the Inbox remembers "Alle berichten" or the chosen channel.

/** The channels in the Inbox. Gmail is not one of them: Mafix only sends
 *  e-mail ("Nieuwe e-mail"), it does not read it. */
export const CHANNEL_ORDER: Channel[] = ["instagram", "messenger"];
/** New key on purpose: choices saved by the channel-first Inbox
 *  ("mafix.inbox.channel") do not count anymore. */
export const INBOX_VIEW_KEY = "mafix.inbox.view";

/** What the tabs and the filter menu show, over all channels or one. */
export type InboxTab = "all" | "reply" | "unread" | "resolved";
/** A tab over every channel, or everything of one channel. */
export type Folder = InboxTab | Channel;

type State = "not_connected" | "connected" | "reconsent" | "reconnect" | "selection" | "error";

export const isChannelFolder = (f: string | null | undefined): f is Channel => !!f && (CHANNEL_ORDER as string[]).includes(f);

/** The view to open, from what was saved. Unknown values mean "Alle berichten". */
export const startFolder = (saved: string | null | undefined): Folder => (isChannelFolder(saved) ? saved : "all");

/** What to save for the next visit. The filters "Te beantwoorden" and
 *  "Ongelezen" are not remembered: the next visit opens "Alle berichten". */
export const folderToRemember = (f: Folder): "all" | Channel => (isChannelFolder(f) ? f : "all");

/** A remembered channel that is no longer connected opens "Alle berichten". */
export function availableFolder(f: Folder, channels: { channel: Channel; state: State }[]): Folder {
  if (!isChannelFolder(f)) return f;
  return channels.find((c) => c.channel === f)?.state === "connected" ? f : "all";
}

/** Address of one page of the conversation list; `only` keeps a tab to one channel. */
export function listUrl(folder: Folder, sort: "newest" | "oldest", q = "", cursor: string | null = null, only: Channel | null = null) {
  const params = new URLSearchParams({ filter: isChannelFolder(folder) ? "all" : folder, sort });
  const channel = isChannelFolder(folder) ? folder : only;
  if (channel) params.set("channel", channel);
  if (q) params.set("q", q);
  if (cursor) params.set("cursor", cursor);
  return "/api/inbox?" + params;
}
