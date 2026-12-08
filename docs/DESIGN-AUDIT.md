# Ontwerpaudit Mavix (december 2026)

**Datum:** 8 december 2026, branch `feature/mavix-professional-ux-redesign`.

**Methode:**
- De ingelogde app doorlopen in testmodus, met voorbeeldgegevens, op 1440 × 900.
- Gemeten in de browser: lettergroottes, knophoogtes, radii, schaduwen en verlopen.
- Controle op horizontaal overlopen op 390, 768, 1366 en 1440px.
- De live site (mavix.webbo-solutions.nl) vraagt om inloggen. De eigenaar logt zelf in, daarom is de audit gedaan op de lokale versie met dezelfde code als `main` (df5e2cf).
- De voor-screenshots staan buiten de repository (geen klantgegevens in git).

**Prioriteit:** K = kritiek · H = hoog · M = middel · L = laag.

## Gemeten vóór de herziening (16 pagina's, 1440px)

| Onderdeel | Voor |
|---|---|
| Paginatitels | 6 formaten (14, 22, 26, 28, 30px), gewicht 600 en 650 |
| Sectiekoppen | 16 / 16,5 / 17 / 18 / 19px |
| Knoppen | hoogtes van 19 tot 63px, letters van 11,5 tot 14px, 7 radii (6–21px) |
| Radii in totaal | 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 16, 18, 20 en 999px |
| Contacttabel | rijen van 77px voor 28px inhoud (een globale knopregel van 42px minimum) |

## Bevindingen per pagina

| Pagina | Probleem | Waarom schadelijk | Oplossing | Prio | Status |
|---|---|---|---|---|---|
| Alle pagina's | Paginatitels en sectiekoppen in 6 en 5 formaten | Geen herkenbare hiërarchie; voelt als losse pagina's | Typeschaal 12/13/14/16/20/24, gewicht 600 | H | Opgelost |
| Alle pagina's | Knoppen in 7 radii en veel hoogtes | Inconsistent, onaf | Knoppen-systeem: 36/30px, radius 6, 14/500 | H | Opgelost |
| Alle pagina's | Statusbadge "Mislukt" en "Afgewezen" zag eruit als "Concept"; "Gepubliceerd" als "Goedgekeurd" | Kleur zonder betekenis; risico dat een mislukte post over het hoofd wordt gezien | Vaste statuskleuren via `data-status` | K | Opgelost |
| Alle pagina's | Schaduw op elke kaart, paarse verlopen, gloed en stippen | AI-template-uitstraling | Haarlijnen, schaduw alleen voor zwevende elementen | H | Opgelost |
| Kanaalpagina's | Logo in een omrande tegel naast de titel | Decoratief vlak, extra rand | Logo zonder tegel | M | Opgelost |
| Dashboard | Agent-blok met titel over twee regels (30px), schaduw en grote radius | Te dominant | Titel 24px op één regel, haarlijn, radius 12 | M | Opgelost |
| Dashboard | Overzichtskaarten 152px hoog met alleen "Nog geen gegevens" | Verspilde ruimte | Hoogte volgt de inhoud | M | Opgelost |
| Dashboard | Voortgangsbalk met verloop | Decoratie | Effen accent | L | Opgelost |
| Content Studio | Paarse uitlegbanner | Leest als reclame | Neutrale notitie met haarlijn | M | Opgelost |
| Content Studio | "Snel maken": 3 kaarten in een raster van 4, kwart leeg | Onevenwichtig | Raster vult de breedte | M | Opgelost |
| Content Studio | Sparkle-icoon in de lege staat | Generiek AI-teken | Documenticoon | L | Opgelost |
| Social / E-mail | Engelse termen "Click rate", "Engagement", "Email Contacts" | Inconsistente terminologie | Klikratio, Interactie, Contacten | M | Opgelost |
| Social / E-mail / Reviews | Opvultekst "Jouw blik maakt het verschil" | Generieke marketingtaal | "Concepten die op jouw akkoord wachten" | L | Opgelost |
| Reviews (testmodus) | Gemiddelde score en "Automatisch beantwoord" twee keer getoond (strip en kaarten) | Dubbele informatie | Eén cijferrij met 5 waarden | H | Opgelost |
| Reviews | Concept van Mavix in een paarse kaart; "AI-conceptreactie" en "Regenereren" | AI visueel apart en anders benoemd dan elders | Grijs voorstelblok met dun accentstreepje; "Voorstel van Mavix", "Nieuw voorstel" | M | Opgelost |
| Reviews (live) | Voorstel en Verbeter waren gewone secundaire knoppen met sparkle; "Beantwoord met Mavix" primair in de filterbalk | AI-acties niet herkenbaar; te veel primaire knoppen | Variant `ai` met het Mavix-teken | M | Opgelost (niet live getest) |
| Contacten | Rijen 77px | Lage informatiedichtheid | Tabelsysteem, 30px-knoppen in cellen | H | Opgelost (rijen met tweeregelige status 64px) |
| Inzichten | Secties zonder tussenruimte (koppen plakten tegen blokken) | Leest als één brij | 32px tussen secties | H | Opgelost |
| Inzichten | Kolom van maximaal 980px | Kwart van het scherm leeg | Volle contentbreedte | M | Opgelost |
| Zijbalk | Groepslabels even zwaar en donker als items | Zwakke hiërarchie | Rustigere labels; iconen 16px | L | Opgelost |
| Brand Hub | "Verbeter met Mavix" als losse pil met sparkle | Andere stijl dan overige AI-acties | Variant `ai`, Mavix-teken | L | Opgelost |
| Google Ads | Knop "Nieuwe advertentie-ideeën" met sparkle | Generiek AI-teken | Mavix-teken | L | Opgelost |
| Google Ads | Gearceerde grafiekbalken als voorbeeld zonder koppeling | Lijkt op een grafiek terwijl er geen data is | Nog niet aangepast; voorstel: lege staat met tekst | M | Open |
| Mavix Agent | Mascotte groot boven een gecentreerde vraag; werkruimte in een kader | Bewuste merkkeuze, geen fout | Ongewijzigd gelaten (alleen schaduw weg via tokens) | L | Bewust gelaten |
| Inbox | Compacte, functionele indeling | — | Alleen tokens (titel 20px) | — | Goed |
| Kalender | Google Agenda-achtige weergave werkt goed | — | Alleen tokens; regressie (verborgen knop) gevonden en hersteld | — | Goed |
| Integraties | Duidelijke statussen; vaste kolommen | — | Alleen tokens | — | Goed |

## Bekende beperkingen van deze audit

- **Gegevens en schermen:** alleen testmodus. De live reviewlijst, live Google Ads-cijfers, de Inbox met echte gesprekken en de Bibliotheek met bestanden zijn niet bekeken.
- **Toegankelijkheid:** geen geautomatiseerde test gedraaid; er is geen axe of Lighthouse in het project.
  - Wel gedaan: focusringen zijn overal zichtbaar gemaakt en het contrast van de tokens is gecontroleerd. `#425466` op wit is 7,6 : 1; `#5c6b7a` is 5,3 : 1.
- **Prestaties:** niet gemeten. De herziening is alleen CSS; er zijn geen nieuwe afhankelijkheden.
- **Opmaak:** de verouderde stijlbestanden (± 28.000 regels CSS in 30 bestanden) zijn niet opgeruimd. Het ontwerpsysteem laadt als laatste en beslecht ze. Opruimen per module is de volgende stap.
