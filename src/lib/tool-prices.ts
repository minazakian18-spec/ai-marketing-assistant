// Prices of separate tools for the homepage section "Alles in één werkruimte":
// what a business would pay to arrange each Mafix Growth task with its own tool.
// Cheapest paid plan, monthly billing, as the provider lists it. US-dollar
// prices are converted at USD_TO_EUR for the total; the per-tool line keeps the
// provider's own currency.
//
// Checked on 13 December 2026:
// - Buffer Essentials: https://buffer.com/pricing: "$6 /month, 1 channel" (2 channels: Instagram + Facebook).
// - Brevo Starter: https://www.brevo.com/pricing/: "€7 per month".
// - ChatGPT Plus: https://chatgpt.com/nl-NL/pricing/: "€ 23 / maand".
// - Canva Pro: https://www.canva.com/nl_nl/prijzen/: €12 per maand.
// - Higgsfield Basic: https://higgsfield.ai/pricing: $9 per month (120 credits); price can differ per country.
// - Semrush Pro: https://www.semrush.com/prices/: $139.95 per month.
// - RepManager Basic: https://www.capterra.com/p/10034983/RepManager/: €40 per month (1 location, AI review replies).
// Higgsfield, Semrush and RepManager were read from price listings (Capterra and
// reviews dated late 2026), not from a direct page load: re-check them on the
// official page before a campaign. Update CHECKED when you re-check.

export const CHECKED = "13 december 2026";
export const USD_TO_EUR = 0.86;

export type ToolLogo = { icon: "buffer" | "brevo" | "semrush" } | { monogram: string; color: string };

export type ToolPrice = {
  task: string;
  tool: string;
  price: string;
  /** Monthly cost in euros, used for the total. */
  monthlyEur: number;
  source: string;
  logo: ToolLogo;
};

const usd = (n: number) => Math.round(n * USD_TO_EUR * 100) / 100;

export const TOOL_PRICES: ToolPrice[] = [
  { task: "Instagram- en Facebook-posts plannen", tool: "Buffer Essentials", price: "$6 per kanaal, 2 kanalen", monthlyEur: usd(12), source: "https://buffer.com/pricing", logo: { icon: "buffer" } },
  { task: "E-mailcampagnes versturen", tool: "Brevo Starter", price: "€7 per maand", monthlyEur: 7, source: "https://www.brevo.com/pricing/", logo: { icon: "brevo" } },
  { task: "Teksten laten schrijven met AI", tool: "ChatGPT Plus", price: "€23 per maand", monthlyEur: 23, source: "https://chatgpt.com/nl-NL/pricing/", logo: { monogram: "AI", color: "#10A37F" } },
  { task: "Posts en afbeeldingen ontwerpen", tool: "Canva Pro", price: "€12 per maand", monthlyEur: 12, source: "https://www.canva.com/nl_nl/prijzen/", logo: { monogram: "C", color: "#7D2AE8" } },
  { task: "Video's maken met AI", tool: "Higgsfield Basic", price: "$9 per maand", monthlyEur: usd(9), source: "https://higgsfield.ai/pricing", logo: { monogram: "H", color: "#111111" } },
  { task: "SEO-onderzoek en advies", tool: "Semrush Pro", price: "$139,95 per maand", monthlyEur: usd(139.95), source: "https://www.semrush.com/prices/", logo: { icon: "semrush" } },
  { task: "Google-reviews beantwoorden", tool: "RepManager Basic", price: "€40 per maand", monthlyEur: 40, source: "https://www.capterra.com/p/10034983/RepManager/", logo: { monogram: "R", color: "#F59E0B" } },
];

export const TOOLS_TOTAL_EUR = Math.round(TOOL_PRICES.reduce((s, t) => s + t.monthlyEur, 0));

/** What Mafix Growth also covers, without a separate tool price above. */
export const ALSO_IN_MAFIX = ["Klantberichten in één inbox", "Je merk en tone of voice op één plek"];
