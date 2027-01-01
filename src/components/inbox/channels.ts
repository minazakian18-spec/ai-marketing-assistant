import type { Channel } from "@/lib/inbox/shared";

// Names and connection states of the channels in the Inbox.

export type ChannelState = { channel: Channel; state: "not_connected" | "connected" | "reconsent" | "reconnect" | "selection" | "error"; account: string };
export type SortOrder = "newest" | "oldest";

export const CHANNEL_NAME: Record<Channel, string> = {
  instagram: "Instagram Direct",
  messenger: "Facebook",
  gmail: "Gmail",
};

/** A channel that is linked but does not work: said in the list right away. */
export const PROBLEM: Partial<Record<ChannelState["state"], string>> = {
  reconsent: "heeft nieuwe toestemming nodig",
  reconnect: "moet opnieuw worden verbonden",
  selection: "wacht op een paginakeuze",
  error: "geeft een fout",
};

export function stateLabel(s?: ChannelState["state"]) {
  if (!s || s === "not_connected") return "Niet gekoppeld";
  if (s === "connected") return "Verbonden";
  if (s === "reconnect") return "Opnieuw verbinden";
  if (s === "error") return "Fout";
  return "Actie vereist";
}
