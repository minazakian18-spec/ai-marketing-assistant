# Overdracht Mavix

Datum: 25 september 2026.
Repository: https://github.com/minazakian18-spec/ai-marketing-assistant
Lokale werkmap: C:\Documents\AIMI
Live (indien gekoppeld): https://mavix.webbo-solutions.nl/ — controleer of deze omgeving dezelfde broncode gebruikt als deze werkmap voordat je aannames doet over wat live staat.


## Stand december 2026 (lees dit eerst)
Deze sectie gaat voor op oudere secties hieronder.
- **Open punten (9 december 2026):** (1) twee migraties zijn geschreven maar **niet toegepast** in Supabase: `20261209120000_contact_sources.sql` (contactbronnen; zonder deze meldt Contacten › Bronnen dat de database-update nog niet is uitgevoerd) en `20261209150000_facebook_page_provider.sql` (Facebook-pagina). Alleen toepassen na akkoord van de eigenaar. (2) Meta App Review voor `pages_show_list`, `pages_manage_posts`, `pages_read_engagement` aanvragen; daarna `META_FACEBOOK_PAGES_APPROVED=1`. (3) De Contentkalender-verfijning uit `docs/CONTENTKALENDER.md` staat nog open. Lokaal wordt gewerkt op branch `feature/mavix-stripe-inspired-redesign`; pushen gaat met `git push origin HEAD:main`.
- Stack: Next.js 16 App Router, Supabase (project `llwfsghipxkddwkgdsuy`), Hostinger deployt automatisch vanaf `main`. Live: https://mavix.webbo-solutions.nl/
- Werkruimtedata: één JSON-document in `business_profiles.data`, opslaan via `useWorkspace().save(next, bericht)`. Posts in `data.posts`.
- AI: `aiJson`/`aiImage` in `src/lib/server/openai.ts`, altijd via `metered(auth, feature, fn, idempotencyKey)` (credits).
- Bibliotheek: upload via `POST /api/library/files`, verwijzen met `mediaRef(id)`; kiezen met `LibraryPicker`.
- Social → Maken = stap-voor-stap post (`src/components/post-wizard/*`, `src/lib/post-wizard.ts`, `src/app/post-wizard.css`): merkprofiel-onboarding, doel (gaat automatisch door), foto (upload, Brand Hub-locatiefoto's uit `profile.locations`, Bibliotheek, AI-fotobewerking per opdracht met ongedaan maken), details, 3 AI-tekstvarianten, previews, plaatsen/inplannen/concept. De oude editor heet "Geavanceerd maken".
- Integraties: Google (Gmail alleen verzenden, niet in Inbox; Business Profile; Agenda), Meta. Per rij rechts status + Beheren/Koppelen.
- Contacten (9 december 2026): tabel met zoeken/filters/sorteren/bulk/export/paginering, import met kolomkoppeling + samenvoegen + samenvatting, "Analyseer contacten" (AI-feature `contact_analysis`, krijgt alleen geanonimiseerde kenmerken; dubbelen/onvolledig zonder AI) en tab **Bronnen** (Google Sheet via deellink, websiteformulier via `/api/contacts/intake`). Logica: `src/lib/contact-analysis.ts`, `src/lib/contact-import.ts`, server `src/lib/server/contact-sync.ts`. **Nog te doen voor live:** migratie `supabase/migrations/20261209120000_contact_sources.sql` uitvoeren en een uurlijkse cron op `POST /api/cron/contacts` met `Authorization: Bearer <CRON_SECRET>` (net als `/api/cron/publish`). Gesynchroniseerde contacten krijgen nooit marketingtoestemming; die komt alleen via een bevestigde nieuwsbriefaanmelding.
- Content Studio (9 december 2026): `/studio` met tabs (URL `?tab=`) **Alle content** (filters type/status/datum; status "Wacht op goedkeuring" = concept van autopilot of Mavix Agent), **Ideeën** (`workspace.ideas`; "Ideeën genereren" = AI-feature `content_ideas`, 1 credit, op basis van Brand Hub + seizoen + Nederlandse feestdagen; in testmodus vaste regels), **Notities** (`workspace.notes`) en **Campagne** (één onderwerp → Instagram, Facebook, e-mail en optioneel extra teksten; Facebook is een post-record met `platforms: ["facebook"]`; per onderdeel een voorgesteld moment). "Marketingtekst" heet nu "Extra teksten (advertentie, flyer, producttekst)" (`COPY_LABEL`/`COPY_HELP` in `src/lib/studio.ts`; credit-label op de prijspagina ongewijzigd). Logica: `src/lib/studio-board.ts`; UI: `src/components/studio/*`. Geen migratie nodig.
- Facebook naast Instagram (9 december 2026): per post kies je bij Maken **Instagram, Facebook of Allebei** (`post.platforms`); Facebook heeft een eigen, langere tekst met links (`post.facebookCaption`, leeg = zelfde tekst als Instagram) en een eigen voorbeeld. Publiceren en inplannen per platform (`src/lib/server/instagram-publish.ts`, `automation.ts`); alleen de server legt `post.facebook` vast. Kalender: Facebook-icoon en filter "Facebook". Koppeling: aparte provider `facebook` (`src/lib/server/facebook-page.ts`, kaart "Facebook-pagina" op Integraties, `src/components/account/facebook-page-card.tsx`): Facebook Login van dezelfde Meta-app met `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`; bij meerdere pagina's kiest de klant er een. Zonder eigen pagina publiceert Mavix via de pagina achter de Instagram-koppeling (Instagram via Facebook Login).
  - **Nog te doen door de eigenaar:** migratie `supabase/migrations/20261209150000_facebook_page_provider.sql` (provider `facebook`) is **niet toegepast**; tot dan meldt Mavix "wordt nog ingericht". In de Meta-app de redirect-URI `<APP_URL>/api/integrations/facebook/callback` toevoegen. Optioneel `META_FACEBOOK_CONFIG_ID` (Facebook Login for Business-configuratie met "User access token" en de drie pagina-permissies); zonder deze variabele vraagt Mavix de permissies via `scope`.
  - **Meta App Review:** zolang `META_FACEBOOK_PAGES_APPROVED` niet `1` is, toont Mavix "Wacht op goedkeuring van Meta" (geen foutmelding); alleen mensen met een rol in de Meta-app kunnen dan koppelen. Zet de variabele op `1` na goedkeuring. `FACEBOOK_PUBLISHING=off` schakelt publiceren naar Facebook uit.
- Nog open bij de eigenaar: Supabase leaked-password protection, Hostinger-omgevingsvariabelen controleren, Meta app review, besluit over Google Ads/Analytics-scopes. Echt foto's bewerken en kiezen uit de Bibliotheek in de post-wizard is nog niet met een echt account getest.

## Werkafspraken met de eigenaar
- Antwoord in het Nederlands, kort en in gewone taal.
- Nooit tokens, sleutels of `.env.local`-inhoud tonen of committen. Nooit wachtwoorden invullen: de eigenaar logt zelf in.
- Geen migraties op de productiedatabase en geen data verwijderen zonder expliciete toestemming.
- Niets verzinnen; zeg eerlijk wat niet getest is.
- Homepage/marketingsite niet aanpassen tenzij gevraagd; alleen de app.
- Niet committen: `ai-marketing-assistant/`, `supabase/apply-pending-*.txt`. Zet `next-env.d.ts` terug vóór een commit.
- Lokaal committen mag; pushen naar `main` (= live) alleen als de eigenaar "push" zegt. Nooit force-push.
- Testen in demo-modus met cookie `mavix-local-demo=1` op http://localhost:3000, in een aparte browsercontext. Controleer met `npm test` en `npm run build`.

## Publieke website vs. applicatie (25 september 2026)
Mavix heeft nu een routingstructuur met drie groepen onder `src/app/`:
- `(marketing)`: publieke marketingsite. `/` (homepage), `/pricing`, `/legal/*`. Gebruikt `src/components/marketing/*` en `src/app/marketing.css`. Geen `WorkspaceProvider`/sidebar.
- `(auth)`: `/login`, `/register`, `/forgot-password`, `/reset-password`. Eigen minimale layout (geen marketing-nav/footer). Formulieren zijn UI-only met echte clientvalidatie; er is bewust GEEN echte authenticatielogica — dat is expliciet werk voor de backend/"Codex"-kant. Submit-knoppen tonen eerlijke "nog niet aangesloten"-status in plaats van te doen alsof inloggen werkt.
- `(app)`: alle bestaande, al werkende functionaliteit (Dashboard nu op `/dashboard` in plaats van `/`, Instagram AI, Email AI, Review AI, Contentkalender, Brand Hub, Contacten, Inzichten, Library, Account). Ongewijzigde URL's, alleen verplaatst in de bestandsstructuur — bestaande interne links blijven werken.

Belangrijk: er is nog geen echte sessie/auth-gate. `(app)`-routes zijn technisch nog steeds direct benaderbaar zonder in te loggen (zoals voorheen); alleen de UI-navigatie stuurt een nieuwe bezoeker nu eerst naar de marketingsite in plaats van rechtstreeks de werkruimte in. Echte routebeveiliging is expliciet backend-werk.

Nog niet opgepakt in deze stap (bewust uitgesteld, niet vergeten): onboarding-wizard, Billing-pagina-uitbreiding (betaalmethodes, facturen, upgrade/downgrade), Integraties-pagina-uitbreiding (beperken tot Google Business Profile/Instagram/Gmail met gedetailleerde OAuth-states), Notificaties-uitbreiding (kanalen/ontvangers/quiet hours), Team & Gebruikers (nieuw), Privacy & Data-uitbreiding, en een brede design-system-consistentiepas. Zie de conversatie voor de volledige oorspronkelijke opdracht.

## Mavix Inbox (4 oktober 2026)
Omnichannel-inbox op `/inbox` (Gmail, Instagram DM, Messenger, WhatsApp Business). Migratie: `supabase/migrations/202610050001_inbox.sql` (moet nog in Supabase worden uitgevoerd).
- Pure logica en parsers: `src/lib/inbox/core.ts` (server) en `shared.ts` (client-veilig); tests in `tests/inbox.test.mjs`.
- Server: `src/lib/server/inbox.ts` (opslag, Gmail-sync via History API = polling, versturen, statussen), `meta.ts` (Instagram/Messenger OAuth, WhatsApp Cloud API), `ai.ts` (Mavi-antwoordvoorstellen via de Claude API; alleen concepten).
- Routes: `/api/inbox/*`, publieke webhook `/api/webhooks/meta` (handtekeningcontrole, verwerking na het 200-antwoord).
- Nieuwe omgevingsvariabelen staan in `.env.example` (alleen namen). Echte accounttests en Meta-/Google-configuratie moeten door de eigenaar worden gedaan.

## Kalender, Bibliotheek en Integraties (6 oktober 2026)
- Kalender: Google Agenda-achtige indeling (Maken, mini-maand, Mijn kalenders, Gekoppelde kalenders, detailvenster). Eigen Mavix-agenda's (Marketing, Content, Persoonlijk, Taken) staan in de werkruimtedata (`calendar.events`, `src/lib/calendar/local.ts`); Google-afspraken via de bestaande Calendar API-koppeling.
- Bibliotheek: privé Supabase Storage-bucket `library` + tabellen `library_files`/`library_albums` (migratie `202610060001_library.sql`, nog uitvoeren). API onder `/api/library/*`; optionele limiet via `LIBRARY_QUOTA_BYTES`. Oude base64-afbeeldingen kunnen eenmalig worden geïmporteerd.
- Integraties: categorieën, merklogo's (`simple-icons`, `src/components/brand-icon.tsx`), Beheren-venster. LinkedIn, Shopify, Google Ads en Meta Ads staan als "Binnenkort".

## Onderzoek mijn restaurant (7 oktober 2026)
- Inzichten → "Onderzoek mijn restaurant/bedrijf". Eén keer per kalendermaand per werkruimte, afgedwongen door `unique (workspace_id, period)` in `research_reports` (migratie `202610070001_research.sql`, nog uitvoeren).
- Lagen: `src/lib/research/` (types, extract, rules, report: puur en getest in `tests/research.test.mjs`), `src/lib/server/research.ts` (verzamelen en opslaan, verwerking via `after()`), `src/lib/server/safe-fetch.ts` (SSRF-veilig website ophalen), `src/lib/server/ai.ts` (samenvatting en vervolgvragen; optioneel).
- Echte bronnen: profiel, Mavix-content, e-mail/contacten, Inbox, Google-reviews en -profiel (indien gekoppeld), homepage van de website. Nog niet: Instagram-statistieken, concurrenten, reserveringen/kassa.

## Huidige versie
Mavix is nog geen productie-SaaS, maar heeft sinds 23 september 2026 wel een echte backend-laag (zie hieronder). Next.js, React, TypeScript, Tailwind en gewone CSS. De package-lock.json legt de geïnstalleerde versies vast.

- Dashboard: rustige opdrachtbox, snelle acties, bedrijfskaart en Vandaag-items.
- Instagram AI: Overzicht, Assist, Auto Create en Full Autopilot; mockgeneratie, bewerken, media, goedkeuringen, planning en lokale simulaties. Assist-generatie loopt nu via `src/app/api/generate/instagram/route.ts` (echte server-aanroep), Auto Create/Full Autopilot simuleren nog client-side.
- Email AI: bestaande editor, lokaal opgeslagen campagnes, instellingen, goedkeuring en planning. Geen echte verzending. Assist-generatie loopt via `src/app/api/generate/email/route.ts`.
- Contentkalender: volledige maand/week/lijst-implementatie met drag-drop, zijpaneel, goedkeuring, sparkle-icoon voor AI-content, kanaalpillen (incl. Campagnes) en statusfilter. Zie `src/app/contentkalender/page.tsx` en `src/components/calendar/*`.
- Brand Hub en Bedrijfsprofiel: naast het bestaande profiel nu ook doelgroepsegmenten (`src/components/brand/segments-manager.tsx`), een gestructureerd productcatalogus (`products-manager.tsx`, met foto/prijs/categorie/actief-vlag) en een Merkstem-formulier (kleuren, emoji-gebruik, formaliteit, voorkeurs-/vermijdwoorden). Website-import toont eerlijk dat er nog geen backend-koppeling actief is (geen nepdata).
- Nieuwe AI-instructiearchitectuur in `src/lib/ai/` (brand-context, instagram-instruction, email-instruction, review-instruction): combineert Brand Hub-gegevens tot gestructureerde context vóór generatie. Instagram- en Email-creatieformulieren hebben nu Doel/Segment/CTA respectievelijk Toon/Lengte/CTA-velden die de gegenereerde tekst aantoonbaar beïnvloeden.
- Review AI: reacties worden nu gecategoriseerd (5★/4★/neutraal/klacht/ernstige klacht/geen tekst) en gebruiken de ingestelde tone/ondertekening. Reviews en instellingen worden nu persistent opgeslagen (`workspace.review`), niet meer gereset bij verversen.
- Library: assets worden nu persistent opgeslagen (`workspace.library`) in plaats van alleen in-memory state.
- Accountmenu en accountpagina's: lokale profielgegevens, demo-facturatie/integraties, meldingsvoorkeuren en JSON-export.
- Contacten en Inzichten bevatten grotendeels mockdata; Contacten-CRUD/import is wel echt.
- Branding, sidebar, subtiele animaties en toegankelijkheidsverbeteringen zijn aanwezig.
- **Hosting-impact:** door de twee API-routes (`src/app/api/generate/*`) is een pure statische export (`next export`) niet meer mogelijk. Voor hosting is nu een Node.js-omgeving nodig (bijv. Hostinger VPS/Cloud of een andere Node-host), niet langer gewone Hostinger shared hosting.
- Kleurcontrast: Primary #6D28D9, dark #4C1D95, hover #5B21B6, tekst #171717, secundair #3A3A3A, muted #6B7280, lavendel #F3E8FF.

## Belangrijkste bestanden
- src/app/page.tsx en home.css: huidig dashboard.
- src/app/contentkalender/page.tsx + src/components/calendar/*: volledige kalender (maand/week/lijst, drag-drop, zijpaneel).
- src/components/workspace-provider.tsx: gedeelde state, opslaan en toasts; save accepteert momenteel één Workspace-argument.
- src/lib/storage.ts en types.ts: opslagvalidatie en Workspace/Post-modellen (incl. review, library, brand-model velden).
- src/lib/instagram-model.ts, email-model.ts, review-model.ts, library-model.ts, brand-model.ts: kanaal-/domeinmodellen en validatie.
- src/lib/ai/*: AI-instructiearchitectuur (brand-context, instagram-instruction, email-instruction, review-instruction) — combineert Brand Hub-data tot gestructureerde context vóór generatie.
- src/components/brand/*: Brand Hub-onderdelen (segmenten, producten, merkstem, website-import).
- src/components/instagram en src/components/email: bestaande workflows.
- src/lib/providers: mockproviders (mock.ts, email-mock.ts), nog geen externe AI. Worden nu aangeroepen vanuit src/app/api/generate/*.
- src/app/api/generate/instagram/route.ts en .../email/route.ts: eerste echte backend-routes (Frontend → Backend → AI Service-patroon), draaien nog op de mockproviders.
- src/lib/api-client.ts: client-side fetch-wrappers naar bovenstaande routes.
- src/app/globals.css: tokens/basisstijlen; home.css, navigation.css, account.css, brand.css, brand-hub.css en interactions.css vullen die aan.
- tests/domain.test.mjs: domein- en opslagtests (20 tests).

## Data overnemen
Code en browserdata zijn gescheiden. Git bevat geen persoonlijke localStorage-inhoud. De volledige werkruimte staat onder marketing-ai.workspace.v1; de lokale uitlogstatus onder marketing-ai.signed-out.

Op dezelfde computer, met dezelfde browser en dezelfde origin http://localhost:3000, blijft de bestaande data beschikbaar. Een andere browser, poort of cloudpreview heeft andere opslag.

Maak voor een verhuizing een eigen backup via accountmenu > Privacy & data > Gegevens downloaden. Bewaar de JSON privé, buiten Git. Er is momenteel geen importknop. Laat Claude indien nodig een gevalideerde importfunctie maken op basis van src/lib/storage.ts, met backup en expliciete bevestiging vóór vervangen. Deel persoonlijke exports alleen als je dat bewust wilt.

## Starten en controleren
npm ci, npm test, npm run build, npm run typecheck, npm run dev.
Geen omgevingsvariabelen of API-sleutels nodig voor de MVP.
Historische browserchecks gebruikten tijdelijke Playwright-scripts buiten Git; claim geen nieuwe browservalidatie zonder opnieuw te testen.

## Context van de open opdracht
De volledige kalenderverfijning uit CONTENTKALENDER.md is geïmplementeerd (maand/week/lijst, drag-drop, zijpaneel, goedkeuring, Campagnes-filter, statusfilter). Kleine openstaande punten: geen apart tablet-standaardgedrag (gebruikt nu desktopgedrag), en de dagcel-"+"-knop biedt Instagram Post/Story/Reel en E-mail (geen aparte "Campagne"-optie, zie code-commentaar in contentkalender/page.tsx voor de onderbouwing).

Op 23 september 2026 is een volledige Mavix-audit uitgevoerd op verzoek van de gebruiker ("ben ik klaar om te hosten en een echte AI-API te koppelen"), gevolgd door implementatie van de CRITICAL/IMPORTANT-bevindingen: Review AI-logica gerepareerd, Library/Review persistent gemaakt, Brand Hub uitgebreid met doelgroepsegmenten/producten/merkstem, een herbruikbare AI-instructiearchitectuur (src/lib/ai/) en de eerste echte backend-routes (src/app/api/generate/*). Nog open (bewust niet opgepakt zonder nieuwe opdracht): een echte database/authenticatie/multi-tenant-laag, een gekozen hosting-/database-provider, en elke echte externe koppeling (AI-API, Google Business Profile, Instagram-publicatie, e-mailverzending).


## Social, reviews en vormgeving (14 november 2026)
- Instagram maken (src/components/instagram/create.tsx) is één flow in drie stappen: 1) Post of Carrousel, 2) doel van de post (zeven duidelijke doelen; optioneel weekplan per weekdag in InstagramSettings.goalPlan, het doel volgt dan de gekozen datum), 3) één briefing "Wat wil je delen?" met Eigen foto / Bibliotheek / Zelf schrijven. Geen aparte beeldbriefing en geen vierkant/staand-keuze meer; afbeeldingen zijn altijd vierkant.
- Merkbeelden: de eigen foto's uit Brand Hub (profile.media, max. 3) gaan als referenties mee naar /api/generate/image met referenceKind "brand"; de prompt (src/lib/image-prompt.ts) eist dezelfde producten, inrichting en verpakking als op die foto's. Zonder eigen foto's maakt Mavix geen AI-beeld, maar vraagt het eerst om 1 tot 3 foto's van de zaak (worden in Brand Hub opgeslagen).
- Doelen: src/lib/ai/instagram-instruction.ts (instagramGoals, normalizeGoal voor oude ids, plannedGoal voor het weekplan).
- Reviews automatisch beantwoorden werkt echt (workflow review_auto_reply, src/lib/server/automation.ts: autoReplyReviews). Alleen na expliciete toestemming (automation_permissions, bevestiging op Reviews > Automatisch), alleen reviews zonder antwoord met minimaal 4 of 5 sterren en zonder gevoelige inhoud (replyDecision in src/lib/automation.ts); maximaal 3 antwoorden per planner-run; AI-kosten op naam van wie de toestemming gaf; elke beslissing in automation_runs. Vereist een werkende Google Bedrijfsprofiel-koppeling met locatie.
- De lichtrand van de Agent-chat (components/glow-border.tsx, motion.css) loopt nu ook bij focus, en om de Instagram-briefing (class glow-host). Respecteert prefers-reduced-motion.
- Kaarten (.ui-card, .panel) zijn zachter: dunne rand, radius 16px, lage brede schaduw.
- Tests: tests/social-publish-ui.test.mjs, tests/review-auto-reply.test.mjs.

## Verbeterplan 19 november 2026 (MAVIX_VERBETERPLAN.md)
- Google: alle vier de OAuth-flows vragen nu `include_granted_scopes=true` (plus `access_type=offline`, `prompt=consent`). Echte gezondheidscontrole per Google-koppeling in `src/lib/server/google-health.ts` (token verversen bij Google): alleen `invalid_grant` zet `reconnect_required` en stuurt eigenaren/beheerders een melding (en e-mail als verzenden is ingericht). Dagelijks via `/api/automation/cron`; ook bij het openen van Integraties als de laatste geslaagde controle ouder is dan 24 uur ("Controleren…"). Gecombineerde status: `/api/integrations/status`.
- Ingeplande posts: één definitie (`scheduleState`, `postTitle` in `src/lib/instagram-publish.ts`) voor Social, Content Studio, kalender en dashboard. Gemiste posts: blok "Gemist" op Social met "Nu plaatsen"/"Opnieuw inplannen"; de planner zet posts die meer dan 6 uur te laat zijn op "failed" met uitleg.
- WhatsApp en TikTok zijn uit de code verwijderd. Data-opruiming staat klaar in `supabase/pending-approval/202611190004_remove_whatsapp_data.sql` (pas uitvoeren na akkoord).
- Gmail-inbox: alleen primaire inbox (ook updates eruit), bulkmail (List-Unsubscribe/Precedence) overgeslagen, optioneel filter op ontvangstadres (Integraties > Gmail), tekencodering hersteld (`cleanMailText` in `src/lib/inbox/core.ts`).
- Migraties (nog niet toegepast): `202611190001_updated_at_triggers.sql`, `202611190002_security_hardening.sql`, `202611190003_performance.sql`.
- Facebook Messenger is daarna ook verwijderd (kanaal, koppeling, paginakeuze, teksten). Data-opruiming: zelfde map supabase/pending-approval/.
