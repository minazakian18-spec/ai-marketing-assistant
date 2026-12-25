# Snelheid en pc-versie: voortgang

Opdracht van de eigenaar (24 december 2026): Mafix razendsnel maken (deel A) en daarna de pc-versie naar het niveau van de telefoonversie tillen (deel B). Lees dit bestand eerst als het werk is onderbroken en ga verder bij **Volgende stap**.

## Afspraken

- Branch `feature/snelheid-en-pc`, gemaakt vanaf `origin/main` `3034a87`. **Niets pushen** totdat de eigenaar letterlijk "push" zegt.
- Onder 1024 pixels en op de marketingsite verandert het uiterlijk niet (op laadschermen na).
- Privégegevens komen nooit in een gedeelde cache. Elke API blijft zelf login, werkruimte en toegang controleren.
- Geen databasewijzigingen. Voorstellen staan onder **Voorstellen voor de eigenaar**.
- Op `feature/mobiel` (`097693f`) staan tien kleine herstellingen voor de computer die nog niet live zijn. Die horen bij deel B en worden daar overgenomen.

## Gemeten op de echte omgeving (24 december 2026)

Alleen tijden en groottes uit de logboeken van Supabase, geen klantgegevens. De echte site zelf is niet ingelogd gemeten.

| Wat | Uitkomst |
|---|---|
| Plek van de server | verzoeken komen binnen via Frankfurt (Duitsland); de database staat in Ierland |
| Eén logincontrole (`/auth/v1/user`) | mediaan 79 ms, p75 93 ms (479 keer op een dag) |
| Eén kleine vraag aan de database | mediaan 55 tot 100 ms |
| Werkruimte ophalen (`business_profiles`) | mediaan 162 ms, p75 280 ms |
| Eén klein verzoek van de app, zoals "aantal ongelezen" | 6 stappen na elkaar, samen ongeveer 350 tot 620 ms: 2 keer login, lidmaatschap, werkruimte, koppeling, telling |
| Grootste werkruimte | 1,53 miljoen tekens, waarvan 1,50 miljoen merkfoto's als tekst |

## Deel A: snelheid

### Zo is er gemeten

- Een echte productieversie met een echte database en inlogdienst op de testcomputer, gevuld met verzonnen gegevens (`tests/snelheid`). Vaste wachttijden: logincontrole 80 ms, elke databasevraag 70 ms. Dat past bij wat de logboeken van de echte omgeving laten zien.
- De test klikt in het menu van pagina naar pagina, 10 rondes per pagina. Op de pc staat de muis eerst 80 ms op de knop, zoals bij een mens. Telefoon: 4G en een vier keer tragere processor.
- "Klaar" = alles op de pagina staat er en laadt niet meer. In de tabellen staat steeds mediaan / p75 in milliseconden (p75: drie van de vier keer is het sneller).
- Oud (`main` `3034a87`) en nieuw zijn op dezelfde computer met dezelfde gegevens gemeten.
- **De echte site is niet gemeten**: daarvoor moet de eigenaar zelf inloggen.

### Waar de tijd bleef (oude versie, pc, gemiddelde wissel)

| Deel | Tijd | Wat er gebeurde |
|---|---|---|
| Server en logincontrole voor de lege pagina | ongeveer 160 ms | twee keer dezelfde logincontrole na elkaar; tot die tijd gebeurde er niets op het scherm |
| Logincontrole, lidmaatschap en werkruimte per verzoek | ongeveer 300 ms | vier stappen na elkaar, bij elk verzoek opnieuw |
| Eigen vragen van de pagina | 70 tot 700 ms | vaak na elkaar, en pas na het openen |
| Browser | 10 tot 40 ms op de pc, 100 tot 400 ms op de telefoon | tekenen |
| Netwerk | bijna niets op de pc, ongeveer 75 ms per verzoek op 4G | |

### Pc: voor en na

| Pagina | Eerste keer: was | nu | Terugkeren: was | nu | Verzoeken eerste keer: was | nu |
|---|---|---|---|---|---|---|
| Dashboard | — | — | 591 / 605 | 45 / 49 | — | — |
| Inbox | 808 / 835 | 225 / 236 | 712 / 719 | 38 / 40 | 1 | 1 |
| Contacten | 223 / 232 | 49 / 55 | 135 / 141 | 45 / 55 | 0 | 0 |
| Content Studio | 198 / 210 | 30 / 32 | 113 / 116 | 30 / 30 | 0 | 0 |
| Social media | 1111 / 1136 | 236 / 269 | 1021 / 1038 | 64 / 73 | 2 | 2 |
| E-mail | 247 / 265 | 63 / 84 | 141 / 151 | 59 / 62 | 0 | 0 |
| Kalender | 767 / 794 | 142 / 148 | 663 / 670 | 50 / 56 | 1 | 1 |
| Reviews | 708 / 711 | 148 / 155 | 123 / 137 | 33 / 33 | 3 | 4 |
| Google Ads | 695 / 703 | 149 / 153 | 603 / 618 | 31 / 32 | 2 | 2 |
| SEO | 769 / 787 | 217 / 221 | 684 / 686 | 31 / 32 | 3 | 3 |
| Inzichten | 792 / 833 | 229 / 236 | 704 / 715 | 31 / 33 | 1 | 1 |
| Brand Hub | 217 / 227 | 39 / 41 | 122 / 126 | 33 / 40 | 0 | 0 |
| Bibliotheek | 910 / 932 | 223 / 242 | 837 / 852 | 43 / 52 | 1 | 1 |
| Integraties | 734 / 739 | 210 / 343 | 634 / 651 | 31 / 32 | 5 | 5 |
| Instellingen | 193 / 203 | 31 / 32 | 118 / 120 | 30 / 32 | 0 | 0 |
| Vraag Mafix | 184 / 189 | 29 / 33 | 116 / 118 | 32 / 32 | 1 | 1 |
| Beheer | 1445 / 1479 | 390 / 415 | 1355 / 1364 | 33 / 35 | 4 | 4 |
| **Alles** | **710 / 808** | **148 / 223** | **605 / 706** | **33 / 45** | | |
| Zichtbare reactie | 206 / 232 | 14 / 15 | 125 / 142 | 14 / 15 | | |
| Reactie op tikken (INP) | 16 / 16 | 16 / 16 | 16 / 16 | 16 / 16 | | |
| Grootste verspringing | 0.186 | 0 | 0.186 | 0 | | |
| Mafix opstarten | 1633 / 1710 | 309 / 350 | | | | |

### Telefoon (4G): voor en na

| Pagina | Eerste keer: was | nu | Terugkeren: was | nu | Verzoeken eerste keer: was | nu |
|---|---|---|---|---|---|---|
| Dashboard | — | — | 1154 / 1305 | 246 / 283 | — | — |
| Inbox | 1397 / 1434 | 424 / 443 | 1020 / 1041 | 199 / 269 | 1 | 1 |
| Contacten | 635 / 761 | 269 / 309 | 432 / 459 | 231 / 245 | 1 | 0 |
| Content Studio | 543 / 563 | 136 / 189 | 269 / 283 | 115 / 134 | 0 | 0 |
| Social media | 1674 / 1741 | 416 / 467 | 1312 / 1357 | 264 / 278 | 3 | 2 |
| E-mail | 848 / 896 | 346 / 359 | 459 / 497 | 255 / 279 | 1 | 0 |
| Kalender | 881 / 1076 | 390 / 468 | 426 / 449 | 359 / 511 | 2 | 1 |
| Reviews | 1155 / 1238 | 311 / 322 | 301 / 329 | 138 / 151 | 3 | 4 |
| Google Ads | 1106 / 1117 | 315 / 329 | 836 / 865 | 155 / 204 | 3 | 2 |
| SEO | 1248 / 1311 | 383 / 396 | 883 / 897 | 156 / 173 | 4 | 3 |
| Inzichten | 1323 / 1360 | 439 / 480 | 960 / 997 | 203 / 216 | 2 | 1 |
| Brand Hub | 652 / 668 | 249 / 295 | 392 / 424 | 220 / 236 | 1 | 0 |
| Bibliotheek | 1443 / 1509 | 492 / 522 | 1195 / 1204 | 263 / 279 | 2 | 1 |
| Integraties | 1173 / 1191 | 548 / 559 | 924 / 945 | 195 / 218 | 6 | 5 |
| Instellingen | 559 / 592 | 187 / 218 | 302 / 309 | 196 / 214 | 1 | 0 |
| Vraag Mafix | 479 / 516 | 150 / 173 | 277 / 289 | 112 / 130 | 1 | 1 |
| Beheer | 2024 / 2051 | 838 / 876 | 1643 / 1663 | 212 / 235 | 5 | 4 |
| **Alles** | **1112 / 1392** | **359 / 468** | **836 / 1041** | **212 / 256** | | |
| Zichtbare reactie | 647 / 792 | 74 / 102 | 330 / 448 | 73 / 102 | | |
| Reactie op tikken (INP) | 136 / 152 | 96 / 112 | 128 / 152 | 96 / 112 | | |
| Grootste verspringing | 0.568 | 0 | 0.568 | 0 | | |
| Mafix opstarten | 3496 / 3533 | 827 / 881 | | | | |

Na deze meting is het menu nog iets lichter gemaakt. In de laatste drie herhalingen van de blijvende test was de zichtbare reactie op de telefoon 68, 83 en 87 ms (p75).

### Doelen

| Doel (p75) | Uitkomst |
|---|---|
| Zichtbare reactie binnen 100 ms | gehaald op de pc (15 ms) en op de telefoon (68 tot 87 ms; als de testcomputer druk is 102 tot 112 ms) |
| Terug naar een geopende pagina binnen 300 ms | gehaald: pc 45 ms, telefoon 256 ms. Eén pagina niet: Kalender vanuit een volle Inbox op een trage telefoon, 511 ms (was 449). Los gemeten vanaf een andere pagina is Kalender wel sneller; de tijd zit in het sluiten van "Meer" boven een lange lijst |
| Eerste keer openen op de pc binnen 1 seconde | gehaald: 223 ms |
| Eerste keer openen op 4G binnen 1,5 seconde | gehaald: 468 ms |
| Verspringen onder 0,1 | gehaald: 0 |
| Reactie op tikken onder 200 ms | gehaald: pc 16 ms, telefoon 112 ms. Alleen Kalender kiezen vanuit een volle Inbox kost op een trage telefoon 224 tot 256 ms |

### Wat er is veranderd

1. **Meteen reactie:** de gekozen knop kleurt direct en na een oogwenk staat er een laadscherm in de vorm van de nieuwe pagina.
2. **Vooraf laden:** na het opstarten haalt Mafix rustig de lege pagina's op. Wijs je een menuknop aan, dan worden de gegevens van die pagina alvast gehaald. Niet bij databesparing of een heel trage verbinding.
3. **Terugkeren:** wat al bekend is, staat er meteen; daarna wordt het op de achtergrond ververst (`src/lib/api-cache.ts`). Dit staat alleen in het geheugen van dat ene tabblad, is gekoppeld aan persoon en werkruimte, en wordt gewist bij uitloggen, wisselen van werkruimte en ingetrokken toegang.
4. **Server:** de controles zijn dezelfde, maar lopen naast elkaar en in minder vragen. Elke API vraagt nog altijd aan Supabase of de sessie geldig is. Alleen voor het openen van een lege pagina wordt het toegangsbewijs ter plekke gecontroleerd.
5. **Opstarten:** de merkfoto's (tot 1,5 miljoen tekens) komen na de rest, en alleen als ze nodig zijn.
6. **Lichter:** lange lijsten tekenen alleen wat in beeld is, Kalender en Brand Hub tekenen niet meer eerst een ander scherm, en de regels voor de thema's kosten de browser minder.
7. **Niet veranderd:** CSS-bestanden samenvoegen of weghalen, en vensters apart laden. Uit de meting bleek dat ze bijna geen tijd kosten.

### Fout gevonden en opgelost tijdens het testen

- Als de sleutels voor de logincontrole even niet te lezen waren, kon de browser blijven springen tussen inloggen en dashboard. Beide sloten gebruiken nu dezelfde controle.

### Blijvende tests

`npm run test:snelheid` (zie `tests/snelheid/LEESMIJ.md`): 9 tests voor veiligheid, 4 voor wisselen en 2 voor de doelen. De telefoonversie en marketingsite zijn vergeleken met `main`: 146 van 146 gelijk (`specs/gelijk`; in de app mag een regel door afronding één beeldpunt verschuiven).

## Deel B: de pc-versie

Alles staat achter 1024 pixels in `src/app/desktop.css`. De telefoon en tablet krijgen die regels nooit. Elk scherm is bekeken op 1024 (menu open en dicht), 1280, 1440 en 1920, in licht, donker en paars.

### Per scherm

| Scherm | Wat er niet goed was | Nu |
|---|---|---|
| Overal | gekozen knop met het toetsenbord vaak onzichtbaar; lichtgrijze kleine tekst; losse foutmeldingen en eindeloos "Laden…" | duidelijke rand om de gekozen knop; donkerder grijs; één foutblok met "Opnieuw proberen" |
| Dashboard (indeling goedgekeurd, dus gelijk) | mislukt item werd niet genoemd; bij een fout stond er "0 ongelezen"; titel afgekapt | noemt het item en opent het; zegt eerlijk dat iets niet geladen is |
| Inbox | lijst en gesprek niet naast elkaar op 1024 | naast elkaar op elk computerscherm |
| Contacten | kop verdween bij scrollen, kolommen te breed, menu buiten beeld | vaste kop, vaste naam en menu, smallere kolommen |
| Content Studio, Post maken | stappen te groot voor een pc, formulieren te breed | rustige breedte, stappen op pc-maat |
| Social media | losse foutmeldingen | hetzelfde foutblok |
| E-mail | keuzekaarten zonder zichtbare selectie met het toetsenbord, stappen te groot | zichtbaar en compacter |
| Kalender | hele pagina schoof, zijpaneel kneep de maand op 1024 | past in beeld, paneel schuift erover; goed te lezen voor schermlezers |
| Reviews | filters over meer regels, heel lange tekstregels | filters op één regel, leesbare regellengte |
| Google Ads | getallen niet onder elkaar | getallen en kop rechts onder elkaar |
| SEO, Inzichten | ongelijke vakken, "daling" bij een betere positie, knop zonder doel | rechte cijferstroken, "beter" of "minder goed", knop zegt waar hij heen gaat |
| Brand Hub | knoppen onderaan niet in lijn met de rest | in lijn |
| Bibliotheek | dubbele rand om het zoekveld, opslag nam veel hoogte in, menu bij lange namen verschoven | één rand, opslag op één regel, menu op vaste plek |
| Integraties | statussen verspringen | vaste kolommen |
| Instellingen | menu viel weg op 1024; openingstijden niet aan te passen; abonnementsknoppen door elkaar; geen waarschuwing bij half ingevuld werk | menu blijft links; openingstijden aanpasbaar; per pakket één regel; Mafix vraagt eerst |
| Beheer | ongelijke kolommen | gelijke kolommen, vaste volgorde |
| Vraag Mafix | te brede tekst | leesbare breedte |
| Vensters | knoppen verdwenen onder de rand | knoppen altijd in beeld, inhoud schuift |

### Fouten gevonden en opgelost tijdens het testen

- **Safari zette je terug.** Klik je snel door, dan breekt Safari bestanden af. Het vangnet voor oude bestanden dacht dat er iets stuk was en laadde de vorige pagina opnieuw. Dat gebeurt niet meer. Het vangnet zelf werkt nog (eigen test).
- De telefoon had bij foutmeldingen op Inzichten en Abonnement kleine verschillen gekregen. Weer gelijk aan `main`.

### Bewust zo gelaten

- Contacten is op 1024 en 1280 breder dan het scherm. De tabel schuift zelf, met naam en menu vast. Kolommen weghalen zou een functie weghalen.
- Telefoon: bij een fout staat er op enkele plekken nog "Laden…" of "0 ongelezen", en vier grijze percentages bij Verkeersbronnen zijn iets te licht. De telefoon mocht niet veranderen.

### Blijvende tests

`npm run test:computer` (zie `tests/computer/LEESMIJ.md`).

## Voorstellen voor de eigenaar

- **Merkfoto's naar de Bibliotheek.** Op verzoek van de eigenaar gebouwd en getest. Bestaande foto's verhuizen pas als een klant op de knop klikt. Plan en weg terug: `docs/MERKFOTOS_VERPLAATSEN.md`.
- **Database dichter bij de server.** De server staat in Duitsland, de database in Ierland. Elke vraag reist heen en weer. Niets aan veranderd.

## Volgende stap

De vier kritische rondes, opnieuw meten op de laatste versie, en de testlijst voor de eigenaar.
