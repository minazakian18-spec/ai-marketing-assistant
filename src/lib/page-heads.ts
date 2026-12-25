// Title and subtitle of every module, so the loading screen (page-loading.tsx)
// shows exactly the header the page itself will show and nothing jumps.
// tests/laadschermen.test.mjs checks that they stay equal to the pages.
export type PageShape = "dashboard" | "blokken" | "lijst" | "kaarten" | "tabel" | "kalender" | "gesprekken" | "agent" | "instellingen";
export const PAGE_HEADS: Record<string, { title: string; subtitle?: string; shape: PageShape; tabs?: boolean; action?: boolean }> = {
  "/dashboard": { title: "Dashboard", shape: "dashboard", action: true },
  "/inbox": { title: "Inbox", subtitle: "Klantberichten uit je gekoppelde kanalen op één plek.", shape: "gesprekken" },
  "/contacten": { title: "Contacten", subtitle: "Je klanten en e-mailcontacten, in groepen voor gerichte campagnes.", shape: "tabel" },
  "/studio": { title: "Content Studio", subtitle: "Maak, bewaar en plan al je content.", shape: "blokken", tabs: true },
  "/social": { title: "Social media", subtitle: "Resultaten van je social kanalen.", shape: "blokken", action: true },
  "/email": { title: "E-mailmarketing", subtitle: "Maak, plan en automatiseer je e-mailcampagnes.", shape: "blokken", tabs: true, action: true },
  "/calendar": { title: "Contentkalender", subtitle: "Plan, verplaats en keur al je content op één plek.", shape: "kalender", action: true },
  "/reviews": { title: "Reviews", subtitle: "Lees en beantwoord je Google-reviews vanuit één plek.", shape: "lijst", tabs: true, action: true },
  "/ads": { title: "Google Ads", subtitle: "Je campagnes en resultaten in één oogopslag, met voorstellen van Mafix die jij goedkeurt.", shape: "blokken", tabs: true, action: true },
  "/seo": { title: "SEO Intelligence", subtitle: "Ontdek hoe goed je website vindbaar is en wat je kunt verbeteren.", shape: "blokken" },
  "/inzichten": { title: "Inzichten", subtitle: "Ontdek hoe je marketing presteert en waar je kunt groeien.", shape: "blokken", tabs: true },
  "/brand-hub": { title: "Brand Hub", subtitle: "Het geheugen van je merk, gebruikt in al je posts, e-mails en antwoorden.", shape: "blokken" },
  "/library": { title: "Bibliotheek", subtitle: "Al je afbeeldingen, video's, logo's en creaties op één plek.", shape: "kaarten", action: true },
  "/account/integraties": { title: "Integraties", subtitle: "Koppel je kanalen en tools. Je geeft per dienst zelf toestemming.", shape: "instellingen" },
  "/account": { title: "Instellingen", subtitle: "Je account, je werkruimte en je abonnement.", shape: "instellingen" },
  "/beheer": { title: "Beheer", subtitle: "Aanvragen, toegang, abonnementen en facturen op één plek.", shape: "tabel", tabs: true },
};
/** The module a path belongs to: the longest match. */
export function pageHead(path: string) {
  const key = Object.keys(PAGE_HEADS).filter((h) => path === h || path.startsWith(h + "/")).sort((a, b) => b.length - a.length)[0];
  return key ? { href: key, ...PAGE_HEADS[key] } : undefined;
}
