# Mavix ontwerpsysteem (ingelogde app)

Eén bron van waarheid: `src/app/app-theme.css`. Dit bestand laadt als **laatste** in `src/app/(app)/layout.tsx`, zodat het de oudere lagen (polish, design-system, minimal, soft, channel-themes …) beslecht. De marketingsite gebruikt het niet.

- Deel 1 van het bestand bevat de tokens.
- Deel 2 bevat de gedeelde bouwstenen.
- Deel 3 bevat alleen wat de gedeelde regels niet kunnen uitdrukken.

Nieuwe schermen gebruiken de componenten uit `src/components/ui.tsx` en de klassen hieronder. Voeg geen nieuwe losse kleuren, radii of schaduwen toe; gebruik een token.

## Uitgangspunten

- Witte vlakken, gescheiden door een haarlijn van 1px. Alleen dingen die zweven krijgen een schaduw: menu's, popovers, dialogen en meldingen.
- Geen kleurverlopen, gloed, stippenpatronen of decoratieve vlakken achter iconen.
- Tekst is bijna zwart (`#1a1f36`). Er is één secundaire grijstint (`#425466`), nooit lichter voor tekst.
- Paars is een accent, voor:
  - de primaire actie;
  - de actieve staat;
  - Mavix AI.
- Elke kleur heeft een betekenis; er is geen kleur om een pagina "levendiger" te maken.

## Tokens (`.app-shell`)

| Groep | Tokens | Waarde en gebruik |
|---|---|---|
| Tekst | `--app-ink`, `--app-text`, `--app-muted`, `--app-subtle` | `#1a1f36` koppen en tekst · `#425466` secundair · `#5c6b7a` alleen placeholders en iconen |
| Vlakken | `--app-bg`, `--app-sunken`, `--app-hover`, `--app-line`, `--app-line-strong` | wit · `#f6f8fa` verzonken vlak, tabelkop, hover · `#e3e8ee` haarlijn · `#d5dbe3` rand van knoppen en velden |
| Accent | `--app-accent`, `--app-accent-hover`, `--app-accent-text`, `--app-accent-soft`, `--app-accent-line` | `#6d28d9` · `#5b21b6` · lichte achtergrond `#f4f0fd` · rand `#dccff7` |
| Betekenis | `--app-success(-bg)`, `--app-warning(-bg)`, `--app-danger(-bg/-line)`, `--app-info(-bg)` | groen = gelukt of gepubliceerd · oranje = let op · rood = fout of verwijderen · blauw = goedgekeurd of informatie |
| Letters | `--app-fs-xs` … `--app-fs-xl` | 12 bijschrift · 13 klein · 14 tekst · 16 sectiekop · 20 subpagina · 24 paginatitel |
| Ruimte | `--app-sp-1` … `--app-sp-6` | 4 · 8 · 12 · 16 · 24 · 32 (raster van 4px) |
| Radius | `--app-r-xs`, `-sm`, `-md`, `-lg` | 4 badges · 6 knoppen en velden · 8 kaarten · 12 dialogen |
| Hoogte | `--app-h-sm`, `--app-h-md` | 30 compact (tabellen, kaarten) · 36 standaard |
| Diepte | `--app-shadow-overlay`, `--app-shadow-dialog` | alleen voor zwevende elementen. `--app-shadow` is bewust leeg. |
| Beweging | `--app-dur`, `--app-ease` | 120 ms; uit bij `prefers-reduced-motion` |

## Typografie

- **Lettertype:** Inter (`--font-inter`), één familie. Gewichten: 400 tekst, 500 labels en knoppen, 600 koppen. Geen 650 of 700.
- **Paginatitel:** 24/600, letterafstand -0,015em. Daaronder een beschrijving van 14px in `--app-muted`, maximaal 80 tekens breed.
- **Uitzondering:** tool-pagina's met een eigen balk (Inbox) gebruiken 20px.
- **Sectiekop:** 16/600. Kaarttitel: 14–15/600.
- **Getallen** in tabellen, statistieken en tijden staan in tabular numerals.
- **Kleine labels boven een titel (eyebrow):** 12/600, hoofdletters, accentkleur, zonder pil eromheen.

## Knoppen (`.button` + variant)

| Variant | Wanneer |
|---|---|
| `primary` | Eén per scherm of werkstroom: Opslaan, Publiceren, Versturen |
| `secondary` | Ondersteunende acties: Bewerken, Exporteren, Annuleren |
| `ghost` | Lage prioriteit en werkbalken |
| `ai` | Acties van Mavix AI: Voorstel van Mavix, Verbeter met Mavix, Beantwoord met Mavix. Zelfde gewicht als secundair, met paarse tekst en het Mavix-teken (`<Mavi size={14} />`). Geen verloop en geen sparkle. |
| `danger`, `danger-outline`, `danger-text` | Verwijderen en ontkoppelen, van nadrukkelijk naar subtiel |
| `is-small` | 30px; in tabellen, kaarten en compacte balken gebeurt dit automatisch |

**Vaste afmetingen:** 36px hoog, 14px links en rechts, 14/500, radius 6, 6px tussen icoon en tekst.

**Staten:**
- Focus: een zichtbare paarse rand van 2px.
- Uitgeschakeld: 50% dekking.
- Laden: een `Loader2`-icoon met dezelfde breedte, zodat de layout niet verspringt.

## Statussen (`<Status>` en `.badge[data-status]`)

Overal hetzelfde:

| Status | Kleur |
|---|---|
| Concept | grijs |
| Goedgekeurd | blauw |
| Ingepland | paars |
| Gepubliceerd | groen |
| Mislukt, Afgewezen, Geblokkeerd | rood |

Badges: 22px hoog, radius 4, 12/500, nooit in hoofdletters.

## Vlakken, tabellen, overlays

- **Kaarten** (`.ui-card`, `.panel`): wit, haarlijn, radius 8, geen schaduw. Geen kaart in een kaart in een kaart.
- **Tabellen** (`.invoice-table`, `.ads-live-table`, `.seo-table`, `.adi-table`):
  - kop 13/500 op `--app-sunken`;
  - cellen 10px 12px;
  - lichte hover op een rij;
  - horizontaal scrollen mag, binnen de tabel.
- **Menu's:** radius 8 met `--app-shadow-overlay`.
- **Dialogen:** radius 12 met `--app-shadow-dialog` en een donkere achtergrond.

## Indeling

- **Paginakop:** gebruik `PageHeading` (`ui.tsx`): titel, één zin uitleg, eventueel de primaire actie rechts.
  - Kanaallogo's staan zonder tegel links van de titel.
  - Geen dubbele titels.
- **Breedte:** datapagina's gebruiken de volle contentbreedte. Formulieren en leesteksten mogen smaller.
- **Zijbalk:** 240px breed, items van 34px.
  - De actieve staat is een paars streepje van 3px plus een lichte paarse achtergrond.
  - Groepslabels zijn rustiger dan de items.
  - Iconen zijn 16px.

## Iconen

- Lucide voor de interface. Standaard 16px (14px in compacte knoppen), lijndikte 2; in de zijbalk 1,85.
- Officiële merklogo's via `BrandIcon` voor Instagram, Facebook, Gmail, Google en Google Ads.
- Het Mavix-teken (`Mavi`) markeert AI-acties. Sparkles alleen waar al een bestaande betekenis aan hangt.
