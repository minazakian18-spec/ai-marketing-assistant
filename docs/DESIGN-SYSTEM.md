# Mafix ontwerpsysteem

Stand januari 2027. Er zijn twee lagen, elk met één bron van waarheid:

| Laag | Bestand | Bereik |
|---|---|---|
| Ingelogde app | `src/app/app-theme.css`, daarna `src/app/mafix-theme.css` | `mafix-theme.css` geeft de waarden die je echt ziet en wint van `app-theme.css`. Samen laden ze als **laatste** in `src/app/(app)/layout.tsx` en beslecht de oudere lagen (polish, design-system, minimal, soft, channel-themes …). Een test bewaakt die volgorde. |
| Publieke site, inloggen en aanvragen | `src/app/marketing-theme.css` | Elke regel staat onder `.mkt`. De sectiebladen (`home-showcase.css`, `pricing.css`) laden op sommige routes later; regels die daarop moeten winnen, hebben daarom één klasse of element extra. Nooit `!important`. |

**Werkafspraken:**
- Nieuwe schermen gebruiken de componenten uit `src/components/ui.tsx` en de klassen hieronder.
- Voeg geen losse kleuren, radii of schaduwen toe; gebruik een token.

## Uitgangspunten

- **Vlakken:** witte vlakken, gescheiden door een haarlijn van 1px.
  - Alleen wat zweeft krijgt een schaduw: menu's, popovers, dialogen en meldingen.
  - Op de publieke site krijgen ook de productillustraties een schaduw.
- **Geen decoratie:** geen kleurverlopen, gloed, stippen of tegels achter iconen.
  - Eén uitzondering: de schuine Mafix-kleurband in de hero en op de inlogpagina's.
- **Kleur:** paars (in de app `#6d28d9` en `#7c3aed`) is een accent voor:
  - de primaire actie;
  - de actieve staat;
  - Mafix AI.

  Elke andere kleur heeft een betekenis.
- **Eerlijkheid:**
  - Geen verzonnen cijfers, groeitrends of geslaagde koppelingen.
  - Illustraties met voorbeeldgegevens staan altijd als zodanig gemarkeerd.

## App-tokens (`.app-shell`)

| Groep | Tokens | Waarde en gebruik |
|---|---|---|
| Tekst | `--app-ink`, `--app-text`, `--app-muted`, `--app-subtle` | `#1d1e20` koppen · `#2f2b3a` tekst · `#6b6280` secundair · `#8a8299` alleen placeholders en iconen op de telefoon (op de computer `#6b6280`) |
| Vlakken | `--app-bg`, `--app-sunken`, `--app-hover`, `--app-nav`, `--app-line`, `--app-line-strong` | wit · `#f6f5fa` (ook de paginaachtergrond) · `#f1f0f4` hover · zijbalk · `#ebe9f0` haarlijn · `#e5e3ec` rand van knoppen en velden |
| Accent | `--app-accent`, `--app-accent-hover`, `--app-accent-text`, `--app-accent-soft`, `--app-accent-line` | `#7c3aed` · donkerder · `#6d28d9` · `#f5f3ff` · `#ddd6fe`. Hoofdknop: `--mx-primary` `#6d28d9`, hover `#5b21b6` |
| Betekenis | `--app-success(-bg)`, `--app-warning(-bg)`, `--app-danger(-bg/-line)`, `--app-info(-bg)` | groen `#12703a` · oranje `#94470a` · rood `#c0123c` · blauw `#0b5bd3`, elk met een lichte achtergrond |
| Letters | `--app-fs-xs` … `--app-fs-xl`, `--app-fs-page` | 12 · 13 · 14 tekst · 16 sectiekop · 20 · 24 · **26 paginatitel** |
| Ruimte | `--app-sp-1` … `--app-sp-6` | 4 · 8 · 12 · 16 · 24 · 32 |
| Radius | `--app-r-xs`, `-sm`, `-md`, `-lg` | badges · 10 velden · 14 kaarten en menu's · 16 dialogen. Knoppen: 12 |
| Hoogte | `--app-h-sm`, `--app-h-md` | compact · 36. Knoppen (`.button`) zijn 38px, velden 36px; op de telefoon is alles 44px. |
| Indeling | `--app-topbar` | 56. De zijbalk is 236px, dicht 64px. |
| Diepte | `--app-shadow-control`, `--app-shadow-primary`, `--app-shadow-overlay`, `--app-shadow-dialog` | 1px-schaduw onder knoppen · menu's · dialogen. `--app-shadow` is bewust leeg. |
| Beweging | `--app-dur`, `--app-ease` | 120 ms; uit bij `prefers-reduced-motion` |

## Typografie

- **Lettertype:** in de app Plus Jakarta Sans (`--font-jakarta`), op de publieke site Inter. Gewichten: 400 tekst, 500 labels, 600 knoppen en koppen.
- **Paginatitel:** 26/650, letterafstand -0,02em, regelhoogte 32px. Eronder één zin uitleg in `--app-muted`.
- **Uitzonderingen:**
  - Inbox (eigen werkbalk) gebruikt 20px.
  - De Agent-pagina heeft een eigen kop.
- **Sectiekop:** 16/600. **Kaarttitel:** 14–15/600. **Tekst:** 14px.
- **Getallen** in tabellen en statistieken staan in tabular numerals.

## Knoppen (`.button` + variant)

| Variant | Wanneer |
|---|---|
| `primary` | Eén per scherm of werkstroom: Opslaan, Publiceren, Versturen |
| `secondary` | Ondersteunende acties |
| `ghost` | Lage prioriteit en werkbalken |
| `ai` | Acties van Mafix AI, met het Mafix-teken (`<Mavi size={14} />`), zonder verloop |
| `danger`, `danger-outline`, `danger-text` | Verwijderen en ontkoppelen, van nadrukkelijk naar subtiel |
| `is-small` | 28px, met iconen van 14px |

**Vaste afmetingen in de app:** 38px hoog, 16px links en rechts, 13,5/600, radius 12, iconen 16px.

**Staten:**
- Hover: donkerder accent.
- Focus: een zichtbare ring van 2px.
- Uitgeschakeld.
- Laden: `aria-busy="true"` of `.is-loading`.

## Statussen

| Status | Kleur |
|---|---|
| Concept, Binnenkort | grijs |
| Goedgekeurd | blauw |
| Ingepland | paars |
| Gepubliceerd | groen |
| Mislukt, Afgewezen, Geblokkeerd | rood |

**Badges:** 20px hoog, radius 4, 12/500, nooit in hoofdletters.

**Integraties** gebruiken overal dezelfde woorden: **Verbonden**, **Niet verbonden**, **Actie vereist**, **Opnieuw verbinden** en **Binnenkort** (`src/lib/integration-health.ts`).
- Daarnaast staan twee eerlijke tussenstanden, voor gevallen waarin de klant zelf niets kan doen:
  - **Beperkt:** verbonden, maar er ontbreekt een toestemming.
  - **Wacht op provider** of **Wacht op Google:** er loopt een goedkeuring bij Google of Meta.
- De uitleg achter "Actie vereist" staat in het beheervenster.

## Bouwstenen

- **Kaarten** (`.ui-card`, `.panel`): wit, haarlijn, radius 8, geen schaduw. Geen kaart in een kaart in een kaart.
- **Cijfergroepen** (`.metric-group` en de bestaande KPI-klassen): één kader met kolommen gescheiden door haarlijnen.
  - Elk cijfer heeft een label (13/500), een waarde (24/600) en context (12px).
  - Zonder koppeling toont een cijfer "—" en wat er nodig is; nooit een verzonnen waarde.
- **Tabs** (`.ws-tabs`, `.seo-tabs`): teksttabs met een accentlijn van 2px onder het actieve tabblad.
- **Segmentknoppen** (`.cs-view-switch`): grijze bak met een witte, actieve knop.
- **Tabellen:**
  - kop 36px, 13/500, transparant;
  - rijen 44px;
  - getallen rechts uitgelijnd (`.num`);
  - lichte hover op een rij.
- **Velden:** 36px, radius 6, een focusring van 2px.
- **Filterchips** (`.filter-chip`): 28px, rond, actief in het lichte accent.
- **Menu's:** de uitklaplijst (`.ui-menu-list`) heeft radius 8 en `--app-shadow-overlay`. De wrapper `.ui-menu` krijgt geen kader.
- **Dialogen:** radius 12 met `--app-shadow-dialog` en een donkere achtergrond.
- **Lege, laad- en foutstaten:** `ui-empty` met een icoon zonder tegel, één zin uitleg en één actie.

## Indeling van de app

- **Zijbalk** (236px, dicht 64px):
  - Groepen: zonder label (Dashboard, Mafix Agent, Inbox, Contacten), dan Marketing, Groei en Bedrijf. Daaronder Instellingen en het account.
  - Items zijn 32px, 14/500; actief betekent een licht accent en accenttekst.
  - Groepslabels zijn 12/600, zonder hoofdletters.
- **Bovenbalk** (56px): zijbalkknop, de zoekbalk (sneltoets "/", springt naar pagina's en instellingen), de Agent-knop en het accountmenu. Geen broodkruimel en geen nepknoppen.
- **Paginakop:** `PageHeading` (`ui.tsx`).
- **Breedte:** maximaal 1240px content.
- **Instellingen:**
  - linkernavigatie met de groepen Persoonlijk en Werkruimte;
  - destructieve acties staan apart in een blok met een rode haarlijn (`.st-danger`, onder Beveiliging en privacy).

## Rustige pagina's (Dashboard en Inbox, januari 2027)

Zo zijn het Dashboard en de Inbox opgezet; gebruik dit ook voor Content, Marketing, Groei, Bedrijf en Instellingen.

- **Secties** met een korte kop in plaats van losse blokken onder elkaar.
- **Cijfers** zonder icoon: naam, groot getal, verandering. Een stand van dit moment krijgt "nu".
- **Ontbreekt er iets:** één regel met de reden en een link, geen groot leeg blok. Meerdere ontbrekende koppelingen samen in één regel.
- **Periode** één keer bovenaan: `PeriodPicker` (`src/components/period-picker.tsx`).
- **Aanpassen** gebeurt op de pagina zelf, met Annuleren en Opslaan.
- **Werkschermen van rand tot rand:** `PageLayout` met `edge`. De pagina zet zelf haar titel (`h1`) in de eerste balk.
- **Filters:** teksttabs voor wat je vaak kiest, de rest in één menu. Staat er een filter aan, dan zegt een regel welk filter dat is, met "Wissen".
- **Terugdraaien:** `Toast` met één actie ("Ongedaan maken").
- **Mededeling achter een menukeuze:** `hint` bij `Menu`.

## Publieke site (`.mkt`)

| Token | Waarde |
|---|---|
| `--mkt-ink` | `#0d1530` koppen (navy) |
| `--mkt-text`, `--mkt-muted` | `#425466`, `#5b6b7f` |
| `--mkt-line`, `--mkt-pale` | `#e3e8ee`, `#f6f9fc` |
| `--mkt-accent`, `--mkt-accent-hover`, `--mkt-accent-soft` | `#5a3fd9`, `#4a31c2`, `#f2effd` |
| `--mkt-navy` | donkere secties (Brand Hub) |
| `--mkt-radius` | 8 voor kaarten; productvensters 12 |
| `--mkt-shadow-product` | alleen voor productillustraties |

De oude tokens (`--gradient-primary`, `--color-primary-dark` en de `--pr-*` van de prijspagina) wijzen naar deze waarden, zodat de bestaande secties meegaan.

- **Header:**
  - Product-megamenu met de groepen Marketing, Klantcommunicatie, Groei en prestaties, en Mafix AI;
  - verder Oplossingen, Integraties, Prijzen, Vraag Mafix, Inloggen en Demo aanvragen;
  - hover opent het menu, klikken houdt het open, Escape sluit het en de focus keert terug.
- **Hero:**
  - titel `clamp(42px, 5.4vw, 72px)` op 600;
  - de productillustratie is HTML met voorbeeldgegevens (gemarkeerd), geen screenshot van klantdata;
  - de kleurband beweegt via `transform` (compositor) en staat stil bij reduced motion.
- **Knoppen:** 44px (groot 48px), radius 6.
- **Labels** ("Voorbeeld", "Stap 1"): rechthoekig met radius 4, of platte tekst in accentkleur.
- **FAQ:** een lijst met haarlijnen.
- **Inloggen, demo en aanvragen:** een lichte introductiekolom met de kleurband en een witte formulierkolom.

## Iconen

- **Interface:** Lucide, 16px (14px in compacte knoppen). Zonder gekleurde tegel erachter.
- **Merklogo's:** de officiële logo's via `BrandIcon`.
- **Mafix-teken** (`Mavi`): markeert AI-acties.
