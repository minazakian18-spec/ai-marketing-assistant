// Curated Google Ads knowledge for "Nieuwe advertentie-ideeën".
//
// Why a curated list (not RAG over scraped pages, not a trained model): Mavix
// needs a small, reviewed set of stable rules that the AI must follow and can
// cite. Each entry is a short Dutch summary of official Google Ads guidance,
// with the source title, a link to Google's own help (search link, so it keeps
// working when Google moves articles) and the date it was last checked.
// Updating: edit an entry, set `checked` to today and add a test if a rule
// changes. Entries older than STALE_DAYS are shown as "controle nodig".
// Never put customer data in here; this list is shared by every workspace.

export type AdsTopic = "campagnetypes" | "zoekwoorden" | "teksten" | "biedstrategie" | "budget" | "meten" | "lokaal" | "structuur" | "landingspagina" | "kwaliteit" | "statistiek";
export type AdsKnowledge = { id: string; topic: AdsTopic; title: string; text: string; source: string; url: string; checked: string };

const help = (q: string) => "https://support.google.com/google-ads/search?q=" + encodeURIComponent(q);
export const STALE_DAYS = 180;

export const ADS_KNOWLEDGE: AdsKnowledge[] = [
  { id: "match-types", topic: "zoekwoorden", title: "Zoekwoordtypes", text: "Er zijn drie zoekwoordtypes: breed (broad), woordgroep (phrase) en exact. Breed bereikt het meeste verkeer en werkt het best samen met Slim bieden; exact geeft de meeste controle. Zoektermen kunnen afwijken van het zoekwoord, dus controleer het zoektermenrapport.", source: "Google Ads Help: About keyword matching options", url: help("keyword matching options"), checked: "2026-12-08" },
  { id: "negative-keywords", topic: "zoekwoorden", title: "Uitsluitingszoekwoorden", text: "Uitsluitingszoekwoorden voorkomen dat advertenties worden getoond op zoektermen die niet passen. Haal ze uit het zoektermenrapport: termen met kosten maar zonder passende bedoeling. Uitsluitingen werken niet op nauwe varianten zoals gewone zoekwoorden dat doen.", source: "Google Ads Help: About negative keywords", url: help("negative keywords"), checked: "2026-12-08" },
  { id: "search-terms", topic: "zoekwoorden", title: "Zoektermenrapport", text: "Het zoektermenrapport toont de echte zoekopdrachten waarop advertenties zijn vertoond. Gebruik het om nieuwe zoekwoorden en uitsluitingen te vinden. Termen met weinig volume worden mogelijk niet getoond om privacyredenen.", source: "Google Ads Help: About the search terms report", url: help("search terms report"), checked: "2026-12-08" },
  { id: "rsa", topic: "teksten", title: "Responsieve zoekadvertenties", text: "Een responsieve zoekadvertentie heeft tot 15 koppen (max. 30 tekens) en 4 beschrijvingen (max. 90 tekens). Google combineert ze automatisch. Gebruik minstens enkele unieke koppen met het zoekwoord, het aanbod en een duidelijke oproep; vastzetten (pinnen) beperkt de combinaties.", source: "Google Ads Help: About responsive search ads", url: help("responsive search ads"), checked: "2026-12-08" },
  { id: "ad-strength", topic: "teksten", title: "Advertentiesterkte", text: "Advertentiesterkte beoordeelt hoe relevant en gevarieerd de teksten zijn. Het is een hulpmiddel bij het schrijven, geen directe factor in de veiling.", source: "Google Ads Help: About Ad Strength", url: help("ad strength responsive search ads"), checked: "2026-12-08" },
  { id: "assets", topic: "teksten", title: "Items (extensies)", text: "Items zoals sitelinks, highlights, gestructureerde fragmenten, oproep- en locatie-items maken een advertentie groter en informatiever. Voor lokale zaken zijn locatie- en oproepitems vaak het nuttigst.", source: "Google Ads Help: About assets", url: help("about assets sitelinks callouts"), checked: "2026-12-08" },
  { id: "smart-bidding", topic: "biedstrategie", title: "Slim bieden", text: "Slim bieden (Maximaal aantal conversies, Doel-CPA, Maximale conversiewaarde, Doel-ROAS) gebruikt conversiegegevens om per veiling te bieden. Het heeft betrouwbare conversiemeting nodig; zonder conversies is Maximaal aantal klikken of handmatig bieden logischer.", source: "Google Ads Help: About Smart Bidding", url: help("about smart bidding"), checked: "2026-12-08" },
  { id: "learning", topic: "biedstrategie", title: "Leerperiode", text: "Na een nieuwe biedstrategie of een grote wijziging heeft Slim bieden een leerperiode, meestal ongeveer een tot twee weken, of langer bij weinig conversies. Beoordeel resultaten pas daarna en wijzig niet te veel tegelijk.", source: "Google Ads Help: About bid strategy statuses (learning)", url: help("bid strategy learning status"), checked: "2026-12-08" },
  { id: "target-cpa", topic: "biedstrategie", title: "Doel-CPA kiezen", text: "Begin met een doel-CPA dicht bij de werkelijke kosten per conversie van de laatste weken. Een veel lager doel beperkt het bereik sterk.", source: "Google Ads Help: About Target CPA bidding", url: help("target CPA bidding"), checked: "2026-12-08" },
  { id: "daily-budget", topic: "budget", title: "Dagbudget", text: "Google kan op één dag tot twee keer het dagbudget uitgeven, maar per maand niet meer dan ongeveer 30,4 keer het dagbudget. Een campagne die 'beperkt door budget' is, mist vertoningen.", source: "Google Ads Help: About average daily budgets", url: help("average daily budget"), checked: "2026-12-08" },
  { id: "budget-changes", topic: "budget", title: "Budget stap voor stap aanpassen", text: "Grote budget- of doelwijzigingen kunnen een nieuwe leerperiode veroorzaken. Pas daarom geleidelijk aan en kijk tussendoor naar de resultaten. (Een vuistregel uit de praktijk is ongeveer 20-30% per keer; Google noemt geen vast percentage.)", source: "Google Ads Help: Bid strategy statuses; praktijkregel", url: help("bid strategy status learning budget change"), checked: "2026-12-08" },
  { id: "conversion-tracking", topic: "meten", title: "Conversiemeting", text: "Zonder conversiemeting kan niemand zien welke campagnes klanten opleveren. Meet de acties die echt waarde hebben (reservering, aankoop, telefoontje) en stel de rest in als secundaire conversie zodat ze niet mee bieden.", source: "Google Ads Help: About conversion tracking; primary and secondary conversion actions", url: help("primary secondary conversion actions"), checked: "2026-12-08" },
  { id: "conversion-values", topic: "meten", title: "Waarde per conversie", text: "Geef conversies een waarde als ze niet even veel opleveren. Een aankoop is meer waard dan een klik op het menu; met waarden kan Google sturen op opbrengst in plaats van op aantallen.", source: "Google Ads Help: About conversion values", url: help("about conversion values"), checked: "2026-12-08" },
  { id: "attribution", topic: "meten", title: "Attributie", text: "Datagedreven attributie verdeelt de waarde van een conversie over de klikken die eraan bijdroegen. Het is de standaard voor de meeste conversieacties.", source: "Google Ads Help: About attribution models", url: help("data-driven attribution"), checked: "2026-12-08" },
  { id: "local", topic: "lokaal", title: "Lokale doelen", text: "Voor zaken met een vestiging tellen lokale acties zoals routebeschrijvingen, telefoontjes en winkelbezoeken. Koppel het Google Bedrijfsprofiel voor locatie-items en lokale doelen.", source: "Google Ads Help: About location assets; local actions", url: help("location assets business profile"), checked: "2026-12-08" },
  { id: "geo", topic: "lokaal", title: "Locatietargeting", text: "Kies bij locatieopties 'Aanwezigheid' als je alleen mensen wilt bereiken die echt in het gebied zijn of er regelmatig komen, en niet mensen die er alleen interesse in tonen.", source: "Google Ads Help: About advanced location options", url: help("location options presence interest"), checked: "2026-12-08" },
  { id: "schedule", topic: "lokaal", title: "Advertentieplanning", text: "Met een advertentieplanning kies je dagen en tijden waarop advertenties lopen, bijvoorbeeld alleen rond openingstijden als telefoontjes het doel zijn.", source: "Google Ads Help: About ad scheduling", url: help("ad scheduling"), checked: "2026-12-08" },
  { id: "pmax", topic: "campagnetypes", title: "Performance Max", text: "Performance Max toont advertenties op alle Google-kanalen vanuit één campagne en gebruikt conversiedoelen. Het werkt het best met goede conversiemeting, voldoende budget en sterke items (teksten, afbeeldingen, video). Geef het enkele weken voor beoordeling.", source: "Google Ads Help: About Performance Max campaigns", url: help("performance max campaigns"), checked: "2026-12-08" },
  { id: "search-campaign", topic: "campagnetypes", title: "Zoekcampagnes", text: "Zoekcampagnes tonen tekstadvertenties aan mensen die actief zoeken. Voor een kleine lokale zaak met een beperkt budget is een zoekcampagne op de belangrijkste diensten plus de plaatsnaam vaak een overzichtelijke start.", source: "Google Ads Help: About Search campaigns", url: help("about search campaigns"), checked: "2026-12-08" },
  { id: "display", topic: "campagnetypes", title: "Display", text: "Displaycampagnes tonen beeldadvertenties op websites en apps. Ze zijn vooral geschikt voor naamsbekendheid en remarketing, minder voor directe aanvragen.", source: "Google Ads Help: About Display campaigns", url: help("about display campaigns"), checked: "2026-12-08" },
  { id: "shopping", topic: "campagnetypes", title: "Shopping", text: "Shoppingcampagnes vereisen een Merchant Center-account met een productfeed. Alleen zinvol voor zaken die producten online verkopen.", source: "Google Ads Help: About Shopping campaigns", url: help("about shopping campaigns merchant center"), checked: "2026-12-08" },
  { id: "structure", topic: "structuur", title: "Campagnestructuur", text: "Groepeer zoekwoorden met hetzelfde onderwerp in één advertentiegroep, zodat de advertentie en landingspagina goed aansluiten. Splits campagnes vooral wanneer budget, doel of locatie verschillen.", source: "Google Ads Help: Organize your account for success", url: help("organize account structure ad groups"), checked: "2026-12-08" },
  { id: "landing", topic: "landingspagina", title: "Landingspagina", text: "De landingspagina moet aansluiten op het zoekwoord en de advertentie, snel laden (ook mobiel) en een duidelijke volgende stap hebben.", source: "Google Ads Help: About landing page experience", url: help("landing page experience"), checked: "2026-12-08" },
  { id: "quality-score", topic: "kwaliteit", title: "Kwaliteitsscore", text: "De kwaliteitsscore (1-10) is een diagnose op zoekwoordniveau op basis van verwachte CTR, advertentierelevantie en landingspagina-ervaring. Het is geen directe veilinginput, maar wijst aan wat beter kan.", source: "Google Ads Help: About Quality Score", url: help("about quality score"), checked: "2026-12-08" },
  { id: "significance", topic: "statistiek", title: "Genoeg gegevens", text: "Kleine aantallen klikken of conversies schommelen sterk. Trek pas conclusies over een zoekwoord of advertentie als er genoeg gegevens zijn, en vergelijk perioden van gelijke lengte. Bij een paar conversies is een verschil vaak toeval.", source: "Algemene statistiek; Google Ads Help: Experiments", url: help("campaign experiments statistical significance"), checked: "2026-12-08" },
  { id: "policies", topic: "teksten", title: "Advertentiebeleid", text: "Advertenties moeten voldoen aan het Google Ads-beleid: geen misleidende claims, correcte prijzen en aanbiedingen, en geen hoofdletters of leestekens om aandacht te trekken.", source: "Google Ads policies", url: "https://support.google.com/adspolicy", checked: "2026-12-08" },
];

export const IDEA_FOCUS = {
  analyse: { label: "AI-analyse uitvoeren", topics: ["meten", "structuur", "budget", "biedstrategie", "zoekwoorden", "statistiek"] },
  nieuw: { label: "Nieuwe campagne bedenken", topics: ["campagnetypes", "structuur", "lokaal", "budget", "biedstrategie", "teksten", "meten"] },
  verbeteren: { label: "Bestaande campagnes verbeteren", topics: ["zoekwoorden", "biedstrategie", "budget", "kwaliteit", "landingspagina", "statistiek"] },
  zoekwoorden: { label: "Zoekwoorden ontdekken", topics: ["zoekwoorden", "lokaal", "structuur"] },
  teksten: { label: "Advertentieteksten genereren", topics: ["teksten", "landingspagina"] },
  budget: { label: "Budget optimaliseren", topics: ["budget", "biedstrategie", "statistiek", "meten"] },
} as const satisfies Record<string, { label: string; topics: AdsTopic[] }>;
export type IdeaFocus = keyof typeof IDEA_FOCUS;

/** The knowledge entries for one focus (the retrieval step). */
export function knowledgeFor(focus: IdeaFocus) {
  const topics: readonly AdsTopic[] = IDEA_FOCUS[focus].topics;
  return ADS_KNOWLEDGE.filter((k) => topics.includes(k.topic));
}
export const isStale = (k: AdsKnowledge, now = Date.now()) => now - Date.parse(k.checked) > STALE_DAYS * 86400000;

// ---------------------------------------------------------------- Recommendations

export type Confidence = "laag" | "middel" | "hoog";
export type AdsIdea = {
  title: string;
  kind: "nieuwe campagne" | "verbetering" | "zoekwoorden" | "teksten" | "budget" | "meten";
  what: string;
  why: string;
  data_basis: string;
  impact: string;
  risks: string;
  how_to_apply: string[];
  confidence: Confidence;
  confidence_reason: string;
  knowledge: string[];
  campaign?: { type: string; goal: string; ad_groups: string[]; audience: string; locations: string; bidding: string; daily_budget: number | null; landing_page: string; tracking: string } | null;
  keywords: string[];
  negative_keywords: string[];
  headlines: string[];
  descriptions: string[];
};
export type IdeasResult = { focus: IdeaFocus; summary: string; ideas: AdsIdea[]; missing_data: string[]; based_on: { ads_data: boolean; period: string | null } };

/** A saved idea; status changes are kept as an audit trail. */
export type SavedAdsIdea = { id: string; focus: IdeaFocus; idea: AdsIdea; status: "concept" | "toegepast" | "afgewezen"; createdAt: string; history: { at: string; status: SavedAdsIdea["status"] }[] };

export function adsIdeasValid(v: unknown) {
  if (v === undefined) return true;
  if (!Array.isArray(v) || v.length > 300) return false;
  return v.every((x) => x && typeof x === "object" && typeof x.id === "string" && x.id.length <= 64 && ["concept", "toegepast", "afgewezen"].includes(x.status) && x.idea && typeof x.idea.title === "string" && JSON.stringify(x).length <= 20000);
}

/** Owner-set values per conversion action (e.g. "Reservering": 40). */
export function conversionValuesValid(v: unknown) {
  if (v === undefined) return true;
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const e = Object.entries(v as Record<string, unknown>);
  return e.length <= 20 && e.every(([k, n]) => k.length <= 80 && typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100000);
}
