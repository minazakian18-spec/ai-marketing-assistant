# Mafix op de telefoon: voortgang

Opdracht van de eigenaar (22 december 2026): heel Mafix telefoonvriendelijk maken. Lees dit bestand eerst als het werk is onderbroken en ga verder bij **Volgende stap**.

## Afspraken

- Branch `feature/mobiel`, gemaakt vanaf `origin/main` `4debafb`. **Niets pushen of samenvoegen** totdat de eigenaar letterlijk "push" zegt.
- Vanaf 1024 pixels breed verandert er niets. De marketingsite blijft gelijk.
- Alleen weergave en bediening. Niets aan prijzen, limieten, rechten, database, API's of koppelingen.
- Geen echte acties in tests. Alles wordt nagebootst.

## Stand van de repo bij de start

- `main` was schoon. Er stond geen niet-opgeslagen werk.
- Nieuwer werk op een andere branch: `security/hardening` (alleen lokaal, `d04883a`) heeft beveiligingswerk dat nog niet in `main` zit. Niet meegenomen.
- `origin/fix/no-title-anim`, `origin/fix/stale-html` en `origin/integration/mafix-20261219` zijn oud en niet nodig.

## Beginpunt (main `4debafb`)

| Controle | Uitkomst |
|---|---|
| `npm test` | 669 van 669 goed |
| `npm run lint` | 0 fouten, 22 waarschuwingen |
| typecontrole | goed |
| build | goed |
| foto's twee keer gemaakt op 1440 en 1024 | 0 verschillen (224 foto's), dus vergelijken is betrouwbaar |

## Zo wordt er getest

- Er is lokaal geen `.env`, dus de app is **niet** met de echte database verbonden.
- Testmodus (koekje `mafix-local-demo`) geeft de app met voorbeeldgegevens. De server weigert dan elk verzoek aan `/api`. De beveiliging blijft dus aan; inloggen door de eigenaar was niet nodig.
- `tests/mobiel/nabootsing.ts` doet een echt account na: elk `/api`-verzoek krijgt in de browser een nagemaakt antwoord. Zo zijn ook schermen met koppelingen te zien.
- Foto's maken: `BASE=http://localhost:3131 MAAT=390x844 UIT=map [ECHT=1] node --experimental-strip-types tests/mobiel/fotos.ts`.
- WebKit komt van `cdn.playwright.dev`; de eigenaar heeft dat adres goedgekeurd.

## Keuzes

1. **Onderste balk:** Dashboard, Inbox, Studio, Reviews en Meer. Dit zijn de dingen die een ondernemer dagelijks tussendoor doet: kijken wat er speelt, klanten antwoorden, iets maken en reviews beantwoorden. De kalender en de cijfers bekijk je minder vaak; die staan in "Meer".
2. **Eén grens:** onder 1024 pixels geldt de telefoonindeling, ook op een tablet. De gedeelde stijl staat in `src/app/mobile.css`, die per pagina in `src/app/mobile-pages.css`. Alles daarin werkt alleen onder 1024 pixels.
3. **Titel in de bovenbalk:** het grote paginahoofd met icoon en uitleg vervalt op de telefoon. De titel blijft als kop bestaan voor schermlezers.
4. **Zoeken, thema en uitloggen** staan op de telefoon in "Meer".
5. **Terugknop** (`use-panel.ts`): elk open paneel zet één stap in de geschiedenis. De eerste keer terug sluit het paneel, de tweede keer ga je naar de vorige pagina. Sluit je een paneel met een knop, dan blijft die stap staan en slaat "terug" hem vanzelf over. Mafix gaat dus nooit zelf terug, want dat brak in Chrome een pagina af die net werd geopend. In de stappen van een post, e-mail en merkprofiel gaat terug één stap terug.
   - Is Mafix de eerste pagina in een nieuw tabblad en heb je daar een paneel gesloten, dan kan één extra druk op terug nodig zijn om het tabblad te verlaten.
   - Getypte tekst in een formulier (contact, afspraak, nieuwe e-mail, reviewantwoord, bedrijfsgegevens): terug vraagt eerst of je die wilt weggooien.
6. **Tabellen:** op de telefoon is elke rij een kaart met de naam bovenaan en daaronder elke waarde met zijn kolomnaam (`CardTable`). Er valt geen kolom weg.
7. **Filters:** meer dan twee filters zitten achter één knop "Filters" (`FilterBar`) met een teller, zodat een filter dat aanstaat opvalt.
8. **Kalender:** de lijst is de standaardweergave. In de maand laat een punt zien dat er iets staat; een tik op een dag opent die dag. Verplaatsen gaat via het item zelf (datum en tijd kiezen).
9. **Inbox:** een open gesprek vult het hele scherm, zonder balken. De terugknop van de telefoon gaat eerst naar de lijst, op dezelfde plek.
10. **E-mail en Studio:** tekst en voorbeeld wisselen met één knop in plaats van onder elkaar.
11. **Camera:** in de Studio staat op de telefoon naast "Eigen foto" een knop "Camera".
12. **Extra pakketten:** alleen `@playwright/test` en `@axe-core/playwright`, en alleen voor het testen.

## Alle schermen

Status: ☐ nog doen, ◐ bezig, ☑ klaar.

Elk scherm is gemeten op zes formaten. Van elk scherm zijn alle knoppen ingedrukt (met een nagemaakte server) en is elk venster, menu en tabblad gemeten en bekeken. Ook leeg, ladend en met een fout.

| Status | Scherm | Wat pas na een klik verschijnt |
|---|---|---|
| ☑ | Inloggen, registreren, wachtwoord vergeten, nieuw wachtwoord | foutmeldingen, bevestiging |
| ☑ | Aanvragen, bedankt, demo | foutmeldingen, keuze abonnement |
| ☑ | Nieuwsbrief bevestigen, afmelden, status | bevestiging |
| ☑ | Wachten op toegang en "werkruimte niet bereikbaar" | alleen de opmaak nagekeken: deze schermen bestaan alleen bij een echt account en inloggen omzeilen we niet |
| ☑ | Dashboard | periode, aanpassen (volgorde, tonen/verbergen), uitleg bij cijfers |
| ☑ | Vraag Mafix (`/agent`) | recente chats, nieuwe chat, antwoord, fout |
| ☑ | Inbox | filters, sorteren, gesprek, klantgegevens, notities, labels, nieuwe e-mail, herschrijven |
| ☑ | Contacten | filters, rijmenu, toevoegen, bewerken, importeren, bronnen, toestemming, aanmeldformulier |
| ☑ | Content Studio: Maken, In één keer, Ideeën, Alles, Notities | filters, menu per concept, naam wijzigen, verwijderen |
| ☑ | Studio: post of story maken, carrousel | stappen, bibliotheek kiezen, voorbeeld/bewerken, inplannen, plaatsen |
| ☑ | Studio: tekst, campagne | voorbeeld/bewerken, stappen |
| ☑ | Social media | Instagram/Facebook, uitleg |
| ☑ | E-mail: overzicht, maken, bewerken, automatisch | sjablonen, voorbeeld, test, versturen, ontvangers |
| ☑ | Kalender | weergaven, filters, planmenu, item openen, bewerken, verplaatsen, nog in te plannen |
| ☑ | Reviews: overzicht, reviews, automatisch, instellingen | filters, antwoord schrijven, voorstel, samen beantwoorden, verwijderen |
| ☑ | Google Ads: overzicht, ideeën, campagnes, optimalisaties, historie | filters, periode, voorstel bekijken |
| ☑ | SEO en rapport | actie openen, pagina's, prestaties, zoekresultaten, historie, website toevoegen |
| ☑ | Inzichten: 7 tabbladen | uitleg, onderzoek starten |
| ☑ | Brand Hub | 7 stappen, bronnen |
| ☑ | Bibliotheek | uploaden, albums, bekijken, menu, selecteren |
| ☑ | Integraties | beheren, ontkoppelen, vestiging kiezen |
| ☑ | Instellingen: account, bedrijf, team, AI, meldingen, abonnement, privacy | bevestigen, uitnodigen, thema |
| ☑ | Beheer | klant openen, factuur, aanvraag, media |
| n.v.t. | `/media`, `/bedrijfsprofiel`, `/ads/ideeen`, `/studio/nieuw` | sturen alleen door |

Video Studio staat sinds eerder niet meer in het menu en `/media` stuurt door naar de Studio. Er is dus geen los videoscherm om te testen; video's in de bibliotheek wel.

## Wat er mis was (390 pixels, versie op main)

**Onbruikbaar**
- SEO-actieplan loopt rechts uit beeld; knoppen vallen weg.
- Inzichten, website: aantallen bij "Meest bekeken pagina's" vallen buiten beeld.
- Contacten en Google Ads-campagnes: tabel afgesneden, kolommen niet te zien.
- Vraag Mafix: de bovenbalk staat midden in de pagina, het gesprek past niet.
- Reviews automatisch: tekst in de keuzeknoppen valt over de rand.
- Privacy: knop drukt de uitleg samen tot één smalle kolom.
- Bibliotheek en Beheer: zoekveld valt over zijn eigen rand.

**Lastig**
- Twee bovenbalken en een groot paginahoofd: 230 pixels weg voordat de inhoud begint.
- Bijna alle knoppen zijn 30 tot 38 pixels hoog, invoervelden 13 of 14 pixels tekst (iPhone zoomt in).
- Dashboard: "Aandacht nodig" staat pas na 1300 pixels.
- Tabbladen vallen af; het actieve tabblad staat vaak buiten beeld.
- Reviews heeft 5 keuzelijsten onder elkaar voordat de eerste review komt; contacten 4, Studio 3.
- Brand Hub: stappen zonder naam, de huidige stap staat soms buiten beeld.
- E-mail: het voorbeeld staat ver onder de bewerker.
- Kalender: drukke balk, titels afgekapt.

**Lelijk**
- Kopjes die tegen een kaart plakken (Ads, Inzichten, E-mail).
- Knoppen onder elkaar in allerlei breedtes (Ads-ideeën, abonnement, reviews).
- Grafiek Google Ads: datums vallen over elkaar.
- "Choose File" in het Engels bij je profielfoto.

## Gevonden fouten buiten de opdracht (niet aangepast)

- Marketingsite, `/privacy`: twee onderdelen steken op 390 pixels net buiten beeld.
- Studio, post maken: de tekst "Voeg eerst 1 tot 3 foto&apos;s" toont een code in plaats van een apostrof, ook op de computer.
- Inzichten, website: weken heten "Week -11-18" (datum verkeerd afgekapt als de bron streepjes gebruikt; nagaan met echte gegevens).
- Computer, "Alles in één keer", voorbeeld van een story: witte tekst op een wit label en een donkere naam op een donkere achtergrond. Op de telefoon gemaakt.
- Computer, carrousel: de gekozen kleur van de kop is niet te zien in het voorbeeld. Op de telefoon gemaakt.
- Computer, donker thema: vensters blijven wit. Op de telefoon gemaakt.
- Computer, "Beantwoord met Mafix": de drie stappen hebben geen nummer. Op de telefoon gemaakt.
- Studio: wissel je in de bewerker van story naar post, dan blijft de paginatitel "Instagram-story" (ook op de computer).
- Zoeken op "factuur" vindt niets; "facturatie" wel (ook op de computer).

- Tabbladen: de lijn onder het actieve tabblad is op de computer onzichtbaar bij Studio, Reviews, E-mail, Ads en Inzichten (een regel in `polish.css` maakt hem doorzichtig). Op de telefoon gemaakt.
- E-mail maken: de grote knop "Nieuwe e-mail" doet niets als je al in de stappen zit. Op de telefoon verborgen tijdens de stappen.
- Openingstijden kun je na het eerste merkprofiel nergens meer aanpassen.
- "Een gepland item heeft aandacht nodig" zegt niet wat er mis is.
- AI-tegoed: het balkje in het menu toont wat over is, dat in Instellingen wat gebruikt is.
- Foutmeldingen zien er per scherm anders uit en hebben niet overal een knop "Opnieuw proberen".

## Fase 5: controlerondes

| Ronde | Uitkomst |
|---|---|
| 1. Restauranteigenaar | 15 punten. Opgelost: foto uit de galerij kiezen, getypte tekst kwijt bij terug, terug in de stappen, knop "Goedkeuren en inplannen" bij de datum met daarna "Ingepland op", zoeken op "factuur" en "rekening", Bedrijf en Facturen direct in "Meer", "Volgende" altijd in beeld, telefoonvoorbeeld bij e-mail, groter kruisje bij een label. De rest staat hierboven of is een wens. |
| 2. Ontwerper | 25 punten. Opgelost: vinkje bij notities, tabbladlijn, opsommingen, knopkleur, "Alle content" uitgelijnd, reviews op 320 pixels, facturatie, lange contactenlijst onder E-mail dicht, SEO-rapport, uitklappijlen, losse tegels op een tablet. Niet gedaan: verschillende stijlen van schakelaars en vensterkoppen, omdat die ook de goedgekeurde stijl op de computer zijn. |
| 3. Programmeur | 1 ernstig: een keuze in een menu opende in Chrome soms de pagina niet. Terugknop opnieuw gebouwd, met 8 nieuwe tests (`terugknop`), elk 8 keer herhaald. Ook opgelost: sluiten tijdens versturen, zoekresultaat en geschiedenis, AI-tegoed in het accountmenu op de computer, tikken op grafieken, focus, dubbele regels. |
| 4. Extra ronde | 11 punten, 1 ernstig: na een afgeronde post of e-mail kon terug een pagina te ver gaan. Opgelost, met 5 nieuwe tests. Ook opgelost: Android-terug in een formulier vraagt eerst, meer stappen tegelijk terug, een oude e-mail kwam terug na "Nieuwe e-mail maken", een bestaande e-mail kostte 6 keer terug, vooruit, en productformulieren, projectinstructies en "Beantwoord met Mafix" vragen nu ook eerst. Niet gedaan: via de menubalk weggaan uit een half ingevuld formulier vraagt niets (op de computer ook niet), en vensters met maar één veld (naam, album, label) vragen niets. |

## Tests

Zie `tests/mobiel/LEESMIJ.md`. Kort: `npm run build` en daarna `npm run test:mobiel`.

## Laatste volledige test (23 december 2026)

| Onderdeel | Uitkomst |
|---|---|
| Schermen, taken en terugknop | Chromium 377 en WebKit 377 geslaagd |
| Toegankelijkheid en lege, ladende en foutmeldingen | Chromium 204 en WebKit 204 geslaagd |
| Vensters op 390 pixels | Chromium 48 en WebKit 48 geslaagd |
| Vensters op 320 pixels | Chromium: 46 van 48 geslaagd; Brand Hub en SEO daarna opgelost en los opnieuw geslaagd |
| Computerversie en marketingsite naast `main` | 146 van 146 gelijk |
| Bestaande tests, typecontrole, lint, build | 669 geslaagd, geen typefouten, 0 lintfouten en 21 waarschuwingen, build goed |
| Snelheid | gelijk aan `main`; de pagina's verspringen minder tijdens het laden |

Niet getest: echt inloggen (er is geen testaccount), het echte toetsenbord en de camera, de terugknop op een echte Android-telefoon, en de schermen "geen toegang" en "werkruimte niet bereikbaar" (alleen de indeling). Die staan waar mogelijk in `docs/MOBIEL_TESTLIJST.md`.

## Volgende stap

Alles staat in commits op `feature/mobiel`. Er is niets gepusht. Wachten op "push" van de eigenaar.
