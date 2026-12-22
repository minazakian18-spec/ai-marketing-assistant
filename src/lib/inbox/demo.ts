import { capabilities, windowState, type Capabilities, type Channel, type ConversationView, type MessageView } from "./shared";

// Clearly labelled example conversations for TEST MODE ONLY (demo cookie).
// Real workspaces never load these; nothing is sent to any channel.
const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60000).toISOString();
let n = 0;
const msg = (direction: MessageView["direction"], author: string, body: string, minutesAgo: number, status?: MessageView["status"]): MessageView => ({
  id: "demo-m" + ++n,
  direction,
  author,
  body,
  attachments: [],
  status: status || (direction === "inbound" ? "received" : "read"),
  error: null,
  createdAt: at(minutesAgo),
});

type DemoThread = { conversation: ConversationView; messages: MessageView[] };

function thread(id: string, channel: Channel, name: string, handle: string, messages: MessageView[], extra: Partial<ConversationView> = {}): DemoThread {
  const last = messages[messages.length - 1];
  const lastIn = [...messages].reverse().find((m) => m.direction === "inbound");
  return {
    conversation: {
      id,
      channel,
      accountId: "demo",
      contact: { name, handle },
      contactId: null,
      subject: "",
      status: "open",
      assignedUserId: null,
      lastMessageAt: last.createdAt,
      lastInboundAt: lastIn?.createdAt || null,
      preview: last.body.replace(/\s+/g, " ").slice(0, 140),
      lastDirection: last.direction,
      unread: 0,
      labels: [],
      ...extra,
    },
    messages,
  };
}

export function demoThreads(): DemoThread[] {
  n = 0;
  return [
    thread(
      "demo-1",
      "instagram",
      "Sanne de Vries",
      "@sannedevries",
      [
        msg("inbound", "Sanne de Vries", "Hoi! Hebben jullie zaterdagavond nog plek voor 4 personen?", 26),
        msg("outbound", "Jij", "Hoi Sanne, zaterdag om 19:00 of 20:30 kan nog. Welke tijd past jullie het best?", 21),
        msg("inbound", "Sanne de Vries", "19:00 graag!", 6),
        msg("inbound", "Sanne de Vries", "Kan er ook een kinderstoel bij?", 5),
      ],
      { unread: 2, labels: ["Reservering"] },
    ),
    // Unanswered for 20.5 hours: little time left to reply ("nog 3 u").
    thread(
      "demo-2",
      "instagram",
      "Lisa Bakker",
      "@lisa.eet.mee",
      [
        msg("inbound", "Lisa Bakker", "Jullie nieuwe lunchkaart ziet er geweldig uit 😍 Is de pasta ook vegan te bestellen?", 60 * 20 + 30),
      ],
      { unread: 1 },
    ),
    thread(
      "demo-3",
      "messenger",
      "Mark Jansen",
      "",
      [
        msg("inbound", "Mark Jansen", "Goedemiddag! Wij willen volgende maand met 18 collega's komen eten. Kunnen jullie een groepsmenu en een offerte sturen?", 60 * 5),
        msg("note", "Jij", "Grote zaal checken bij Tom, daarna de offerte maken.", 60 * 4),
        msg("outbound", "Jij", "Hoi Mark, dank voor je aanvraag! Je ontvangt deze week een voorstel voor het groepsmenu.", 60 * 4 - 20, "sent"),
      ],
      { status: "pending", labels: ["Offerte"] },
    ),
    thread(
      "demo-4",
      "instagram",
      "Peter Smit",
      "@petersmit",
      [
        msg("inbound", "Peter Smit", "Zijn jullie op maandag open?", 60 * 26),
        msg("outbound", "Jij", "Hoi Peter, op maandag zijn we gesloten. Dinsdag t/m zondag vanaf 12:00 ben je welkom!", 60 * 25),
        msg("inbound", "Peter Smit", "Top, dank je!", 60 * 25 - 10),
      ],
      { status: "resolved" },
    ),
    // Unanswered for more than 24 hours: the reply window is closed.
    thread(
      "demo-5",
      "instagram",
      "Yasmin El Amrani",
      "@yasmin.elamrani",
      [msg("inbound", "Yasmin El Amrani", "Kan ik een cadeaubon van €50 bij jullie kopen?", 60 * 50)],
    ),
  ];
}

// Fixed example texts for test mode: no AI call, no costs. They only repeat
// what is in the conversation; what Mafix cannot know is left to the user.
export const FILL_IN = "[zelf invullen]";
const DEMO_TEXTS: Record<string, { reply: string; summary: string }> = {
  "demo-1": {
    reply: `Hoi Sanne, leuk! Ik noteer zaterdag om 19:00 voor 4 personen. Over de kinderstoel: ${FILL_IN}. Tot zaterdag!`,
    summary: "Sanne wil zaterdag om 19:00 komen eten met 4 personen en vraagt of er een kinderstoel bij kan. Die vraag staat nog open.",
  },
  "demo-2": {
    reply: `Hoi Lisa, wat leuk om te horen, dank je wel! Of de pasta ook vegan kan: ${FILL_IN}.`,
    summary: "Lisa is enthousiast over de nieuwe lunchkaart en vraagt of de pasta ook vegan te bestellen is. Die vraag staat nog open.",
  },
  "demo-3": {
    reply: `Hoi Mark, hierbij het voorstel voor jullie groepsdiner: ${FILL_IN}. Laat je weten of dit past?`,
    summary: "Mark wil volgende maand met 18 collega's komen eten en vroeg om een groepsmenu en een offerte. Het voorstel is voor deze week toegezegd.",
  },
  "demo-4": {
    reply: "Graag gedaan, Peter! Tot ziens.",
    summary: "Peter vroeg of jullie op maandag open zijn. Dat is beantwoord en het gesprek is afgehandeld.",
  },
  "demo-5": {
    reply: `Hoi Yasmin, dank je voor je bericht! Over de cadeaubon van €50: ${FILL_IN}.`,
    summary: "Yasmin vraagt of er een cadeaubon van €50 te koop is. Die vraag staat nog open, maar de 24 uur om te antwoorden zijn voorbij.",
  },
};
export const demoText = (id: string, kind: "reply" | "summary") => DEMO_TEXTS[id]?.[kind] ?? null;

export const DEMO_MEMBERS = [{ userId: "demo-user", name: "Jij" }];

export function demoDetail(t: DemoThread) {
  return {
    conversation: t.conversation,
    messages: t.messages,
    hasMore: false,
    window: windowState(t.conversation.channel, t.conversation.lastInboundAt),
    capabilities: capabilities[t.conversation.channel] as Capabilities,
    contact: null,
    members: DEMO_MEMBERS,
  };
}
