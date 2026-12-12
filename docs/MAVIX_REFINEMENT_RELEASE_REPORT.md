# Mavix — Refinement Release Report

Datum: 10 december 2026 · Branch: `release/mavix-refinement` · Worktree: `C:\Documents\mavix-release`
Auteur: Claude (integratie en kwaliteitscontrole) op basis van het werk van Claude (product) en Codex (engineering).

## 1. Samenvatting

- De productverfijning (PR #3, `7613f2c`) stond al in `main` (`47f3ca3`) en draait live. De engineering-branch van Codex (`a6a1331`, zeven commits, lokaal, nooit gepusht) is daar bovenop in de release-branch gemerged (`41feb5c`), met drie handmatig opgeloste conflicten.
- Daarna zijn de productschermen op de nieuwe backend-contracten gezet (`8822e78`): `reasonCode` in plaats van tekstontleding, `dashboard.activeCampaigns` van de server, eerlijke "tijdelijk niet beschikbaar"-staat voor e-mail, ophaaltijd per blok bij Inzichten. Plus een kleine fix (`db0787e`): in de testmodus riep het dashboard `/api/insights` aan (403 in de console) en toonde een ophaaltijd zonder gegevens.
- Alle controles slagen: typecheck 0 fouten, lint 0 fouten (19 bestaande waarschuwingen), **567 tests geslaagd, 0 mislukt**, productiebuild geslaagd. Geen route en geen bestand is verdwenen ten opzichte van de basis.
- Oordeel: **demo-ready: ja. Pilot-ready: onder voorwaarden** (migraties en zelftests op staging, één echte rode draad met een echt account). **Commercieel-ready: nee**, zie §10 en §12. Er zijn geen P0's; wel vier P1's die een eigenaarsbesluit of staging-controle vragen.
- Niets is gedeployed, er is niet naar `main` gepusht en er zijn geen productiemigraties uitgevoerd. Bestaande branches zijn intact.

## 2. Behouden functionaliteiten

Inventaris van de basis (`9608218`) vergeleken met de release-branch:

| Controle | Resultaat |
|----------|-----------|
| App-routes (`page.tsx` + `route.ts`) | 171 op de basis, 171 op de release; 0 verwijderd, 0 toegevoegd |
| Verwijderde bestanden | geen |
| `package.json` / `package-lock.json` | ongewijzigd (geen nieuwe dependencies) |
| Zijbalk (16 onderdelen), Brand Hub (7 stappen + samenvatting), Content Studio-tabs, Social Post/Story/Facebook, e-mailwizard (5 stappen), Video Studio, Google Ads-tabs, Reviews, Inbox, Contacten, Kalender, Inzichten, Integraties, Instellingen | in de browser aanwezig en werkend (§4, §9) |
| Mavix-identiteit (kleuren, typografie, zijbalk, dashboardindeling) | ongewijzigd; geen nieuwe lay-out |

Functies die Codex bewust strenger maakte (geen verwijdering, wel ander gedrag): video's starten alleen met een verse serverprijsopgave; een onzekere providersubmissie houdt de reservering vast; de e-mailverzending stopt bij een onzekere providerfout in plaats van door te gaan; de AI-budgetcontrole faalt gesloten (503) bij een ontbrekende databasefunctie of onbekend modelprijs.

## 3. Gebruikerservaring

- Teksten zijn consistent Nederlands en in gewone taal; nieuwe statusteksten: "Tijdelijk niet beschikbaar", "Toestemming nodig", "Opnieuw verbinden", "Wacht op goedkeuring", "Limiet bereikt", "Keuze nodig".
- To-do's op het dashboard onderscheiden nu tijdelijk/quota ("Status bekijken", koppeling blijft bewaard) van verlopen/toegang kwijt ("Opnieuw verbinden") en ontbrekende toestemming ("Toestemming geven"); elke kaart linkt naar de juiste integratiekaart (`?beheer=google`).
- In de testmodus zegt elke module eerlijk wat niet kan (koppelen, uploaden, AI, publiceren, versturen, video). Geen verzonnen cijfers; "Opgehaald op" verschijnt alleen met echte gegevens.
- Visueel gecontroleerd op 1920, 1440, 1024, 768 en 390 px breed: geen horizontale overflow (scrollWidth = viewport), zijbalk klapt in op tablet/mobiel, kaarten stapelen netjes.

## 4. Rode draad (fictieve werkruimte "Restaurant Voorbeeld", testmodus, lokaal)

| Stap | Resultaat |
|------|-----------|
| Brand Hub stap 1–4 en 7 invullen, samenvatting, 60% compleet | werkt; "Stap opgeslagen"/"Doelen opgeslagen"; zijbalk en dashboard tonen de bedrijfsnaam |
| Bibliotheek | meldt eerlijk dat uploaden een account vereist (verwacht) |
| Contact toevoegen (Lotte, Nieuwsbrieflezers, "Ingeschreven") | toegevoegd; bron "Handmatig toegevoegd"; toestemming "Niet aantoonbaar" (bestaande regel: alleen bevestigde aanmelding telt) |
| Content Studio › Campagne: Instagram + Facebook + e-mail genereren en opslaan | drie concepten met voorgestelde momenten (vr 17:00, zo 17:00, di 09:30); campagnepagina toont ze |
| Social: Instagram-concept openen, goedkeuren | goedgekeurd; publiceren blijft geblokkeerd zonder foto, met uitleg (verwacht) |
| E-mailwizard 5 stappen, genereren, inplannen | concept geschreven; inplannen weigert eerlijk zonder https-link voor de knop (validatie werkt); concept blijft bewaard als "Ongepland" |
| Contentkalender | alle onderdelen zichtbaar op hun dag; tellers Concept 2 / Ingepland 1 |
| Dashboard | begroeting met bedrijfsnaam, Agent-blok, vier statistieken (Actieve campagnes = 1), to-do's 2/6, Reviews, Instagram-posts (1 concept, 1 ingepland), Aankomende planning (Instagram morgen 17:00) |
| Lege nieuwe werkruimte (opslag geleegd) | "Welkom bij Mavix", 0 overal, to-do's 1/6, "Je planning is nog leeg"; geen consolefouten |

Niet in de rode draad getest (vereist echt account): echte AI-tekst, foto-upload, publiceren naar Meta, e-mail versturen, video genereren, Google-koppelingen.

## 5. Technische kwaliteit

- Contracten (docs/parallel-development/ENGINEERING_CONTRACTS.md) nagelopen tegen de code en de productschermen:
  - `GET /api/workspace` → `draftScope`; `PUT` met `X-Mavix-Scope` → 409 `version_conflict` bij versie- of scope-mismatch. De `WorkspaceProvider` stuurt de header en negeert verversingen met een andere scope of oudere versie. Code-checked + unit (`newsletter.test.mjs`, `engineering-contracts.test.mjs`).
  - `GET /api/integrations` → `{connections[].issue, scope}`, 409 bij scope-mismatch. `useConnections()` → `{connections, loaded, status, error}`, `status()` = `"unknown"` tot geladen; dashboard geeft `status` pas door als `loaded` (geen valse "koppel X"-to-do's).
  - `/api/insights`: blokken met `reasonCode`, `syncedAt`, `range`, `stale`, `value: null`; `dashboard.activeCampaigns`. Product: `unavailableState()` gebruikt `reasonCode` (tekst alleen als fallback), kaart Actieve campagnes gebruikt de serverwaarde zodra die er is en telt lokaal met dezelfde definitie; `fmt()` toont `null` als "—"; Inzichten tonen `syncedAt`.
  - `/api/media/estimate` → `quote` + `expiresAt` (5 min); `/api/media/jobs` video vereist `quote` (409). Video Studio-knop pas actief met een quote; bij 409 wordt de quote ververst, de idempotency key blijft bij 5xx.
- Geen `any`-toevoegingen, geen nieuwe dependencies, geen `eslint-disable`. Lint-waarschuwingen (19) zijn alle van vóór deze release: 13× `no-img-element`, 4× `no-location-assign-relative-destination`, 2× `exhaustive-deps`.
- Conflictoplossing op inhoud (§14), geen "ours/theirs".

## 6. Beveiliging en kosten

- `X-Mavix-Scope` is geen autorisatie: de server vergelijkt hem met de eigen `workspaceId:userId` en geeft hooguit 409; dataselectie blijft via de sessie. Code-checked.
- Nieuwe SQL-functies gebruiken alleen parameters, `set search_path = ''`, volledig gekwalificeerde namen, filtering op `p_workspace`, `revoke … from public, anon, authenticated` + `grant … to service_role`. Code-checked, **niet op een echte database uitgevoerd**.
- Video-prijsopgave: AES-GCM met AAD `workspace:user`, hash van de invoer, 5 minuten geldig; provider-idempotencykey = `sha256(workspace:key)`, dus geen botsingen tussen werkruimtes. Unit-getest.
- Kosten: AI-budget wordt na de reservering uit één databasesnapshot gelezen (kan niet door een PostgREST-rijlimiet worden verborgen); onzekere providerfouten boeken het slechtste geval; onbekende modelprijs → geen generatie. Videobudget telt onopgeloste jobs over maandgrenzen mee. Geen ElevenLabs (blijft uit zonder `MEDIA_VOICE=on`), geen advertentie-uitgaven, geen echte publicaties of verzendingen in deze release.
- Financiële acceptatietest (met mock-providers, `tests/media-studio.test.mjs` en `tests/openai.test.mjs`): dubbelklik/idempotency, parallelle reserveringen, te weinig credits, verlopen of gestegen prijsopgave (409), time-outs, dubbele webhooks (eenmalige verwerking), daglimiet, globaal budget, gelijktijdige jobs, tenant-isolatie (andere werkruimte kan job niet lezen/annuleren/listen). **Alleen unit/mock**, niet met echte providers.
- Data-integriteit met twee werkruimtes: `workspace-isolation.test.mjs` (bestanden, rapporten, gesprekken, cross-site), `engineering-contracts.test.mjs` (scope-cache, 409 bij vreemde scope), `media-studio` tenant-isolatie. Unit.

## 7. Performance (gemeten, productiebuild lokaal op `next start`, testmodus, warme cache)

| Pagina | TTFB | DOMContentLoaded | load | JS-bestanden | JS (gedecodeerd) |
|--------|------|------------------|------|--------------|------------------|
| /dashboard | 17 ms | 39 ms | 41 ms | 15 | 624 KB |
| /studio | 15 ms | 30 ms | 74 ms | 15 | 639 KB |
| /inzichten | 13 ms | 26 ms | 64 ms | 14 | 645 KB |

Build: "Compiled successfully in 22.8s"; 47 client-chunks, 3,9 MB in `.next/static/chunks`. Geen consolefouten op de productiebuild. Dit zegt niets over de Hostinger-server of echte netwerkcondities; er is geen vergelijking met de vorige build gemaakt.

## 8. Externe integraties (foutsimulaties)

In de testmodus zijn echte koppelingen niet te simuleren. De mapping is code-checked en unit-getest (`dashboard-todos.test.mjs`, `dashboard-overview.test.mjs`, `integrations-phase3.test.mjs`, `media-studio.test.mjs`):

| Situatie | Status/issue | Wat de gebruiker ziet |
|----------|--------------|------------------------|
| Verlopen Gmail/Agenda-token | `expired` | To-do "Gmail opnieuw koppelen" → "Opnieuw verbinden"; Inzichten "Opnieuw verbinden" |
| Toegang ingetrokken | `reconnect_required` → `access_lost` | idem, tekst "accepteert de opgeslagen toegang niet meer" |
| Ontbrekende Google-toestemming | `permission_missing` | "Toestemming voor … controleren" → "Toestemming geven"; Inzichten "Toestemming nodig" |
| Tijdelijke providerfout (5xx/netwerk) | `temporary` | "… tijdelijk niet beschikbaar" → "Status bekijken"; koppeling blijft bewaard |
| Quota (429) | `quota` | "Limiet bereikt"; Mavix probeert later opnieuw |
| Facebook App Review vereist | `api_access_required`/`awaiting_meta` → `approval_required` | Inzichten "Wacht op goedkeuring"; Integraties "wordt nog ingericht" |
| Higgsfield-credentials ontbreken | 503 met duidelijke tekst | Video Studio meldt dat de dienst niet is ingericht (unit: "not set up: missing key …") |
| Geen account/locatie gekozen | `selection_required` | "Keuze nodig" → "Kiezen" |

Niet geverifieerd: echte OAuth-flows, echte 429/5xx van Google of Meta, webhooks van Resend/Higgsfield op een publieke URL.

## 9. Tests en verificatieniveau

| Niveau | Wat |
|--------|-----|
| Code-checked | contracten §5, beveiliging §6, migraties (§13), conflictoplossing, reviewbevindingen §10 |
| Unit (567 tests, `npm test`) | alles in `tests/`; nieuw: reasonCode-afhandeling, samengevoegde to-do-teksten; van Codex: engineering-contracts, media-quotes, claims, consent-at-send, budget-snapshot |
| Mock | `ai_budget_snapshot`, `save_workspace_with_unsubscribes` en `media_reserve` zijn in JS nagebouwd in de testhelpers; de SQL zelf wordt door `npm test` **niet** uitgevoerd |
| Lokaal (browser, testmodus) | rode draad §4, lege werkruimte, modulesweep (Inbox, Reviews, Google Ads, SEO, Inzichten, Integraties, Video Studio, Agent, Instellingen), viewports, productiebuild |
| Staging | **niet uitgevoerd** (geen staging-database beschikbaar) |
| Live | **niet uitgevoerd** en niet toegestaan in deze opdracht |
| Niet geverifieerd | SQL-zelftests op echte PostgreSQL, echte providers, Hostinger-performance, e-mail "unknown"-pad en `closeInterrupted`-tellingen, `cancelJob` op een onzekere job, `X-Mavix-Scope` op de workspace-PUT via de browser |

Commando's (release-worktree, 10 december 2026): `npx tsc --noEmit -p .` → 0; `npx eslint src tests` → 0 fouten/19 waarschuwingen; `npm test` → 567/567; `npm run build` → geslaagd. Geen tests verwijderd of overgeslagen.

## 10. Resterende problemen

**P0** — geen gevonden.

**P1**
1. **E-mailcampagne blijft permanent geblokkeerd na een onzekere providerfout.** `email-campaigns.ts`: bij een niet-400-fout (na drie Resend-pogingen) stopt de lus en krijgt de run status `partial`, ook als er 0 verstuurd zijn; een bestaande `partial`-run geldt als "al verstuurd", dus de campagne kan nooit meer worden verstuurd en de resterende `email_deliveries` blijven `queued`. Vóór de wijziging werd zo'n run `failed` en was opnieuw versturen mogelijk (met kans op dubbele mails). Voorstel: een `partial`-run met `unknown` hervatten door alleen de `queued` ontvangers opnieuw aan te bieden met dezelfde idempotency-keys (Resend dedupliceert 24 uur). Niet aangepast in deze release: bewuste kostenkeuze van Codex, eigenaarsbesluit nodig.
2. **Onzekere video-opdrachten houden credits en budget voor onbepaalde tijd vast.** Een submissie die met 5xx/408/409 of een netwerkfout eindigt blijft `processing` zonder `provider_request_id`; `advanceVideo` plant hem elke 24 uur opnieuw, `cancelJob` weigert hem, en de nieuwe `media_reserve` telt hem mee in het maandbudget en in `max_active_jobs`. Er is geen admin- of cron-pad om zo'n job als mislukt/afgerekend af te sluiten. Voorstel: admin-actie "job afsluiten" (refund of afboeken) plus een maximum van bijvoorbeeld 7 dagen.
3. **Deploymentvolgorde: code faalt gesloten zonder de nieuwe RPC's.** Zonder `ai_budget_snapshot` geeft elke AI-aanroep 503; zonder `save_workspace_with_unsubscribes` geeft een opslag met een uitschrijving 503. Opgelost door het runbook (migraties vóór de code), maar een deploy zonder migraties breekt AI voor iedereen.
4. **SQL nooit op een echte PostgreSQL uitgevoerd.** De drie nieuwe functies en beide zelftests zijn alleen door mocks gedekt.

**P2**
5. Higgsfield-webhooks doen in de praktijk niets: de webhook mag een poll-slot niet wissen, en na een submissie staat `next_poll_at` altijd 15–120 s vooruit. Afronding wacht op de volgende poll (max. ~2 minuten vertraging). Bewuste keuze van Codex, met test.
6. `useConnections` blijft bij een fetch-fout (ook de 409 scope-mismatch) op `loaded=false`/`"unknown"`; integratie-to-do's verdwijnen dan stil tot een nieuwe laadbeurt. Vroeger viel het terug op "disconnected".
7. Uitschrijving bij workspace-opslag matcht nu op het opgeslagen e-mailadres in plaats van het subscriber-id. Een contact waarvan het adres is gewijzigd krijgt wel een suppressie-hash (geen mail gaat uit), maar de subscriber-rij blijft `subscribed`; Contacten en Nieuwsbrief kunnen uiteenlopen.
8. Kostenkeuze: oude `pending`-AI-reserveringen (gecrashte requests) tellen tot het einde van de maand als slechtste geval in het globale budget, en elke 5xx/netwerkfout boekt worst-case tokens. Bij een provider-storing kan het globale budget (standaard 8 USD) opraken zonder één geslaagde generatie. Verdedigbaar, maar een eigenaarsbesluit.
9. Een eigen modelnaam in `OPENAI_MODEL`/`OPENAI_ADVANCED_MODEL`/`OPENAI_IMAGE_MODEL` zonder prijs in `PRICES` (of `AI_PRICE_*`) geeft nu 503 voor alle AI. In de huidige `.env.local` zijn deze variabelen niet gezet, dus geen effect vandaag.

**P3**
10. Testmodus: de kaarten Google Ads en Google Analytics op Integraties roepen `/api/integrations/*/status` aan en loggen 403 in de console (gedrag van vóór deze release).
11. Handmatig toegevoegd contact met "Ingeschreven" toont "Niet aantoonbaar" (bestaande regel: alleen bevestigde aanmelding telt). Correct, maar verwarrend; een hint bij het formulier zou helpen.
12. `reasonCode` kan `"unknown"` of `"unavailable"` zijn; de UI valt dan terug op "Tijdelijk niet beschikbaar". Search Console `previous` is nu 0 in plaats van `null` bij te weinig historie (toont "omhoog" in plaats van "eerste periode"). `syncedAt` van Mavix/Google-blokken is de aanvraagtijd, geen echte synctijd.
13. 19 lint-waarschuwingen van vóór deze release.

## 11. Acties voor de eigenaar

1. Besluit over P1-1 (e-mail hervatten) en P1-2 (onzekere video-jobs afsluiten): accepteren als bekend risico voor de pilot, of eerst laten bouwen.
2. Migraties 1–7 op staging uitvoeren volgens `docs/MAVIX_MIGRATION_RUNBOOK.md` en beide zelftests draaien. Pas daarna productie overwegen.
3. Eén echte rode draad op staging met een echt account (Google-koppeling, Instagram met foto, testmail, één korte video) en de uitkomst noteren.
4. Meta App Review (`pages_show_list`, `pages_manage_posts`, `pages_read_engagement`) afronden; daarna `META_FACEBOOK_PAGES_APPROVED=1`.
5. Cron voor `POST /api/cron/contacts` inrichten (zie OVERDRACHT).
6. Besluit over kostenkeuze P2-8 (worst-case boeken bij storing) en of het globale AI-budget omhoog moet.
7. De lokale engineering-branch `feature/mavix-engineering-refinement` (in `C:\Documents\AIMI\mavix-engineering`) pushen of bewust lokaal houden; hij is niet verwijderd.
8. Pull request `release/mavix-refinement` → `main` beoordelen; **niet mergen** voordat 2 en 3 zijn gedaan.

## 12. Release readiness

| Niveau | Oordeel | Voorwaarde |
|--------|---------|------------|
| Demo-ready | **Ja** | Testmodus en lege werkruimte werken foutloos; productiebuild zonder consolefouten |
| Pilot-ready | **Onder voorwaarden** | Migraties + zelftests op staging geslaagd; één echte rode draad; eigenaar accepteert P1-1 en P1-2 als bekend risico of laat ze oplossen |
| Commercieel-ready | **Nee** | Open P1's, financiële stromen alleen met mocks getest, geen staging- of live-verificatie, Meta App Review open, ElevenLabs uit |

Geen groen licht voor productie zolang §10 P1-2 t/m P1-4 open staan.

## 13. Deployment

- **Backups:** vóór elke migratie een Supabase-backup of restore-punt; vóór de deploy de huidige `main` (`47f3ca3`) noteren als rollback-doel.
- **Migraties:** `docs/MAVIX_MIGRATION_RUNBOOK.md` (volgorde, controles, zelftests, rollback). Vier bestaande + drie nieuwe; migraties vóór de code.
- **Deploy:** Hostinger bouwt automatisch bij een push naar `main` (10–14 min). Controleer de nieuwe versie via een nieuw `/_next/static`-chunk, niet via de home- of loginpagina.
- **Rollback:** `git revert` van de merge op `main` (geen force-push); databasefuncties mogen blijven staan (oude code gebruikt ze niet) of volgens runbook §5 worden teruggedraaid.
- **Omgevingsvariabelen:** geen nieuwe verplichte; `MEDIA_VOICE` blijft uit; `META_FACEBOOK_PAGES_APPROVED` pas na App Review.

## 14. Git

| Wat | Commit |
|-----|--------|
| Goedgekeurde stabiele basis | `9608218` (= inhoud van `3a383e8`) |
| Productbranch, laatste commit | `7613f2c` (`feature/mavix-product-refinement`, gemerged in `main` als `47f3ca3`, PR #3) |
| Engineering-branch, laatste commit | `a6a1331` (`feature/mavix-engineering-refinement`, lokaal, niet gepusht) |
| Release-branch, basis | `47f3ca3` (`origin/main`) |
| Merge engineering | `41feb5c` |
| Docs van Codex (ongecommitteerd in zijn worktree) | `bd32d1a` |
| Contractafstemming product ↔ engineering | `8822e78` |
| Testmodus-fix dashboard | `db0787e` |
| Runbook en dit rapport | (laatste commit op de branch) |

Omvang: 65 bestanden, +1071/−359 ten opzichte van `main`; 89 bestanden, +1715/−476 ten opzichte van de basis.

**Conflictoplossingen (op inhoud):**
- `src/lib/dashboard-todos.ts`: engineering's statuslijst (`temporary`, `quota`) gecombineerd met product's gerichte kaartlink (`integrationHref`); nieuwe `brokenTodo()` met per status eigen titel, uitleg en knop.
- `src/app/(app)/account/integraties/page.tsx`: product's `?beheer=`-focus én engineering's `invalidateConnections()` na een OAuth-terugkeer.
- `src/components/account/google-account-card.tsx`: automatisch gemerged (product's beheerknoppen + engineering's cache-invalidatie na ontkoppelen), nagekeken.

Niet gedaan, conform opdracht: geen merge naar `main`, geen push naar `main`, geen deploy, geen productie-SQL, geen branches verwijderd, geen tests verwijderd of verborgen.
