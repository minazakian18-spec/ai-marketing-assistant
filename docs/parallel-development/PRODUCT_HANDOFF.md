# Productverfijning Mavix — overdracht (10 december 2026)

Branch: `feature/mavix-product-refinement` (worktree `C:\Documents\mavix-product`).
Base commit: `9608218` (= `origin/main` na het terugdraaien van de productronde van 10 december; de code is daarmee gelijk aan `3a383e8`, de grote productupdate).
Codex werkt parallel op `feature/mavix-engineering-refinement` en moet dezelfde base gebruiken.
Niets is gemerged naar `main`, niets gepusht, niets gedeployd. Geen migraties, geen wijzigingen aan productiedata.

Dit is geen redesign. Huisstijl, zijbalk, routes, kaarten, modules en bestaande knoppen zijn ongewijzigd gebleven. Alle wijzigingen zijn frontend/UX en pure helpers; de uitzonderingen staan onder "Serverzijde".

## 1. Geconstateerde productproblemen

Uit de inventarisatie (code + lokale demo, alle pagina's bekeken):

| # | Probleem | Waar |
|---|---|---|
| 1 | Dashboard "Overzicht": laden, niet gekoppeld en "0" zagen er allemaal uit als "Nog geen gegevens"; geen bron of periode per kaart; "Bereik" waren Search Console-vertoningen; "Actieve campagnes" telde aangemaakte campagnes en verzonden mails; lopende maand werd vergeleken met een hele vorige maand. | `src/components/dashboard/overview.tsx` |
| 2 | Twee verschillende Brand Hub-scores: Brand Hub toonde `completion()` (20 velden), dashboard/Google Ads/Inzichten/Agent `readiness()` (7 checks). Op de demo: 0% vs 14%. | `src/lib/brand-strategy.ts` vs `src/lib/instagram-model.ts` |
| 3 | To-do "Gmail opnieuw koppelen" linkte naar de algemene Integraties-pagina en zei altijd "verlopen", ongeacht de echte status. Voortgang "0/6" en "Nog 5 stappen" gooiden onboarding en urgente herstelacties door elkaar. | `src/lib/dashboard-todos.ts`, `todos.tsx` |
| 4 | "Wacht op goedkeuring" met meerdere concepten linkte alleen naar het eerste concept. | idem |
| 5 | Mavix Agent-tool `get_brand_context` meldde tone of voice altijd als ontbrekend (verkeerde veldnaam `toneOfVoice`). | `src/lib/server/agent/tools.ts` |
| 6 | Brand Hub zei niet per stap welke modules de informatie gebruiken; ontbrekende velden zonder reden. | `src/components/brand-hub/brand-hub.tsx` |
| 7 | Contacten → "Gebruik in campagne" stuurde een eigen segment of tag door als "Alle contacten"; geen actie "e-mail naar dit segment"; geen telling van geldige ontvangers in Contacten. | `src/components/contacts/contacts-manager.tsx`, `src/lib/contact-data.ts` |
| 8 | Social: `post.publishResults` werd door geen enkel scherm gelezen; bij gedeeltelijk succes zag de gebruiker één gecombineerde fouttekst en een knop "Nu publiceren" zonder dat duidelijk was dat alleen het open platform opnieuw gaat. | `src/components/instagram/publish.tsx` |
| 9 | Inzichten: `generatedAt` van `/api/insights` werd nergens getoond. | `src/components/research/marketing-results.tsx` |
| 10 | Google-kaart op Integraties: per dienst wel een status "Opnieuw verbinden"/"Geen toestemming"/"Fout", maar geen actie op die regel. | `src/components/account/google-account-card.tsx` |
| 11 | Inbox: nergens zichtbaar via welk Instagram-account of welke Facebook-pagina een gesprek loopt. | `src/components/inbox/thread.tsx` |
| 12 | Kalender: "moet in de toekomst liggen" werd in de browsertijdzone beoordeeld, publiceren gebeurt in Europe/Amsterdam. | `src/app/(app)/calendar/page.tsx` |
| 13 | Bibliotheek: geen afmetingen zichtbaar (worden niet opgeslagen). | `src/app/(app)/library/page.tsx` |

Gezien maar bewust niet aangepast (zie §3 en §11): Gmail-polling in de Inbox is dood (`gmailReady` altijd false, Gmail is bewust alleen verzenden), Video Studio heeft geen "Gebruik in Social" (Instagram publiceert nog geen video's uit Video Studio, dus dat zou een doodlopende weg zijn), dode Gmail-modalcode op Integraties, `gbpPicker` wordt gezet maar niet gelezen.

## 2. Uitgevoerde verbeteringen (vier commits)

1. **`1d008c4` Dashboard** — Overzichtskaarten met expliciete staat (`loading`, `ok`, `zero`, `unavailable`), bron en periode per kaart, reden en vervolgactie uit `/api/insights` (`reason`/`href`), "Google en e-mail opgehaald om HH:MM". Bereik heet "Bereik in Google". Posts: lopende maand t/m nu vs. dezelfde dagen vorige maand (`monthToDate`), telt ook Facebook. Actieve campagnes = Content Studio-campagnes met open onderdelen + losse ingeplande e-mails. "E-mailinteracties" met opens/klikken apart. To-do's: echte status per koppeling, link naar de juiste kaart (`/account/integraties?beheer=google|instagram`, de kaart opent meteen), meerdere concepten → `/studio?tab=alles&status=review` (Content Studio leest `?status=`), samenvatting "N koppelingen hebben aandacht nodig · X van Y stappen afgerond". Eén Brand Hub-score (`completion`) overal. Agent-tool tone-of-voice-bug.
2. **`9c1c801` Brand Hub** — "Gebruikt in" met modulelinks in het zijpaneel en op de overzichtskaarten (alleen modules die de data echt lezen via `buildBrandContext`/`businessContext`), per ontbrekend veld één regel waarom het nuttig is.
3. **`947e930` Contacten → E-mail** — knop "E-mail naar dit segment" (uit als niemand aantoonbare toestemming heeft), `audienceForFilter` geeft eigen segmenten en tags correct door, telling "N contacten met aantoonbare toestemming" onder de tabel (zelfde regel als wizard en server: `consentOf === "proven"`, één per e-mailadres), wizard stap 2 meldt "overgenomen uit Contacten". Bibliotheek-viewer toont afmetingen (uit het beeld).
4. **`11d670d` Social, Inzichten, Integraties, Inbox, kalender** — per-platformresultaat en "Opnieuw plaatsen op <platform>" (alleen open platformen; wat geplaatst is wordt nooit opnieuw geplaatst), "Opgehaald op …" bij Inzichten, herstelactie per Google-dienst, "via <account>" in de gespreskop, toekomstcheck in Nederlandse tijd.

## 3. Bewust behouden

Mavix-logo, huisstijl, kleuren, lettertype, zijbalk, paginahiërarchie, routes, Mavix Agent (uiterlijk en sneltoetsen), dashboardkaarten (alle vier, plus to-do's, Google Reviews, Instagram, Aankomende planning), Brand Hub-stappen en -velden, Contacten-tabel/import/export/filters, Bibliotheek, Content Studio-tabs, Social-editor en Post/Story per platform, e-mailwizard (5 stappen, ongewijzigd behalve één hintregel), Contentkalender (weergaven, filters, slepen), Video Studio, Inbox-kanalen, Google Ads-tabs, Reviews, SEO Intelligence (niet aangeraakt), Instellingen/Beheer. Geen nieuwe kleuren, geen nieuwe componentenbibliotheek, geen nieuwe opslag.

## 4. Nieuwe gerichte toevoegingen

- `src/lib/dashboard-overview.ts`: `monthToDate`, `unavailableState` (pure helpers, getest).
- `integrationHref`, `todoSummary` in `src/lib/dashboard-todos.ts`.
- `audienceForFilter` in `src/lib/contact-data.ts`.
- `platformOutcome` in `src/components/instagram/publish.tsx`.
- URL-parameters: `/account/integraties?beheer=<kaart>`, `/studio?tab=alles&status=<status>`.
- CSS: `.ov-head/.ov-updated/.ov-reason/.ov-cta/.ov-skeleton` (app-theme.css), `.bh-used` (brand-hub.css), `.ct-campaign` (contacts.css), `.ig-pub.is-failed` (design-system.css), `.int-google-fix` (account.css). Alles op bestaande tokens.

## 5. Gewijzigde bestanden

Zie `git diff --stat 9608218..HEAD` (31 bestanden, +564/−138). Componenten: dashboard/overview, dashboard/todos, brand-hub, contacts-manager, email/wizard, inbox/thread, inbox/inbox-view, instagram/publish, research/marketing-results, studio/all-content, account/google-account-card, ads/ads-module. Pagina's: dashboard, integraties, calendar, inzichten, library. Lib: dashboard-todos, dashboard-overview (nieuw), contact-data, server/agent/tools, server/agent-store. Tests: dashboard-todos (uitgebreid), dashboard-overview, contacts-to-email, social-platform-outcome (nieuw).

## 6. Visuele voor- en na-beoordeling

Gecontroleerd in de lokale demo (cookie `mavix-local-demo=1`) op 1920, 1440, 768 en 390 px; 1024 px via de responsive pane. Geen horizontale overflow op dashboard, Brand Hub en Contacten. De overzichtskaarten blijven vier naast elkaar (desktop), twee (tablet), één (mobiel), zelfde hoogte-ritme als voorheen; tekst per kaart is langer maar binnen dezelfde kaart. Brand Hub-chips wrappen netjes in het zijpaneel en op de kaarten. De knop "E-mail naar dit segment" staat op desktop naast Exporteren. Geen enkele wijziging pakte visueel slechter uit dan het origineel; er is niets teruggedraaid.
Niet visueel gecontroleerd met echte data: Integraties-kaarten in "Actie vereist" (demo heeft geen koppelingen), gedeeltelijk gepubliceerde posts (geen echt Meta-account).

## 7. Benodigde backendcontracten (voor Codex)

1. **Laatste synchronisatie per bron.** `/api/insights` geeft alleen `generatedAt` (aanvraagtijd). Gewenst per block: `syncedAt?: string` (ISO) en `stale?: boolean`. Response: `{ generatedAt, blocks: [{ id, source, title, available, reason?, period?, href, metrics?, syncedAt?, stale? }] }`. De UI toont dan "Gegevens verouderd" apart van "Tijdelijk niet beschikbaar".
2. **Reden-code bij niet-beschikbaar.** `reason` is nu vrije tekst; de UI leidt de staat af uit "Koppel…"/"Kies…". Gewenst: `reasonCode: "not_connected" | "selection_required" | "permission_missing" | "expired" | "unavailable" | "insufficient_access"` naast `reason`.
3. **Instagram-inzichten.** Block `instagram` is altijd `available:false` zolang `instagram_manage_insights` ontbreekt. Zodra Meta dit goedkeurt: metrics `Bereik`, `Interacties`, met `previous`, zelfde vorm als `search`.
4. **Bibliotheek-metadata.** `library_files` bewaart geen `width`/`height`; de viewer leest ze nu uit het beeld. Gewenst in `GET /api/library` per bestand: `width?: number; height?: number; usedIn?: { kind: "post"|"email"|"campaign"; id: string }[]` (gebruiksstatus). Vereist migratie → alleen na akkoord eigenaar.
5. **Contacten.** Ongewijzigd contract; de UI gebruikt `consentOf` (newsletter.status). Er is geen apart `emailValid`-veld; een bounce-status per contact (`bounced?: boolean` uit `email_deliveries`) zou "E-mailadres beschikbaar" van "Marketingtoestemming" scheiden.
6. **Invalidatie na koppelen.** Na een OAuth-terugkeer herlaadt alleen de Integraties-pagina; `useConnections` cachet 30 s in het geheugen. Gewenst: een `?connected=` die ook de dashboard-cache leegt, of een `updatedAt` in `GET /api/integrations` zodat de client kan vergelijken.

## 8. Afhankelijkheden van Codex

- Database/RLS/migraties (contact_sources, facebook_page_provider, review_cache, media_credits blijven niet toegepast; niets in deze branch hangt ervan af).
- Provider-adapters (Meta, Google, Higgsfield): de UI leest alleen bestaande velden (`publishResults`, `instagram`, `facebook`, statusstrings).
- `src/lib/server/agent/tools.ts` (één regel: veldnaam tone of voice) en `src/lib/server/agent-store.ts` (één regel: `completion` i.p.v. `readiness`) raken serverbestanden maar geen contracten; graag meenemen bij een merge.

## 9. Uitgevoerde tests

- `npx tsc --noEmit -p .`: 0 fouten.
- `npx eslint src tests`: 0 fouten, 19 waarschuwingen (alle vooraf bestaand, geen in gewijzigde bestanden).
- `npm test`: 560 tests, 560 geslaagd, 0 gefaald (inclusief 4 nieuwe/uitgebreide testbestanden).
- `npm run build`: geslaagd (Compiled successfully, 110 statische pagina's).
- Browser (lokale demo, poort 3020): dashboard, Brand Hub (wizard + overzicht), Contacten (segmentknop, telling), E-mailwizard stap 2 met `?audience=`, Content Studio `?status=review`, Integraties, Inbox (gespreskop), op 1920/1440/768/390 px.

## 10. Niet-uitgevoerde tests

- Geen test met een echt account: Google-koppeling in "Actie vereist", `?beheer=google` opent de kaart (logica is klein, maar niet live gezien), gedeeltelijke publicatie Instagram/Facebook, echte e-mailstatistieken, echte Inbox-accounts.
- Geen Playwright: niet in het project aanwezig; browsercontroles zijn handmatig via de ingebouwde browser gedaan.
- Geen toetsenbord-/schermlezerrun over alle pagina's; wel: nieuwe knoppen en links zijn echte `<button>`/`<a>`, statusregels hebben `aria-live`/`role=status` waar passend, skeletons `aria-busy`.

## 11. Openstaande problemen

- Inbox: Gmail-polling (`gmailReady`) staat dood zolang Gmail niet in de kanaallijst zit; bewust gelaten (Gmail = alleen verzenden). Opruimen kan samen met Codex' Inbox-werk.
- Integraties: dode Gmail-modalcode en ongebruikte `gbpPicker`; `IntegrationHealth` wordt nergens gerenderd. Niet aangeraakt (geen gebruikersimpact).
- Video Studio → Social: pas zinvol zodra Instagram video's uit Video Studio accepteert (server weigert nu netjes).
- Campagnepagina in Content Studio toont per onderdeel één status; een Instagram+Facebook-post met gedeeltelijk succes toont daar nog geen split (wel in Social).
- Dashboard "Bereik in Google" blijft Search Console; echt bereik over kanalen vraagt contract 3.

## 12. Base commit en definitieve commit

- Base: `9608218` (`origin/main`, inhoud gelijk aan `3a383e8`).
- Definitieve commit: zie `git log -1 feature/mavix-product-refinement` (de overdrachtscommit zelf is de laatste; de vier functionele commits staan in §2).
