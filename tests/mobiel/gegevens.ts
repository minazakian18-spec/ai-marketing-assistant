import { defaultEmail } from "../../src/lib/email-model.ts";
// Vaste testgegevens voor de telefoontests. Alles is verzonnen; er zitten
// expres lange namen, lange woorden en veel regels in.
export const NU = "2026-12-16T10:00:00+01:00";
export const dag = (n: number, uur = 17) => new Date(Date.parse("2026-12-16T00:00:00+01:00") + n * 864e5 + uur * 36e5).toISOString();
export const plaatje = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAHgAAACWCAIAAACaSNt3AAAE5UlEQVR42u3cSXLjNhiG4T4UDgCAMwlgmVVm9+Tu9pzxIjlgHyDLrFN0VO2S87+JRGsAyb/quYDeQmEj4nv1tTUyBzwoQAkqUIMGtKADPRhAABEk2SsNraE1tIbW0PmG/sYamQMeFKAEFahBA1rQgR4MIIAIkkxDa2gNraE1dMahv7VG5oAHBShBBWrQgBZ0oAcDCCCCJNPQGlpDa2gNnXHo76yROeBBAUpQgRo0oAUd6MEAAoggyTS0htbQGlpDZxz6e2tkDnhQgBJUoAYNaEEHejCAACJIMg2toTW0htbQGYf+wRqZAx4UoAQVqEEDWtCBHgwggAiSTENraA2toTV0xqF/tEbmgAcFKEEFatCAFnSgBwMIIIIk09CrD/3Xn5+n0dD/H3pyXIyuoY+dGHOfK/SFNTIHPChACarRUfv+20VnLnowgAAiSLKzhT5x4q3cKwl9xsT/lXthoTOpLLReTOisEgu5jx36tTUyBzwoQDnKtvI/Xvfm9QACiCDJThE688qb1rMO/cIf//mPr/Z1+Nz5hz5l3wMWn1noMyZ+ee6jhH5jjcwBD4onOSR+Ye43g9kIIIIkO3zorBK/JPdyQp8s8bTcWYfOvPKU1hmGnkXlvVsfKvRba2QOeNlcEk/I/TYYQQRJdtLQWVXevXVGoWda+UWtTx96jpfGAS6QPENnW3n6od439DtrZA74LQuovHvrd8E8iSDJjh56FpV3bH220Is5zlMOdVahZ1R570OtoTMN/d4amQN+Y3mVd2z9PphRBEmmofMOvdTKe7TW0CsKPevKu7SeEvrSGpkDfrTy0JfBXEaQZFNCL/ve2PH2OH/oBVTe6VBraA297tAfrJE5oKEffYhGlmQaWkNraA2toTMO/dEamQMa+tHHaGRJpqE1tIbW0Bo649CfrJE5oKEffYpGlmQaWkNraA2dReiV/MOyd+gra2QO+NHKQ18FcxVBkmnoOYde/HcdGnpxoa9W/O3dWHlC6GtrZA74jdWGvg5mFEGSTQ99vcrvozeVNfRKQy/vDct5Ql+v7FXWU+UJoW+skTngt6zqneFNME8iSLKXhr5ZzcvZrcrZhl7AW/Dzh75ZwbrB88rnCn2z6L0OofKE0LfWyBzwsgUv0NwGI4ggyQ4W+nahm0py5fOGvl3cStjtYDINfbug3bux8jJCZ77keODQd9bIHPCgeLKAbdK7wWwEEEGSHSX03czXdp8q5x/6brb70VuVZxH6boaL6M8rzyX0aCYb/0Liw4a+t0bmgAcFKEeZV77vzf0AAoggyU4UOufWY+Ulhc4w9ybxIkPn03qr8iJDnz3388SnCf1gjcwBDwpQgmp04sQPnXnowQACiCDJzhz6i6P3/WLloY+Ueyuxht5Sb0yP25pRBzT0s9DPNaAFuYX+yRqZAx4UoAQVqEEDWtCBHgwggAiSTENraA2toTV0xqF/tkbmgAcFKEEFatCAFnSgBwMIIIIk09AaWkNraA2dcehfrJE54EEBSlCBGjSgBR3owQACiCDJNLSG1tAaWkNnHPpXa2QOeFCAElSgBg1oQQd6MIAAIkgyDa2hNbSG1tAZh/7NGpkDHhSgBBWoQQNa0IEeDCCACJJMQ2toDa2hNXTGoX+3RuaABwUoQQVq0IAWdKAHAwgggiTT0BpaQ2toDZ1v6L8Btg3lAg5vnycAAAAASUVORK5CYII=";

const bericht = (i: number, status: string, d: number, title: string) => ({
  id: "post-" + i, prompt: title, title,
  caption: title + ". Kom gezellig langs en neem je familie mee. Reserveren kan via onze website of telefonisch.",
  hashtags: "#restaurant #utrecht #lekkereten", status, contentType: i % 3 ? "Post" : "Story", source: "manual",
  date: dag(d, 12 + (i % 6)), createdAt: dag(-10 - i), variant: i % 3, media: [plaatje], platforms: i % 2 ? ["instagram"] : ["instagram", "facebook"],
  ...(status === "failed" ? { failureReason: "Instagram gaf geen antwoord. Controleer op Instagram of het bericht er staat voordat je het opnieuw probeert." } : {}),
});
const email = (i: number, status: string, d: number, title: string) => ({
  id: "mail-" + i, title, kind: i % 2 ? "Create Newsletter" : "Create Welcome Email", prompt: title, subject: title + ": alleen deze week voor onze vaste gasten",
  preview: "Een kleine verrassing voor jou", sender: "Ristorante Da Giovanni", audience: "Alle contacten",
  body: "Beste gast,\n\nDeze maand hebben we iets bijzonders voor je klaarstaan.\n\nTot snel,\nGiovanni", cta: "Reserveer een tafel", ctaUrl: "https://voorbeeld.test/reserveren",
  hero: "", footer: "Ristorante Da Giovanni, Voorbeeldstraat 1, Utrecht", status, date: dag(d, 10), createdAt: dag(-12 - i), source: "manual", variant: i % 3, reason: "",
});
const wanneer = { createdAt: dag(-3), updatedAt: dag(-2) };

export const werkruimte = {
  profile: {
    name: "Ristorante Da Giovanni & Zonen Utrecht", industry: "Restaurant", audience: "Gezinnen en stellen uit Utrecht en omgeving", description: "Italiaans familierestaurant met verse pasta en pizza uit de houtoven.",
    voice: "Persoonlijk en enthousiast", website: "https://www.ristorantedagiovanni-utrecht.voorbeeld.test", phone: "030 123 45 67", address: "Voorbeeldstraat 1", postalCode: "3511 AA", city: "Utrecht", country: "Nederland", vatNumber: "",
  },
  posts: [
    bericht(1, "scheduled", 0, "Verse truffelpasta van de chef"), bericht(2, "scheduled", 1, "Kerstmenu met zes gangen, reserveer nu je tafel bij het raam"), bericht(3, "draft", 0, "Achter de schermen in de keuken"),
    bericht(4, "approved", 2, "Nieuwe wijnkaart"), bericht(5, "published", -2, "Pizza van de maand: tartufo"), bericht(6, "failed", -1, "Kinderen eten gratis op woensdag"),
    bericht(7, "draft", 4, "Welkomstdrankje voor nieuwe gasten"), bericht(8, "scheduled", 2, "Zondag live muziek"), bericht(9, "published", -6, "Bedankt voor 1000 volgers"), bericht(10, "rejected", -4, "Oud concept"),
  ],
  email: {
    settings: defaultEmail,
    campaigns: [email(1, "scheduled", 1, "Kerstmenu voor vaste gasten"), email(2, "draft", 3, "Welkom bij de eindejaarsnieuwsbrief met Nieuwjaarsreceptie-uitnodiging"), email(3, "sent", -7, "Nieuwsbrief december"), email(4, "approved", 5, "Laatste tafels voor oudjaarsavond")],
  },
  contacts: Array.from({ length: 24 }, (_, i) => ({
    id: "contact-" + i, firstName: ["Anna", "Bram", "Christina-Alexandra", "Daan"][i % 4], lastName: ["de Vries", "van der Meulen-Oosterhuizen", "Bakker", "Jansen"][(i + 1) % 4],
    email: i === 2 ? "christina-alexandra.vandermeulen-oosterhuizen@eenheellangdomein.voorbeeld.test" : "gast" + i + "@voorbeeld.test", phone: "06 12 34 56 " + String(10 + i), group: ["Vaste gasten", "Nieuwsbrief", "Zakelijk"][i % 3],
    status: ["Ingeschreven", "Ingeschreven", "Niet bevestigd", "Uitgeschreven"][i % 4], source: ["manual", "import", "newsletter"][i % 3], origin: i % 5 ? undefined : "thuisbezorgd", tags: i % 3 ? [] : ["vip"], createdAt: dag(-30 - i),
  })),
  account: { firstName: "Giovanni", lastName: "van den Broek-Rossi", email: "giovanni@voorbeeld.test", phone: "06 12345678", photo: "" },
  notifications: { approval: true, scheduled: true, campaign: true, billing: true, updates: false },
  integrations: { instagram: false, email: false, outlook: false, googleBusiness: false, website: false, shopify: false, woocommerce: false },
  calendar: {
    events: [
      { id: "11111111-1111-4111-8111-111111111111", calendarId: "mavix:marketing", title: "Overleg met de fotograaf over de nieuwe menukaart", description: "Neem de oude kaart mee.", location: "Restaurant", allDay: false, start: dag(0, 14), end: dag(0, 15), reminder: "default", ...wanneer },
    ],
  },
  copies: [
    { id: "tekst-1", title: "Flyer voor de buurt", kind: "flyer", prompt: "Flyer", body: "Kom proeven bij Da Giovanni.", status: "draft", ...wanneer },
    { id: "tekst-2", title: "Over ons op de website", kind: "website", prompt: "Over ons", body: "Al dertig jaar koken wij met liefde.", status: "ready", ...wanneer },
  ],
  ideas: [
    { id: "idee-1", title: "Kerstbrunch op tweede kerstdag voor hele families", note: "Vraag de chef om een foto.", source: "own", occasion: "Kerst", channel: "instagram", ...wanneer },
    { id: "idee-2", title: "Valentijnsmenu voor twee", source: "mafix", occasion: "Valentijnsdag", channel: "email", ...wanneer },
  ],
  notes: [
    { id: "notitie-1", title: "Leveranciers", body: "Truffel komt op dinsdag.\nBel Marco.", pinned: true, ...wanneer },
    { id: "notitie-2", title: "Openingstijden feestdagen", body: "Eerste kerstdag open tot 22:00.", pinned: false, ...wanneer },
  ],
};
