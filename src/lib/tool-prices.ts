// Prices of separate tools for the homepage section "Alles in één werkruimte".
// Only prices read on the official pricing page, monthly billing, exactly as
// shown there (currency and VAT as the provider shows them). No totals and no
// "cheaper" claim: the section shows what you would otherwise arrange apart.
//
// Checked on 13 December 2026:
// - Buffer Essentials: https://buffer.com/pricing (Monthly): "$6 /month, 1 channel · Billed monthly".
// - Brevo Starter: https://www.brevo.com/pricing/ (Monthly, EUR): "€7 per month", "From 5,000 emails per month".
// - ChatGPT Plus: https://chatgpt.com/nl-NL/pricing/: "€ 23 / maand".
// Left out (not verifiable on 13 December 2026): Mailchimp (only a 12-month
// offer price visible), Later (only the yearly-billed price visible), review
// tools (no public prices). Canva Pro (€12) and Semrush Pro+ (€286) were
// verified but left out: Mavix does not replace them.
// Re-check these pages before changing the copy; update CHECKED when you do.

export const CHECKED = "13 december 2026";

export type ToolPrice = { task: string; tool: string; price: string; source: string };

export const TOOL_PRICES: ToolPrice[] = [
  { task: "Instagram- en Facebook-posts plannen", tool: "Buffer Essentials", price: "$6 per kanaal per maand", source: "https://buffer.com/pricing" },
  { task: "E-mailcampagnes versturen", tool: "Brevo Starter", price: "€7 per maand", source: "https://www.brevo.com/pricing/" },
  { task: "Teksten laten schrijven met AI", tool: "ChatGPT Plus", price: "€23 per maand", source: "https://chatgpt.com/nl-NL/pricing/" },
];

/** What Mavix Growth also covers, without a verified separate price. */
export const ALSO_IN_MAVIX = ["Google-reviews beantwoorden", "Klantberichten in één inbox", "SEO-advies voor je website", "Je merk en tone of voice op één plek"];
