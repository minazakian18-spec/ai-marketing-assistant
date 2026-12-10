// Optimalisaties for Google Ads: fixed rules on the account's own numbers
// (the report Mavix reads from Google Ads). No AI and no guesses: every item
// says what it is about, which numbers it is based on, why it matters, what
// the owner could do in Google Ads and what Mavix cannot see. Mavix never
// changes anything in Google Ads itself.

export type AdsTotals = { cost: number; clicks: number; impressions: number; conversions: number; value: number };
export type AdsReportLike = {
  current: AdsTotals;
  previous: AdsTotals;
  campaigns: ({ id: string; name: string; status: string; type: string; dailyBudget: number } & AdsTotals)[];
  searchTerms: ({ term: string } & AdsTotals)[];
};

export type Optimization = {
  id: string;
  level: "high" | "medium" | "info";
  /** What it is about. */
  title: string;
  /** The numbers it is based on (from the report, this period). */
  basis: string;
  why: string;
  action: string;
  /** What Mavix cannot see or what limits the conclusion. */
  limitation: string;
};

const eur = (n: number, currency = "EUR") => new Intl.NumberFormat("nl-NL", { style: "currency", currency }).format(n);
const pct = (n: number) => new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 }).format(n) + "%";
const ORDER = { high: 0, medium: 1, info: 2 } as const;

export function adsOptimizations(r: AdsReportLike, currency = "EUR"): Optimization[] {
  const out: Optimization[] = [];
  const total = r.current;
  const m = (n: number) => eur(n, currency);
  const conversionsMeasured = total.conversions > 0;

  // No conversions at all while money is spent: measuring first.
  if (total.cost >= 20 && !conversionsMeasured) {
    out.push({
      id: "no-conversions",
      level: "high",
      title: "Er zijn geen conversies gemeten",
      basis: `${m(total.cost)} uitgegeven en ${total.clicks} klikken in deze periode, 0 conversies.`,
      why: "Zonder conversies kan niemand zien welke advertenties klanten opleveren; ook Google kan dan niet slim bieden.",
      action: "Controleer in Google Ads bij Doelen > Conversies of conversiemeting (bijv. reserveringen, bellen, formulieren) actief is.",
      limitation: "Mavix ziet de instellingen van je conversiemeting niet; misschien is er bewust niets ingesteld.",
    });
  }

  for (const c of r.campaigns) {
    if (c.status !== "ENABLED") continue;
    // Spends money without results, while the account does measure conversions.
    if (conversionsMeasured && c.conversions === 0 && c.cost >= Math.max(25, total.cost * 0.1)) {
      out.push({
        id: "waste-" + c.id,
        level: "high",
        title: `Campagne "${c.name}" kost geld zonder conversies`,
        basis: `${m(c.cost)} uitgegeven (${pct((c.cost / total.cost) * 100)} van het totaal), ${c.clicks} klikken, 0 conversies.`,
        why: "Dit budget levert in deze periode geen meetbaar resultaat op, terwijl andere campagnes dat wel doen.",
        action: "Bekijk in Google Ads de zoektermen, advertenties en landingspagina van deze campagne. Overweeg het budget te verlagen of de campagne te pauzeren.",
        limitation: "Conversies kunnen later binnenkomen dan de klik, en sommige campagnes (bijv. naamsbekendheid) zijn niet voor conversies bedoeld.",
      });
    }
    // Rarely clicked: the ads do not appeal.
    const ctr = c.impressions ? (c.clicks / c.impressions) * 100 : 0;
    if (c.impressions >= 1000 && ctr < 1 && !/DISPLAY|VIDEO|DEMAND_GEN/i.test(c.type)) {
      out.push({
        id: "ctr-" + c.id,
        level: "medium",
        title: `Advertenties van "${c.name}" worden weinig aangeklikt`,
        basis: `${c.impressions.toLocaleString("nl-NL")} vertoningen, ${c.clicks} klikken: CTR ${pct(ctr)}.`,
        why: "Een lage klikratio betekent meestal dat de tekst niet aansluit bij waar mensen naar zoeken.",
        action: "Test nieuwe koppen en beschrijvingen die het zoekwoord en je voordeel noemen (zie Advertentie-ideeën).",
        limitation: "Wat een goede CTR is verschilt per branche en zoekwoord; Mavix vergelijkt niet met andere adverteerders.",
      });
    }
  }

  // The best campaign by cost per conversion: a candidate for more budget.
  const cpa = conversionsMeasured ? total.cost / total.conversions : 0;
  const best = r.campaigns.filter((c) => c.status === "ENABLED" && c.conversions >= 3).sort((a, b) => a.cost / a.conversions - b.cost / b.conversions)[0];
  if (best && cpa && best.cost / best.conversions < cpa * 0.7) {
    out.push({
      id: "best-" + best.id,
      level: "info",
      title: `Campagne "${best.name}" werkt het best`,
      basis: `${best.conversions.toLocaleString("nl-NL")} conversies voor ${m(best.cost / best.conversions)} per conversie; het account gemiddeld ${m(cpa)}.`,
      why: "Deze campagne levert conversies op voor minder geld dan gemiddeld.",
      action: "Controleer in Google Ads of het dagbudget van deze campagne vaak op is. Zo ja, overweeg budget te verschuiven van campagnes die minder opleveren.",
      limitation: "Mavix ziet niet of het budget beperkt is of hoeveel extra klikken er beschikbaar zijn; meer budget levert niet altijd evenredig meer op.",
    });
  }

  // Cost per conversion rose clearly compared with the previous period.
  const prev = r.previous;
  if (total.conversions >= 3 && prev.conversions >= 3) {
    const now = total.cost / total.conversions;
    const before = prev.cost / prev.conversions;
    if (now > before * 1.3) {
      out.push({
        id: "cpa-up",
        level: "medium",
        title: "Een conversie is duurder geworden",
        basis: `${m(now)} per conversie, tegen ${m(before)} in de periode ervoor (+${pct(((now - before) / before) * 100)}).`,
        why: "Je betaalt meer voor hetzelfde resultaat; dat kan komen door meer concurrentie, andere zoektermen of een minder goed werkende pagina.",
        action: "Vergelijk per campagne de kosten per conversie met de vorige periode en kijk welke zoektermen nieuw zijn.",
        limitation: "Seizoen en feestdagen kunnen dit verklaren; Mavix ziet geen wijzigingen die in Google Ads zijn gedaan.",
      });
    }
  }

  // Search terms with spend and no conversions: candidates for exclusion.
  if (conversionsMeasured) {
    const losers = r.searchTerms.filter((t) => t.conversions === 0 && t.clicks >= 5 && t.cost >= 10).sort((a, b) => b.cost - a.cost).slice(0, 5);
    if (losers.length) {
      out.push({
        id: "terms",
        level: "medium",
        title: losers.length === 1 ? "Een zoekterm kost geld zonder resultaat" : `${losers.length} zoektermen kosten geld zonder resultaat`,
        basis: losers.map((t) => `"${t.term}": ${m(t.cost)}, ${t.clicks} klikken, 0 conversies`).join("; ") + ".",
        why: "Mensen die hierop zoeken klikken wel, maar worden geen klant; dat is vaak een teken dat de zoekterm niet bij je aanbod past.",
        action: "Overweeg deze zoektermen in Google Ads toe te voegen als uitsluitingszoekwoord, als ze echt niet bij je aanbod passen.",
        limitation: "Bij weinig klikken kan het toeval zijn. Alleen zoektermen die Google toont zijn zichtbaar.",
      });
    }
  }

  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}
