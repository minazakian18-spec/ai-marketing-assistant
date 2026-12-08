# Mavix — herontwerp in Stripe-richting (december 2026)

Branch: `feature/mavix-stripe-inspired-redesign`
Commits: deel 1 `c1be91d` (app-schil, ontwerpsysteem, kernmodules), deel 2 `e23a5e3` (publieke site), deel 3 (app-modules, statussen, prestaties, documentatie).
Niet gepusht en niet gedeployed; dat gebeurt pas na akkoord van de eigenaar.

## 1. Wat er is bekeken

- **Stripe**: de publieke site (home, productpagina's, prijzen) en de documentatie. Bekeken op opbouw, ritme, typografie, knoppen, formulieren en tabellen. Het Stripe Dashboard is **niet** bekeken, want daarvoor is een login nodig. Er zijn geen assets, lettertypen of code van Stripe overgenomen. Mavix gebruikt Inter, de eigen indigo uit het logo (#5a3fd9) en eigen illustraties in HTML.
- **Mavix**: alle publieke pagina's en alle app-modules in testmodus. De gebruiker gebruikte daarbij een geïsoleerd Chrome-profiel; bestaande browserdata zijn niet aangeraakt. Elke pagina is voor en na de wijziging vastgelegd met screenshots op 1440 px, en een selectie op 1920/1366/1024/768/390 px.

## 2. Checklist van de opdracht

| Onderdeel | Status |
|---|---|
| Eén ontwerpsysteem (Inter, titel 26px, body 14px, knoppen met alle staten, velden, tabellen, tabs, dialogen, lege/laad-/foutstaten) | Klaar. Zie `docs/DESIGN-SYSTEM.md` |
| AI-slop weg (paarse verlopen, gloed, icoontegels, stippen, nep-trends) | Klaar in app en publieke site |
| Header met Product-megamenu (Marketing / Klantcommunicatie / Groei en prestaties / AI), Oplossingen, Integraties, Prijzen, Inloggen, Demo aanvragen | Klaar. Werkt met hover, klik, toetsenbord, Escape en focusherstel |
| Hero "Alle marketing. Eén intelligent platform." met "Plan een demo" en "Ontdek Mavix" | Klaar |
| Prijspagina zonder verzonnen prijzen | Klaar. De prijzen komen ongewijzigd uit de bestaande `PLANS`-configuratie |
| Inlogpagina | Klaar |
| Zijbalk 220–250px met groepen | Klaar: 232px, met de groepen algemeen / Marketing / Groei / Bedrijf |
| Bovenbalk met alleen echte bediening | Klaar: paginazoeker (/), Agent, accountmenu |
| Dashboard zonder Recente activiteit | Klaar |
| Agent zonder startknoppen | Klaar. De voorbeelden staan als wisselende placeholder in het veld (Tab neemt een voorbeeld over) |
| Inbox zonder vier mapweergaven | Klaar. Statusfilters zitten in één filtermenu |
| Content Studio als creatieve werkplek | Klaar: kanaalkaarten zonder icoontegels, rustige sectietitels |
| Automatisering bij Social en E-mail als "Binnenkort" | Klaar |
| Reviews-overzicht met alleen cijfers | Klaar |
| Reviewacties Beantwoorden / Voorstel van Mavix / Verbeter met Mavix | Klaar. Bestond al en is ongewijzigd |
| Google Ads met gegroepeerde cijfers en gestructureerde AI-voorstellen | Gegroepeerde cijfers: klaar. Voorstellen: in code gestructureerd, met soort, inspanning, kerncijfers, budget en stappen. **Niet visueel gecontroleerd**: hiervoor is een gekoppeld Ads-account nodig |
| Inzichten in tabbladen | Klaar |
| Brand Hub stap voor stap | Klaar. De stappen bestonden al (`brand-steps.tsx`); ze volgen nu de nieuwe tokens. De structuur is niet gewijzigd |
| Bibliotheek gericht op bestanden | **Niet visueel gecontroleerd**: de pagina vraagt om een echt account |
| Integratiestatussen Verbonden / Niet verbonden / Actie vereist / Opnieuw verbinden / Binnenkort | Klaar. Zie §5 voor twee bewuste aanvullingen |
| Instellingen logisch ingedeeld, gevaarlijke acties apart | Klaar: groepen Persoonlijk / Werkruimte en een aparte rode zone |
| Responsief op 1920/1440/1366/1024/768/390 | Gecontroleerd: 13 pagina's × 5 breedtes plus 20 pagina's op 1440, zonder horizontale overloop |
| WCAG 2.2 AA | Contrast is doorgerekend (§7); focus, Escape en aria zijn met de hand gecontroleerd. **Geen geautomatiseerde audit gedraaid** |
| Gemeten prestaties | Klaar (§6) |

## 3. Ontwerpsysteem in het kort

De volledige beschrijving staat in `docs/DESIGN-SYSTEM.md`.

- **App** (`src/app/app-theme.css`, als laatste geladen):
  - kleuren: accent #5a3fd9, ink #1a1f36, tekst #30354a, muted #576072, lijnen #e3e8ee;
  - maten: paginatitel 26/650, sectietitel 16/600, body 14px; knoppen en velden 32–36px, badges 20px, kaarten 8px;
  - geen verlopen en geen gekleurde schaduwen;
  - zwevende lagen (menu's, dialogen) krijgen één neutrale schaduw.
- **Publieke site** (`src/app/marketing-theme.css`, alles onder `.mkt`):
  - navy koppen (#0d1530) en haarlijnen;
  - kaarten van 8px en productvensters van 12px;
  - één schuine kleurband in de hero. Die animeert alleen via transform en staat stil bij reduced motion.
- **Statussen**:
  - één woordenschat voor alle integraties;
  - de kleuren komen uit `data-status`-regels, zodat alle modules dezelfde badges gebruiken.

## 4. Status per pagina

| Pagina | Wat er veranderd is |
|---|---|
| Home | Nieuwe header en megamenu. Nieuwe hero met eigen productillustratie, die duidelijk gemarkeerd is als "Illustratie met voorbeeldgegevens, geen klantresultaten". Secties in rustige tokens. Eén echte testimonial als citaat. Kunstmatige stijgende grafieken zijn verwijderd |
| Prijzen | Opgemaakt in de sitetokens. Prijzen en pakketinhoud zijn niet aangepast |
| Inloggen / Registreren / Wachtwoord | Lichte introductiekolom en rustige formulierkolom; demo-knop als secundaire actie met een uitleg op één regel. Lege Suspense-fallback vervangen, waardoor de layoutverschuiving (CLS 0,26) weg is |
| Demo aanvragen | Formulierafstanden en de consentregel gerepareerd |
| Dashboard | Titel met datum, compacte Agent-invoer, overzichtsblok dat eerlijk "Nog geen gegevens" toont, to-do's en planning |
| Mavix Agent | Geen startknoppen; voorbeelden als placeholder |
| Inbox | Eén filtermenu in plaats van vier mappen; statuslabels volgens de nieuwe woordenschat |
| Contacten | Overgenomen in de nieuwe tokens (tabel, chips, velden) |
| Content Studio | Kanaalkaarten zonder tegels, sectietitels 16/600, voettekst met verwijzing naar de Brand Hub |
| Social media / E-mailmarketing | Tabbladen als tekst met onderstreping; Automatisering als "Binnenkort" |
| Contentkalender | Het knopje "Maken" stond in een witte halve pil (fout uit deel 1, opgelost). De status van Google Agenda staat nu onder de naam en gebruikt de nieuwe woordenschat |
| Reviews | Overzicht met alleen cijfers en sterrenverdeling; acties ongewijzigd |
| Google Ads | Niet gekoppeld: geen nep-trendgrafiek meer, maar een checklist "Klaar voor de koppeling" en een functielijst. Gekoppeld: gegroepeerde cijfers en gestructureerde voorstellen (niet visueel gecontroleerd) |
| SEO Intelligence | Cijferblok en tabbladen in de nieuwe stijl |
| Inzichten | Tabbladen; dubbele witruimte tussen titel, tabbladen en inhoud weggehaald |
| Brand Hub | Bestaande stappen in de nieuwe tokens; structuur ongewijzigd |
| Bibliotheek | Alleen in code nagelopen; niet visueel gecontroleerd |
| Integraties | Platte lijst zonder losse kaarten; statussen volgens de woordenschat. In testmodus heten links naar modulepagina's "Bekijken" in plaats van "Koppelen" |
| Instellingen | Groepen Persoonlijk / Werkruimte; actieve link in accentkleur; gevaarlijke acties in een aparte rode zone |

## 5. Technische wijzigingen in deel 3

- **Integratiestatussen**:
  - `STATE_TEXT` en `STATE_DETAIL` op `account/integraties`; het detailpaneel noemt de concrete actie, zoals "Actie vereist: geef opnieuw toestemming";
  - Google-integratiekaart, Google-accountkaart, het kanalenrail in de Inbox en `lib/integration-health.ts` zijn gelijkgetrokken;
  - "Opnieuw koppelen" heet overal "Opnieuw verbinden": kalender, Ads, Inbox, Analytics, Instagram, admin, Search Console en dashboard-to-do's;
  - **Bewust behouden**: "Beperkt", "Wacht op provider/Google" en "Nog niet ingericht". Deze vallen buiten de vijf gevraagde statussen. Ze erin persen zou de gebruiker iets onjuists vertellen, zoals "Actie vereist" terwijl je alleen op Google kunt wachten.
- **Prestaties**:
  - de hero-kleurband animeert via `transform` op een pseudo-element van 200% breed. Dat loopt op de compositor; er is geen `background-position`-animatie meer die elk frame opnieuw schildert;
  - Suspense-fallbacks op de auth-pagina's.
- **Opmaak**:
  - overlayregel richt zich op `.ui-menu-list` in plaats van de wrapper;
  - cijferblokken blijven op telefoons twee kolommen;
  - Instellingen-navigatie;
  - Content Studio-kanalen;
  - voetteksten van de werkplekken;
  - integratierijen.
- **Thema "paars"**: effen zijbalk (#2e0c74) in plaats van een verloop.
- **Lint**: twee ESLint-fouten in `global-search.tsx` opgelost (memo-afhankelijkheid en een variabele die tijdens het renderen werd overschreven).
- **Tests**: verwachtingen bijgewerkt naar de nieuwe labels in `tests/integrations-phase3.test.mjs` en `tests/phase5.test.mjs`.

## 6. Prestaties (gemeten)

Gemeten met een headless Chrome-script over CDP. Per meting 5 runs, mediaan, cache uit, productiebuild (`next start`). "Voor" is commit `a23bb29`, "na" is de huidige build.

| Pagina | Voor | Na |
|---|---|---|
| Home, desktop | LCP 148 ms, 507 KB, DCL 153 ms | LCP 92 ms, 412 KB, DCL 175 ms, CLS 0,005 |
| Prijzen, desktop | LCP 104 ms | LCP 68 ms |
| Inloggen | CLS 0,255 | CLS 0 |
| Home, mobiel (390 px, 4× CPU-vertraging) | LCP 540–620 ms, DCL 717–772 ms | LCP 572–648 ms (binnen de ruis), DCL 777–879 ms |
| /dashboard (testmodus) | LCP 68 ms, 367 KB | LCP 72 ms, 375 KB |
| /reviews (testmodus) | LCP 56 ms, 382 KB | LCP 52 ms, 392 KB |
| /studio (testmodus) | LCP 328 ms | LCP 48 ms |

Eerlijke kanttekening: de DCL op mobiel is 50–110 ms hoger. Oorzaak: ongeveer 125 extra DOM-knopen voor de productillustratie en het megamenu, en ongeveer 4 KB extra CSS. Dit zijn localhost-metingen. Het netwerk van een echte bezoeker is niet nagebootst.

## 7. Toegankelijkheid

De contrastverhoudingen zijn uitgerekend met de WCAG-formule:

| Paar | Verhouding |
|---|---|
| App-tekst #30354a op wit | 12,11 |
| Muted #576072 op wit / op zijbalk #f9fafb | 6,32 / 6,05 |
| Subtle #687385 op wit (iconen, hulptekst) | 4,79 |
| Witte tekst op accentknop #5a3fd9 | 6,67 |
| Accenttekst #4a31c2 op accent-soft #f2effd | 7,39 |
| Badges (waarschuwing, succes, gevaar, info, neutraal) | 5,94 / 5,48 / 5,49 / 5,31 / 7,57 |
| Demobalk #6b3a05 op #fdf1dc | 8,42 |
| Site-tekst #425466 / muted #5b6b7f op wit | 7,80 / 5,45 |
| Eyebrow #b9a8ff op navy #0d1530 | 8,66 |

Alle tekstparen halen AA (4,5:1).

Met de hand gecontroleerd:
- het megamenu met het toetsenbord: Tab, Enter, Escape en focusherstel;
- zichtbare focusringen;
- `aria-current` in de navigatie;
- de productillustratie is `aria-hidden` en heeft een beschrijvend label op het figure-element;
- reduced motion zet de band en de reveal-animaties stil.

**Niet gedaan**: een geautomatiseerde audit (axe/Lighthouse) en een test met een schermlezer.

## 8. Uitgevoerde controles

Al deze controles zijn echt uitgevoerd, op 8 december 2026:

- `npx tsc --noEmit`: exit 0
- `npx eslint src`: 0 fouten, 18 waarschuwingen. Daarvan zijn er 15 bestaand en 3 nieuw: `<img>` voor het SVG-merkteken in `app-shell.tsx` en `hero.tsx`
- `npm test`: 459 geslaagd, 0 mislukt
- `npm run build`: geslaagd (96 pagina's)
- Screenshots in een geïsoleerd headless Chrome-profiel:
  - 20 pagina's op 1440 px: 0 console-fouten, 0 horizontale overloop;
  - 13 pagina's × 1920/1366/1024/768/390 px: 65 opnames, 0 overloop;
  - thema's Donker en Paars op Dashboard en Reviews.
- Megamenu: hover, klik, toetsenbord en Escape gecontroleerd in het browserpaneel.

Tijdens de tests is niets verstuurd, gepubliceerd of verwijderd. Er zijn geen advertentie-instellingen gewijzigd en er is geen productiedata aangeraakt.

## 9. Scores (subjectief, 1–10)

| Onderdeel | Voor | Na | Waarom |
|---|---|---|---|
| Visuele samenhang app | 5 | 8 | Eén set tokens, titels, knoppen en badges over alle modules. Nog niet 9: Inbox (20px) en Agent wijken bewust af qua titel, en enkele oudere stylesheets worden nog overschreven in plaats van opgeruimd |
| Publieke site | 5 | 8 | Rustige hero, echte navigatie, geen nep-trends. Nog niet 9: de illustratie is een nabootsing in HTML, geen echte productopname, en de secties onder de hero volgen nog de oude opbouw |
| Typografie en hiërarchie | 6 | 8 | Vaste schaal (26/16/14) |
| Eerlijkheid van gegevens | 7 | 9 | Overal "Nog geen gegevens" of "voorbeeldgegevens"; illustratie gemarkeerd; geen verzonnen groei |
| Integratiestatussen | 5 | 8 | Eén woordenschat; drie extra eerlijke statussen blijven bestaan |
| Responsief | 7 | 8 | Geen overloop op zes breedtes; cijferblokken op telefoons in twee kolommen |
| Toegankelijkheid | 6 | 7 | Contrast doorgerekend en handmatige controles, maar geen geautomatiseerde audit |
| Prestaties | 8 | 8 | Desktop sneller, login zonder CLS; mobiel iets meer DOM |
| **Totaal** | **5,5** | **8** | |

## 10. Resterende problemen

1. Bibliotheek en de gekoppelde staat van Google Ads zijn niet visueel gecontroleerd; daarvoor zijn een echt account en een gekoppeld Ads-account nodig.
2. Het Stripe Dashboard is niet bekeken (vereist login). De app-richting is daarom gebaseerd op de publieke site en documentatie van Stripe, plus algemene SaaS-conventies.
3. Er zijn 3 nieuwe lintwaarschuwingen (`<img>` voor het SVG-merkteken). Dat is bewust, want `next/image` voegt voor een statische SVG van 1 KB niets toe; toch staan ze open.
4. De DCL op mobiel is 50–110 ms hoger (zie §6).
5. Er is geen geautomatiseerde toegankelijkheidsaudit gedraaid en geen schermlezertest gedaan.
6. "Beperkt", "Wacht op provider" en "Nog niet ingericht" vallen bewust buiten de vijf gevraagde statussen.
7. In de homepage-illustratie wordt "Weekendmarkt" in de kalendertegel op smalle breedtes afgekapt. Dat is cosmetisch.
8. De hosted live-app is in deze ronde niet opnieuw bekeken; alle controles zijn lokaal gedaan.
9. De beheerconsole (`/admin`) houdt specifieke technische labels zoals "Toestemming nodig" en "Keuze nodig". Die zijn bedoeld voor beheerders en niet omgezet.
