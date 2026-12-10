import type {
  EmailCampaign,
  EmailKind,
  EmailSettings,
  EmailSlot,
} from "../email-model";
import type { Profile } from "../types";
import { emailSlots, emailPolicy, campaignError } from "../email-model.ts";
import { recipients } from "../contact-data.ts";
import { localDateTime } from "../instagram-model.ts";
import { buildEmailInstruction, type EmailLength } from "../ai/email-instruction.ts";
export type EmailRequest = {
  prompt: string;
  kind: EmailKind;
  profile: Profile;
  audience: string;
  product: string;
  offer: string;
  useWebsite: boolean;
  variant: number;
  // Structured AI-instruction fields (see src/lib/ai/email-instruction.ts).
  // Optional so existing calls keep working.
  tone?: string;
  length?: EmailLength;
  cta?: string;
  /** What the e-mail is for (wizard type, src/lib/email-wizard.ts), in words for the writer. */
  goal?: string;
  /** Discount code the owner typed in; used exactly as given. */
  code?: string;
  /** Schrijfstijl and Afronding (e-mail wizard). */
  language?: "nl" | "en";
  address?: "je" | "u";
  emoji?: "geen" | "weinig";
  eventInfo?: string;
  contact?: string;
  deadline?: string;
  sender?: string;
  extra?: string;
};
export interface EmailTextProvider {
  generate(
    request: EmailRequest,
  ): Promise<Pick<EmailCampaign, "subject" | "preview" | "body" | "cta"> & { subjects?: string[]; greeting?: string; closing?: string }>;
}
export interface ContactRepository {
  eligibleCount(segment: string): number;
}
export interface EmailDeliveryProvider {
  schedule(campaign: EmailCampaign): Promise<{ id: string }>;
}
export interface EmailAnalyticsProvider {
  getMetrics(
    campaignId: string,
  ): Promise<{ delivered: number; clicks: number; unsubscribes: number }>;
}
export const mockContacts: ContactRepository = {
  eligibleCount: (segment) => recipients(segment).length,
};
export const mockEmailText: EmailTextProvider = {
  async generate(r) {
    const instruction = buildEmailInstruction({
      profile: r.profile,
      prompt: r.prompt,
      kind: r.kind,
      audience: r.audience,
      product: r.product,
      offer: r.offer,
      tone: r.tone,
      length: r.length,
      cta: r.cta,
      useWebsite: r.useWebsite,
    });
    const topic = instruction.product?.name || r.product || r.prompt.trim();
    const intro =
      r.kind === "Create Welcome Email"
        ? "Welkom bij " +
          (r.profile.name || "ons team") +
          "! Fijn dat je erbij bent."
        : r.kind === "Create Follow-up"
          ? "We horen graag hoe het met je gaat. Heb je een vraag? We helpen je graag verder."
          : r.kind === "Re-engagement Email"
            ? "Het is even geleden. We delen graag weer iets met je."
            : "";
    const formality = ["formeel", "neutraal", "informeel"].includes(
      instruction.tone,
    )
      ? (instruction.tone as "formeel" | "neutraal" | "informeel")
      : instruction.brand.brandVoice.formality;
    const greeting = formality === "informeel" ? "Hoi," : "Hallo,";
    const closing =
      formality === "informeel"
        ? "Groetjes,\n"
        : formality === "formeel"
          ? "Met vriendelijke groet,\n"
          : "Hartelijke groet,\n";
    const coreLine = instruction.product
      ? "In de spotlight: " +
        instruction.product.name +
        (instruction.product.description
          ? " — " + instruction.product.description
          : "") +
        "."
      : r.product
        ? "In de spotlight: " + r.product + "."
        : "Dit concept draait om jouw idee:\n“" + r.prompt.trim() + "”";
    const middle = [
      intro,
      coreLine,
      instruction.useWebsite && r.profile.description
        ? r.profile.description
        : "",
      instruction.offer ? "Bestaande aanbieding: " + instruction.offer + "." : "",
      r.code?.trim() ? "Gebruik de code " + r.code.trim() + " bij je bestelling." : "",
    ].filter(Boolean);
    const cta = instruction.cta || (r.variant % 2 ? "Lees meer" : "Bekijk de details");
    const closingParagraph =
      instruction.length === "kort"
        ? ""
        : (instruction.length === "lang"
            ? "Heb je vragen? Antwoord gerust op deze e-mail, we denken graag met je mee.\n\n"
            : "") +
          "Wil je meer weten? " +
          cta +
          " of neem contact met ons op.\n\n";
    const short = topic.slice(0, 90);
    const subjects = [
      (r.variant % 2 ? "Een update voor jou: " : "Ontdek: ") + short,
      short.charAt(0).toUpperCase() + short.slice(1),
      "Speciaal voor jou van " + (r.profile.name || "ons team"),
    ];
    return {
      subjects,
      subject: subjects[0],
      preview: ("Van " + (r.profile.name || "ons team") + " — " + topic).slice(
        0,
        150,
      ),
      body:
        greeting +
        "\n\n" +
        middle.join("\n\n") +
        "\n\n" +
        closingParagraph +
        closing +
        (r.profile.name || "Ons team"),
      cta,
    };
  },
};
export async function generateEmail(
  r: EmailRequest,
  provider: EmailTextProvider = mockEmailText,
): Promise<EmailCampaign> {
  const text = await provider.generate(r);
  return {
    id: crypto.randomUUID(),
    title: r.prompt.trim().slice(0, 120),
    kind: r.kind,
    prompt: r.prompt,
    ...text,
    sender: r.profile.name || "Ons team",
    audience: r.audience,
    ctaUrl: r.profile.website || "",
    hero: r.profile.media?.[0] || "",
    footer: [
      r.profile.name || "Jouw bedrijfsnaam",
      r.profile.address,
      r.profile.postalCode,
      r.profile.city,
    ]
      .filter(Boolean)
      .join(" · "),
    status: "draft",
    date: "",
    createdAt: new Date().toISOString(),
    source: "manual",
    variant: r.variant,
    reason: "",
  };
}
export async function simulateEmail(
  s: EmailSettings,
  p: Profile,
  now: Date,
  workflow = false,
): Promise<{ campaigns: EmailCampaign[]; skipped: number }> {
  let slots: EmailSlot[] = emailSlots(s, now);
  if (workflow) {
    slots = [];
    if (s.enabled && s.mode !== "assist")
      for (const [i, w] of s.workflows.entries()) {
        if (!w.enabled || (w.name === "Follow-up Email" && !s.followups))
          continue;
        const d = new Date(now);
        d.setDate(d.getDate() + 1);
        d.setHours(10, i * 10, 0, 0);
        slots.push({
          date: localDateTime(d),
          kind: (
            [
              "Create Welcome Email",
              "Create Follow-up",
              "Re-engagement Email",
              "Create Promotion",
            ] as const
          )[i],
          automatic: emailPolicy(s, d).automatic && !w.approval,
          audience: w.audience,
          reason: "Voorbeeldtrigger: " + w.trigger,
        });
      }
  }
  const topics = Object.keys(s.mix).filter(
    (k) => s.mix[k] > 0 && (k === "news" ? s.allowed.website : s.allowed[k]),
  );
  const total = topics.reduce((n, k) => n + s.mix[k], 0);
  const campaigns: EmailCampaign[] = [];
  let skipped = 0;
  for (const [i, slot] of slots.entries()) {
    if (!topics.length || !s.allowed.segments) {
      skipped++;
      continue;
    }
    let weight = 0;
    const point = ((i + 0.5) / slots.length) * total;
    const topic =
      slot.kind === "Create Promotion"
        ? "offers"
        : topics.find((k) => (weight += s.mix[k]) >= point) || topics[0];
    if (topic === "offers" && !s.allowed.offers) {
      skipped++;
      continue;
    }
    const missing =
      !p.name.trim() ||
      !p.description.trim() ||
      (topic === "products" && !p.products?.trim()) ||
      (topic === "offers" && !p.offers?.trim()) ||
      topic === "reviews" ||
      (topic === "news" && !p.website.trim());
    if (missing && s.uncertain === "skip") {
      skipped++;
      continue;
    }
    const title: Record<string, string> = {
      offers: "Een aanbieding voor jou",
      news: "Nieuws van " + (p.name || "ons team"),
      products: "Onze productselectie",
      tips: "Een handige tip van ons team",
      reviews: "Klantervaring — voeg een bevestigde review toe",
    };
    const c = await generateEmail({
      prompt: title[topic],
      kind: slot.kind,
      profile: p,
      audience: slot.audience,
      product:
        topic === "products"
          ? p.products?.split("\n").filter(Boolean)[0] || ""
          : "",
      offer:
        topic === "offers"
          ? p.offers?.split("\n").filter(Boolean)[0] || ""
          : "",
      useWebsite: s.allowed.website,
      variant: i,
    });
    const empty = !recipients(c.audience).length;
    c.source = "autopilot";
    c.date = slot.date;
    c.reason = empty
      ? "Deze doelgroep heeft geen ingeschreven contacten."
      : missing
        ? "Controleer ontbrekende broninformatie in Brand Hub."
        : slot.reason || "";
    c.status = empty
      ? "blocked"
      : missing || campaignError(c)
        ? "draft"
        : slot.automatic
          ? "scheduled"
          : "draft";
    campaigns.push(c);
  }
  return { campaigns, skipped };
}
