# Engineeringcontracten voor Product

Basis `96082184ff83cf719f2715d6936c3606a4d5b924`. Engineeringbranch `feature/mavix-engineering-refinement`. De wijzigingen in bestaande componenten beperken zich tot transport, invalidatie en de betrouwbaarheid van de prijsbevestiging.

## Identiteit, koppelingen en opslaan

| Contract | Gedrag |
|---|---|
| `GET /api/workspace` | `{data,version,role,draftScope}`. Scope is `workspaceId:userId`, uit serverautorisatie. Geen geheim of machtiging. |
| `PUT /api/workspace` | Client stuurt `X-Mavix-Scope` en bestaande `{data,version}`. Versie- of contextconflict geeft HTTP 409, `code: "version_conflict"`. Een ongeldige regel blijft een eigen fout. Header blijft optioneel voor oudere clients gedurende de overgang. Voor oude tabs geldt de bescherming pas wanneer ze de bijgewerkte client laden. |
| `GET /api/integrations` | Bestaande `connections` plus `scope`; rijen hebben een additionele `issue`. Optionele scopeheader wordt vóór ophalen gecontroleerd. Behandel HTTP-fouten als onbekend. |
| `useConnections()` | `loaded` uitsluitend na succes of demo, `error?` bij mislukking, `status(provider)` geeft `unknown` zolang niets is vastgesteld. 30 seconden cache per actieve scope, inclusief deduplicatie van gelijktijdige vragen. `invalidateConnections()` gebruikt een signaal zonder accountgegevens naar andere tabs. |
| `GET /api/integrations/health` | Gezondheidsstatus `temporary` met `issue: temporary | quota`. Accountselectie, machtiging en verloren toegang blijven verschillende statussen. |

`issue` kan zijn `not_connected`, `permission_missing`, `selection_required`, `approval_required`, `expired`, `access_lost`, `temporary`, `quota` of `unknown`. `null` betekent dat er geen probleem is geregistreerd. De ruwe providerstatus blijft beschikbaar. Google `invalid_grant` bewijst alleen dat het grant niet meer wordt geaccepteerd. De exacte oorzaak kan verloop, intrekking of organisatiebeleid zijn. De OAuth-callback moet via een volledige navigatie blijven lopen. Bij logout en teamwissel volgt eveneens een volledige navigatie.

## Inzichten en dashboard

`GET /api/insights` behoudt `generatedAt`, `blocks` en de oude velden. Een block kan nu ook `reasonCode`, `syncedAt` en `range: {start,end,previousStart?,previousEnd?}` bevatten. `stale?` is gereserveerd voor een daadwerkelijk hergebruikte snapshot. De huidige live-read blocks hebben geen stale fallback. Success met `value: 0` is een gemeten nul. `value: null` betekent dat een bron één metriek niet kan leveren. `available:false` betekent dat het block geen bruikbaar resultaat heeft. De afzonderlijke `dashboard.activeCampaigns`-metriek kan direct gebruikt worden zonder de kaartindeling te veranderen.

| Metriek | Definitie en eenheid | Periode en beperkingen |
|---|---|---|
| Actieve campagnes | Aantal Content Studio-campagnes met een open social- of e-mailitem plus niet-gekoppelde ingeplande e-mails | Momentopname `asOf`. Geen vergelijkingswaarde. Losse conceptmails, afgeronde campagnes en alleen extra teksten tellen niet mee. |
| Gemaakte posts en e-mails | Aantal opgeslagen records; publicatie/verzending vereist providerbewijs | Twee opeenvolgende perioden van 30 × 24 uur. `syncedAt` is leestijd. Legacy label voor gemaakte Instagram-posts omvat de historische social-verzameling. |
| Google-vertoningen en -klikken | Som van dagelijkse zoekvertoningen en klikken voor één geselecteerde Search Console-property | Twee vaste perioden van 28 kalenderdagen; einddag standaard drie dagen terug. `syncedAt` is het ophaalmoment. Google levert geen dagelijkse rijen zonder activiteit en kan data achterhouden. Dit meet geen personenbereik. |
| E-mailinteracties | Afzonderlijke tellingen van bezorgregels met minimaal één open of klik | Verzendingen gestart in de laatste 30 dagen; geen vorige periode. Dezelfde ontvanger kan in beide tellers of verschillende campagnes voorkomen. Opens zijn indicatief. Laatste wijziging van een bezorgregel is geen gegarandeerd tijdstip van providersync. |
| Reviews | Google-totaal en gemiddelde, plus tellingen in de laatste 50 reviews | `syncedAt` bij live fetch. Een aantal in de steekproef is geen volledig periodetotaal bij meer dan 50 reviews. |
| Instagram-prestaties | Providerstatistieken momenteel niet opgehaald | `available:false` met reden. Gepubliceerde content bestaat als afzonderlijk activiteitencijfer. |

## Video, publicatie en consent

- `POST /api/media/estimate` geeft voor video aanvullend `quote` en `expiresAt` (vijf minuten). `POST /api/media/jobs` met `kind: "video"` vereist die quote bij dezelfde instellingen, gebruiker en workspace. Zonder geaccepteerde quote of bij prijsstijging geeft de route 409. Vraag een nieuwe offerte aan en laat opnieuw bevestigen. Voice en lokaal samenvoegen gebruiken hun bestaande contract.
- Voor een onzekere start geeft de video-API 202 en een job in `processing` met uitleg. Hergebruik de oorspronkelijke idempotency key als een antwoord ontbreekt. `error` op een actieve job kan een statusverklaring zijn. Een onzekere opdracht blijft gereserveerd en is in Beheer zichtbaar onder open opdrachten.
- Posts en e-mails blijven de contentrecords. `campaignId` hoort bij het campagne-overzicht, dat geen kopieën van de inhoud bewaart. Kalender en Agent verwijzen naar bestaande records. `instagram_publications` claimt per platform. `email_campaign_runs` en `email_deliveries` leggen de verzending vast. De provider-ID of bevestiging blijft servergeschreven.
- Statusvolgorde blijft `draft → approved → scheduled → published/sent`. `rejected`, `blocked` en `failed` zijn uitzonderingen. Een concept uit Agent of autopilot kan in de interface ‘Wacht op goedkeuring’ heten. Een deels bevestigde verzending blijft `partial`; herstart dezelfde campagne niet automatisch. Een onderbroken Meta-claim wordt nooit door de scheduler vrijgegeven.
- Marketingtoestemming komt uit de server-side nieuwsbriefregistratie. Import en direct contactbeheer leveren geen opt-in. E-mails worden genormaliseerd en per ontvanger gededupliceerd. Toestemming en suppressions worden vóór iedere batch opnieuw gecontroleerd. Handmatige uitschrijving schrijft document, bewijs en suppression in één versiegebonden transactie.

## Samenvoegen met Product

Product heeft eigen wijzigingen in `dashboard-todos.ts` en de integratiecomponenten. Behoud bij een merge de productlinks en weergave én de getypeerde redenen en invalidatie uit Engineering. Laat de UI bij Insights `reasonCode` gebruiken in plaats van tekst te ontleden. Zie de [overdracht](ENGINEERING_HANDOFF.md) voor de releasevolgorde.
