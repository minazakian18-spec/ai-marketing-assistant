# Mafix integration handover — 19 December 2026

## Latest work on this integration branch

Continue from the **HEAD of `integration/mafix-20261219`**. This branch builds on the verified `e8eb85c` checkpoint; the commit containing this section is the new continuation checkpoint. Do not start from the old `work` or pricing branches. No deployment or merge to `main` was authorized.

- **Google login:** The OAuth initiation now returns to the host that started the request. `/auth/callback` exchanges its PKCE code before proxy session refresh, then navigates on that same host. This targets the reported first-attempt “Sessie is verlopen” and return to login. A real Google sign-in still needs staging verification after the external settings below are applied.
- **Domain:** Public canonical fallback is `https://mafix.nl`. With production `APP_URL=https://mafix.nl`, `www.mafix.nl` and the old `mavix.webbo-solutions.nl` host permanently redirect to the canonical host, preserving path and query. Existing internal legacy identifiers are deliberately kept for compatibility.
- **Dashboard:** `/api/dashboard` provides measured dashboard and insight data using one server read; the overview consumes it. `/api/dashboard/preferences` stores each signed-in user's block order and visibility in Supabase Auth user metadata. Existing browser layouts migrate when no account preference exists; browser storage remains a fallback and the demo remains local. No database migration is needed for this preference.
- **Content Studio and AI cost:** When the brief explicitly names an active Brand Hub product, its saved description is included as verified image context. Existing real location/photo references continue to take precedence. The image route reuses its already loaded subscription plan inside `metered`, avoiding a duplicate plan lookup; credit reservation, caps, idempotency, and Library ownership remain in place.
- **Subscription logic:** The separate 30-day trial, regular monthly option, annual 90-day promotion and 10% annual discount are retained. The pending SQL migration `supabase/pending-approval/202611190004_remove_whatsapp_messenger_data.sql` was not applied.

Verification for this continuation: `npm test` passed **625/625**, `npm run typecheck` passed, and `npm run build` passed with **94 static pages**. `npm run lint` passed with 22 existing warnings and no errors; an existing internal-link lint error in the homepage offer banner was corrected. Tests use mocks for Google, Supabase, OpenAI and external providers; the real first Google login and OAuth branding need the staging checks below.

### Manual production configuration and verification

1. Set DNS/TLS for `mafix.nl`, `www.mafix.nl`, and the old host so requests reach the new release before enabling redirects. Set `APP_URL=https://mafix.nl` on the hosting service. In Supabase Auth URL Configuration set the Site URL to `https://mafix.nl` and allow `https://mafix.nl/auth/callback` (plus intentional staging callbacks). Test password reset and email verification as well as Google login.
2. In Google Cloud, set the OAuth consent app name to **Mafix**, add the verified `mafix.nl` authorized domain and the Mafix logo/policy links, then publish/verify the consent screen as needed. “Doorgaan naar Supabase.com” reflects the OAuth redirect host. To show a Mafix host there, configure a Supabase custom auth domain such as `auth.mafix.nl`, complete its DNS/TLS verification, update the Google OAuth client's authorized redirect URI to `https://auth.mafix.nl/auth/v1/callback`, and set `NEXT_PUBLIC_SUPABASE_URL=https://auth.mafix.nl` for the same project. Keep the project's publishable and service role keys unchanged. Test a fresh account in a private browser window, including the first sign-in.
3. Confirm the production migration list and Stripe prices/webhook separately before release. Do not apply pending approval migrations automatically. Test the dashboard layout on two devices, a real façade image, Library access boundaries, and credit consumption in staging.


## Use this branch

- Repository: `minazakian18-spec/ai-marketing-assistant`.
- Continue from `integration/mafix-20261219`. Its merge checkpoint is `f401e80` (parents: local backup `11bb180` and `origin/main` `29ff580`). The handover commit on the same branch is newer.
- `backup/mafix-local-20261219T175421Z` was committed and pushed separately. It preserves the pre-integration local work. Do not treat it as the release branch.
- `origin/main` was at `29ff580` when fetched. This integration has **not** been merged or deployed to production. Obtain the owner's approval before either action.
- The older local `work` branch and `pricing-savings` worktree are not the integrated version.

## What was preserved and integrated

The backup checkpoint contains four legitimate local files: `src/components/instagram/create.tsx`, `src/lib/locations.ts`, `tests/images.test.mjs`, and `tests/social-publish-ui.test.mjs`. They let Content Studio use a saved Brand Hub location photo, such as a façade, as the real scene even without separate brand photos. Automatic location selection requires a matching brief; an explicit location choice takes precedence. The tests verify that the saved photo reaches the image API as an actual image input and that an ambiguous brief does not guess a location.

The integration merged the newer `origin/main`, including the separate 30-day free trial, regular monthly billing, and the 90-day annual promotion plus 10% annual discount. The merged tree differs from that `origin/main` in only the four files above and this handover. No existing work was discarded.

Nine pricing-related paths conflicted. The old branch still described three free months on *monthly* billing; the newer user-approved flow on `main` puts those months on *annual* billing and adds the separate trial. The current `main` versions were selected after inspecting each conflict in `account/facturatie`, the billing API, the offer banner, pricing experience, promo line, promo helper, promo price deletion, and the two corresponding test files. The superseded versions remain recoverable in the backup branch.

## Safety review

- **AI generation and credits:** `src/app/api/generate/image/route.ts` already loads the selected location photo through the workspace-scoped Library resolver, places it first among image inputs, and meters the call as `image_inspire`. The integration did not change that server path or the AI budget and credit safeguards.
- **Billing and authentication:** The latest `main` checkout and trial controls remain in place. Stripe prices are checked against displayed prices before checkout; paid checkout still depends on production configuration. The workspace access checks for pending and expired trials remain in place.
- **Library:** The façade test stores and loads a real workspace-scoped media reference. Existing cross-workspace access tests passed.
- **Database migrations:** No SQL migration was changed or applied in this integration. The production migration state was not accessible here. `supabase/pending-approval/202611190004_remove_whatsapp_messenger_data.sql` remains pending; do not apply it as part of this branch without separate review.
- **Excluded local file:** The ignored `tsconfig.tsbuildinfo` was not committed. A copy with matching SHA-256 was preserved at `/workspace/mafix-preserved/20261219T175421Z/tsconfig.tsbuildinfo` (directory mode `700`, file mode `600`); the original was left in place. No secret or credential file was found among modified, untracked, or inspected local configuration files.

## Verification on the integration branch

- `npm ci --no-audit --no-fund`: passed, 385 packages installed from the lockfile.
- `npm test`: **620 passed, 0 failed**.
- `npm run typecheck`: passed.
- `npm run build`: passed; 92 static pages generated.
- `git diff origin/main --name-status` showed only the four local image files before this handover was added.

## Before any release

Fetch and check out `integration/mafix-20261219`, then review its diff against the current `origin/main` and re-run checks if `main` has moved. Exercise a real façade-photo generation flow in staging with an approved test workspace; verify Library ownership, image credits, and the 30-day/annual billing behavior against staging Stripe. Confirm the applied Supabase migration list and Hostinger deploy configuration through their actual services. Do not merge to `main` or deploy without the owner's approval.

## Frontend: dashboard-redesign (branch `feat/dashboard-redesign`, gebaseerd op 0da42cc)

**Verbeteringen**
- Compacte header: begroeting, periodekiezer (Vandaag, 7 d, 30 d, deze maand, 90 d; bewaard in localStorage) en "Aanpassen".
- De dashboardpagina gebruikt de volle schermbreedte. Het grid werkt met container queries (1 tot 6 kolommen op de echte contentbreedte) en reageert dus ook op het open- of dichtklappen van de zijbalk.
- KPI-rij, standaard met: websitebezoekers, social bereik, Google-score, ongelezen gesprekken, gepubliceerde content en actieve campagnes. Toe te voegen: klikken uit Google, advertentiekosten, open rate e-mail en contacten.
- Widgets: Aandacht nodig (vervangt de to-do's), Websitebezoekers, Verkeersbronnen, Meest bezochte pagina's, Zoekresultaten (GSC), Social media, Google-reviews, Google Ads, E-mailmarketing, Content, Aankomende planning, Inbox, Contacten en Vraag Mafix (optioneel, standaard verborgen).
- Grafieken in pure SVG, zonder nieuwe dependency: area/line, donut, horizontale balken, balken, sparkline en compacte tabellen. Eén eenheid per grafiek.
- Aanpassen:
  - Slepen (widgets en KPI's), plus pijltjes als toetsenbordalternatief.
  - Verbergen en toevoegen, breedte instellen (smal, middel, breed) en "Standaard".
  - De keuze wordt opgeslagen via Codex' `/api/dashboard/preferences`. Sizes en KPI's worden alleen opgeslagen als ze afwijken van de standaard.
- Datastatussen:
  - Laden, niet gekoppeld, verlopen of niet beschikbaar (via `unavailableState`), mislukt, geen gegevens en testmodus.
  - Groei wordt alleen getoond als er een vorige waarde groter dan 0 is.

**Databronnen (bestaand)**
- `/api/dashboard` (KPI's, GSC, reviews, e-mail): `searchWindows` levert nu ook een additieve `series` per dag.
- `/api/integrations/google_analytics/report`, `/api/integrations/google_ads/report?from&to`, `/api/social/insights`, `/api/email/stats` en `/api/inbox/unread`.
- Een widget haalt alleen data op als hij zichtbaar is en gekoppeld. Antwoorden worden 5 minuten in het geheugen gecachet. Aanpassen veroorzaakt geen extra API-calls en verbruikt geen AI-credits. In testmodus wordt niets opgehaald.

**Beperkingen (niet verzonnen, wel gedocumenteerd)**
- Vaste periodes, gemarkeerd met een chip:
  - GA en GSC: 28 dagen
  - E-mailstatistieken: 30 dagen
  - Reviews: volgens Google
- Er is geen verdeling van reviewsterren, geen reactiepercentage en geen reactietijd.
- Instagram-bereik vereist `instagram_manage_insights`. Er is geen historie van volgersgroei.
- De Inbox heeft alleen een totaal aan ongelezen berichten, zonder uitsplitsing per platform.
- Contactgroei is gebaseerd op `createdAt`.
- De genoemde referentieafbeelding is niet meegestuurd.

**Gewijzigde en nieuwe bestanden**
- Nieuw:
  - src/lib/dashboard-metrics.ts
  - src/components/dashboard/{charts.tsx, sources.ts, widgets.tsx}
  - src/app/dashboard-widgets.css
  - tests/dashboard-metrics.test.mjs
- Gewijzigd:
  - src/lib/dashboard-layout.ts
  - src/components/dashboard/customize.tsx
  - src/app/(app)/dashboard/page.tsx
  - src/lib/insights.ts en src/lib/server/insights.ts (additief)
  - tests/content-studio-v2.test.mjs (dashboard-layouttest bijgewerkt)

**Testresultaten (zelf uitgevoerd)**
- `npm test`: 627 pass, 0 fail.
- `tsc --noEmit`: OK.
- `eslint src`: 0 errors en 22 warnings (bestaande).
- `npm run build`: compiled, 94 pagina's.
- Typecheck en build zijn gedraaid met een tijdelijke lokale stub voor `xlsx`, omdat cdn.sheetjs.com in de sandbox geblokkeerd is. De stub is niet gecommit.
- Playwright in demomodus: mobiel, tablet, 1280, 1440 (zijbalk open en dicht), 1920, 2560 en 3440. Geen horizontale overflow en geen page errors.

**Handmatige configuratie**: geen nieuwe; zie de bestaande lijst hierboven.

### Visuele verfijning naar referentiebeeld (vervolg op feat/dashboard-redesign)
- **Header:** de begroeting heeft een korte regel met de gekozen periode eronder.
- **Kerncijfers:** een icoon per kerncijfer, grotere waarden (30px) en labels die mogen afbreken. Op 1440px staan ze op één rij van 6.
- **Kaarten:** radius 16px, ruimere padding (20/22px), een zachte schaduw met een dunne rand, en titels van 15,5px.
- **Standaardindeling** (3 kolommen):
  - Websitebezoekers-grafiek (2 kolommen) naast de donut Verkeersbronnen (1 kolom).
  - Meest bezochte pagina's (2) naast Aandacht nodig (1).
  - Daarna zoekresultaten over de volle breedte.
  - Social, reviews en planning in drie kolommen; Ads over de volle breedte; e-mail naast inbox; content naast contacten.
  - Een eerder opgeslagen eigen indeling blijft gerespecteerd.
- **Grafieken:** fijnere schaalstappen voor de y-as (geen halflege as), de legenda rechtsboven in de grafiek en een grotere donut.
- **Lege toestanden:** een icoon in een getinte tegel.
- **Tests (zelf gedraaid):** `npm test` 627/0; `tsc` OK; `eslint` 0 errors en 22 bestaande warnings; build compiled (met een tijdelijke xlsx-stub, niet gecommit).
- **Schermafbeeldingen:** gemaakt in testmodus, met in Playwright onderschepte voorbeelddata. Die data staat alleen in het testscript en zit niet in de app.

## Pre-productie-audit (feat/dashboard-redesign, 19 december 2026)

**Scope en bevinding**
- De diff ten opzichte van 0da42cc raakt alleen dashboardbestanden, plus 2 additieve regels in `src/lib/server/insights.ts` en `src/lib/insights.ts` (de optionele `series`).
- Ongewijzigd gebleven:
  - auth/OAuth (`src/app/auth/callback`, `src/app/api/auth`, `src/proxy.ts`)
  - de redirect van het domein naar mafix.nl
  - Supabase-migraties (37 bestanden)
  - billing en abonnementen
  - AI-creditsafeguards (`src/lib/server/ai-usage.ts`, `media-credits.ts`)
  - Content Studio-beeldgeneratie
  - integraties
- `/api/dashboard` en `/api/dashboard/preferences` zijn ongewijzigd (sessie, sameOrigin, rate limit, limiet van 2000 tekens). Een volledige layout met sizes en KPI's blijft ruim onder die limiet.

**Opgeloste bevinding**
- Een vóór de redesign opgeslagen layout in de ongewijzigde oude standaardvolgorde (`agent, overview, todos, channels, planning`) zou "Vraag Mafix" bovenaan tonen en alle nieuwe widgets onderaan.
- `normalizeLayout` zet zo'n layout nu om naar de nieuwe standaardvolgorde. "Vraag Mafix" wordt daarbij verborgen, en de verborgen keuzes van de gebruiker blijven behouden.
- Een door de gebruiker herordende layout blijft ongemoeid; Codex' round-trip-tests slagen.
- Hiervoor is een nieuwe test toegevoegd.

**Risico's beoordeeld, geen wijziging nodig**
- Client-cache (5 min): een wissel van werkruimte en uitloggen doen een volledige paginanavigatie, dus de cache wordt dan geleegd.
- Bronnen worden alleen opgehaald voor zichtbare, gekoppelde widgets. Aanpassen veroorzaakt geen API-calls en het dashboard verbruikt geen AI-credits; Vraag Mafix doet dat pas na een vraag.

**Verificatie met echte dependencies** (`npm ci`, inclusief xlsx 0.20.3 van cdn.sheetjs.com, zonder stub)
- `npm test`: 628/628 pass
- `npm run typecheck`: OK
- `npm run lint`: 0 errors, 22 warnings (bestaand)
- `npm run build`: exit 0, 94/94 pagina's

## Productie-release en terugdraaien (voorbereid 19 december 2026)

**Huidige productie (gecontroleerd via Hostinger, alleen gelezen)**
- **Website:** mavix.webbo-solutions.nl (Node.js, account u993817446). mafix.nl is daaraan gekoppeld als alias.
- **Build:** Node 22, app-type next, `npm run build`, output `.next`.
- **Git-auto-deploy:** aan, op `minazakian18-spec/ai-marketing-assistant` branch `main`. Laatste build: `29ff58016e535dec8b8c3e42428611f5534c4714` (completed).
- **SSL:**
  - mafix.nl en www.mafix.nl: certificaat met beide namen, geldig tot 19-03-2027. Geïnstalleerd met akkoord van de eigenaar.
  - mavix.webbo-solutions.nl: lifetime-certificaat, HTTPS-redirect aan.
- **DNS mafix.nl** (nameservers bij Hostinger):
  - `@` ALIAS en `www` CNAME naar de Hostinger-CDN
  - MX, SPF, DKIM en DMARC voor Hostinger Mail
  - Niet gewijzigd.
- **Live controle:** mafix.nl, www.mafix.nl en het oude domein geven 200, en `/privacy` en `/voorwaarden` geven 200.
  - `APP_URL` staat nog op het oude domein: canonical, sitemap en de auth-callback verwijzen naar mavix.webbo-solutions.nl.
  - Het oude domein wordt daardoor nog niet doorgestuurd. Dat is bewust, tot auth geverifieerd is.
- **Omgevingsvariabelen aanwezig:** OPENAI_API_KEY, META_CLIENT_ID, META_CLIENT_SECRET, META_INSTAGRAM_CONFIG_ID, META_WEBHOOK_VERIFY_TOKEN, OAUTH_ENCRYPTION_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, APP_URL, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_URL en NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
- **Omgevingsvariabelen die ontbreken** (functie staat dan uit, geen blokkade):
  - STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, BILLING_CHECKOUT_ENABLED: betalen staat bewust uit tijdens de bèta
  - EMAIL_API_KEY, EMAIL_FROM: team-uitnodigingen per e-mail
  - CRON_SECRET: er zijn ook geen cron jobs op het account, dus ingepland publiceren en contact-sync draaien niet automatisch (bestaande situatie)
  - GOOGLE_ADS_DEVELOPER_TOKEN, META_FACEBOOK_CONFIG_ID
- **Migraties:** de productiedatabase (`llwfsghipxkddwkgdsuy`) heeft alle 17 migraties van de repository, gecontroleerd op naam. Alleen `supabase/pending-approval/202611190004_remove_whatsapp_messenger_data.sql` staat open en wacht bewust op apart akkoord. Deze release heeft geen migratie nodig.
- **Staging:** niet aangemaakt.
  - Een tweede Node.js-site zou alle productiegeheimen nodig hebben. Die zijn via de API niet leesbaar en zouden met de hand gekopieerd moeten worden.
  - De bestaande `stage-mina.webbo-solutions.nl` is een andere site en zou overschreven worden.
  - Daarom zijn de lokale productiebuild met echte dependencies en de schermcontroles de releasecheck.

**Inhoud van de release (`feat/dashboard-redesign`, fast-forward vanaf main)**
- Nieuw dashboard (zie de secties hierboven).
- Migratie van de oude standaardindeling.
- `fix/no-title-anim` (cherry-pick, alleen CSS: geen animatie op paginatitels).
- Checks:
  - `npm ci` met de echte xlsx 0.20.3
  - test 628/628
  - typecheck OK
  - lint 0 errors
  - build OK

**Release (na akkoord van de eigenaar, in deze volgorde)**
1. Supabase:
   - Redirect URL `https://mafix.nl/auth/callback` toevoegen. Bestaande URLs blijven staan.
   - Google Cloud-branding instellen: Mafix, logo, `/privacy`, `/voorwaarden`, authorized domain `mafix.nl`.
2. `git push origin feat/dashboard-redesign:main` (fast-forward, geen force). Daarna start de Hostinger-auto-build; wachten tot die completed is.
3. Controleren op mavix.webbo-solutions.nl: dashboard, inloggen met wachtwoord en met Google.
4. In Hostinger `APP_URL=https://mafix.nl` zetten, daarna een nieuwe build starten. In Supabase de Site URL op `https://mafix.nl` zetten.
5. Controleren:
   - Inloggen met Google op mafix.nl.
   - Wachtwoordherstel.
   - Doorsturen van www en het oude domein naar mafix.nl (301, pad en query blijven behouden).
   - Sitemap en canonical op mafix.nl.
6. De Hostinger-cache legen.

**Terugdraaien**
- **Code:** `git revert --no-edit <release-commits>` op main en dan pushen. Hostinger bouwt dan automatisch de vorige stand. Geen reset en geen force-push.
  - Een snelle alternatieve route: in hPanel → Websites → mavix.webbo-solutions.nl → Deployments de vorige build `29ff58016e535dec8b8c3e42428611f5534c4714` opnieuw uitrollen.
- **Domein en auth:** `APP_URL` terugzetten naar `https://mavix.webbo-solutions.nl`, opnieuw bouwen, en de Site URL in Supabase terugzetten.
  - De Redirect URL van mafix.nl mag blijven staan.
  - DNS en SSL hoeven niet terug.
- **Data:** deze release wijzigt geen database. Opgeslagen dashboardindelingen blijven geldig in de oude versie, omdat de oude code onbekende velden negeert.

## Geplande taken: CRON_SECRET en Hostinger-cron (voorbereid, nog niet actief)

**Huidige stand (gecontroleerd)**
- Er zijn geen cron jobs op account u993817446, en `CRON_SECRET` ontbreekt in de Node.js-omgeving. Daardoor draaien ingepland publiceren, contact-sync, review-sync, Google-healthcheck, het weekoverzicht en de controle van mediajobs nu niet automatisch.
- De endpoints zijn live goed beveiligd: `/api/cron/publish`, `/api/cron/contacts` en `/api/automation/cron` geven 401 zonder sleutel en ook met een verkeerde sleutel.
- `cronAuthorized` gebruikt een constant-time vergelijking en weigert alles zolang `CRON_SECRET` leeg is.

**Dubbel publiceren is uitgesloten (gecontroleerd in code en migraties)**
- **Social:**
  - `publishPost` claimt per post en per platform een rij in `instagram_publications`.
  - De unieke partiële index `instagram_publications_once (workspace_id, post_id) where status in ('publishing','published')` laat een tweede claim mislukken (23505, "Deze post wordt al gepubliceerd").
  - Een al gepubliceerde post geeft `repeated` en wordt als "skipped" gelogd.
  - Posts die meer dan 6 uur te laat zijn, worden nooit alsnog gepubliceerd; ze komen op "Gemist".
- **E-mail:**
  - `email_campaign_runs_once` (uniek) en `sendCampaign` geven `repeated` bij een tweede run.
  - Per ontvanger geldt `unique (run_id, email_hash)`.
- **Toestemming:** er wordt alleen gepubliceerd voor werkruimtes met een expliciete, aangezette `automation_permissions`-regel (`instagram_publish_scheduled`, `email_send_scheduled`), en alleen voor goedgekeurde of ingeplande items. Het maximum is 5 per run.
- **Overlap:** als twee runs elkaar overlappen, krijgt de tweede een conflict en publiceert die niet. Het enige gevolg is een misleidende "failed"-logregel.
- **Advies:** plan alleen `/api/cron/publish` in. `/api/automation/cron` is een oudere subset en zou dezelfde `runScheduled` dubbel aanroepen.

**Contact-sync:** wordt elk uur uitgevoerd, met maximaal 20 bronnen per run en alleen bronnen waarvan `next_sync_at` verstreken is.

**Activeren bij de livegang (na akkoord; SSH staat uit, dus de sleutel wordt door de eigenaar aangemaakt en Claude ziet hem nooit)**
1. Maak een willekeurige sleutel van 64 tekens (alleen a-z en 0-9), bijvoorbeeld met een wachtwoordgenerator.
2. Zet in hPanel → Websites → mavix.webbo-solutions.nl → Node.js → Environment variables de variabele `CRON_SECRET` op die sleutel. De app herstart; `CRON_SECRET` wordt alleen op het moment van een aanvraag gelezen, dus een nieuwe build is niet nodig.
3. Maak in hPanel → Bestanden → File Manager in de thuismap `/home/u993817446/` een map `.mafix` en daarin het bestand `cron-header` met precies één regel: `Authorization: Bearer <sleutel>`. Zet de rechten op 600.
   - Dit bestand staat buiten `public_html` en is dus niet via het web bereikbaar.
   - In de cron-opdrachten zelf staat de sleutel niet.
4. Daarna maakt Claude, na akkoord, deze cron jobs via de Hostinger-API:
   - `*/5 * * * *` → `curl -fsS -m 240 -X POST -H @/home/u993817446/.mafix/cron-header https://mafix.nl/api/cron/publish -o /dev/null`
   - `17 * * * *` → `curl -fsS -m 240 -X POST -H @/home/u993817446/.mafix/cron-header https://mafix.nl/api/cron/contacts -o /dev/null`
5. Controleren via de cron-output in hPanel of de API: geen 401, en de eerste JSON-respons van de publish-run bevat `processed`.
   - Klanten hebben automatisch publiceren pas als zij per werkruimte de automatisering hebben aangezet. Eerst testen met een eigen testwerkruimte.
   - **Let op:** werkruimtes waarin `instagram_publish_scheduled` al aan staat, publiceren hun ingeplande, goedgekeurde posts bij de eerste run. Posts die meer dan 6 uur te laat zijn, gaan naar "Gemist".

**Uitzetten:** verwijder de cron jobs in hPanel, of maak `CRON_SECRET` leeg. Dan geven alle runs 401.

**Ongewijzigd:** Stripe blijft uit tijdens de bèta (`BILLING_CHECKOUT_ENABLED` niet gezet). De WhatsApp-opruimmigratie in `supabase/pending-approval/` is niet uitgevoerd.

**Productiedata, alleen gelezen op 19 december 2026**
- `automation_permissions` heeft 1 aangezette regel, `review_auto_reply`, in 1 werkruimte. Geen enkele werkruimte heeft ingepland publiceren of e-mail aanstaan.
- Er zijn 0 actieve contactbronnen.
- De indexen `instagram_publications_once` en `email_campaign_runs_once` bestaan in productie.
- **Gevolg bij activatie:** de eerste publish-run beantwoordt automatisch Google-reviews van die werkruimte (openbaar zichtbaar en met AI-verbruik, maximaal `REPLIES_PER_RUN` per run). Controleer die werkruimte en zet de regel zo nodig uit, of activeer bewust.

## Automatisch beantwoorden van reviews: onderzoek, dry run en verbeteringen (19 december 2026)

**Werkruimte**
- "Mijn bedrijf" (`a81c4faa-…812e`): goedgekeurd, Google Bedrijfsprofiel gekoppeld. De handtekening is "Team Telepizza Amstelveen".
- De toestemming `review_auto_reply` staat aan sinds 21-11-2026 en heeft een eigenaar voor de AI-kosten. Er zijn nog 0 runs geweest, omdat er nooit een cron draaide.
- Er zijn geen eigen regels per sterrenaantal ingesteld, dus de standaard geldt:
  - 4–5 sterren: direct op Google plaatsen
  - 1–3 sterren: voorstel ter goedkeuring
  - gevoelige onderwerpen: altijd een voorstel
  - (`settings.enabled`/`requireApproval` zijn oude velden die de live pagina niet gebruikt)

**Wachtende reviews**
- In de cache (laatste sync 18-12-2026, 1.480 reviews) zijn er 151 onbeantwoord: 1★ 20, 2★ 2, 3★ 8, 4★ 22, 5★ 99. Daarvan is er 1 gevoelig.
- Auto Reply bekijkt per run alleen de eerste pagina van Google: de 25 nieuwste reviews.
- Die 25 zijn op dit moment allemaal al beantwoord. De dry run op de cache geeft daarom 0 AI-calls en 0 antwoorden bij de eerste run.
- De 151 oudere onbeantwoorde reviews worden niet automatisch opgepakt.

**Geschat AI-verbruik**
- 1 credit per antwoord of voorstel.
- In de laatste 30 dagen kwamen er 40 nieuwe reviews binnen (39 met 4–5 sterren, 1 met 1–3 sterren). Dat is ongeveer 40 credits per maand: ongeveer 39 openbare antwoorden en 1 voorstel.
- Per run maximaal 3. `metered` stopt bij de grens van het plan of het budget (fail-closed).

**Bescherming**
- **Rate limit:** maximaal 3 AI-antwoorden per werkruimte per run en maximaal 5 items per scheduler-run. Daarnaast gelden de plan- en budgetlimieten van `metered`.
- **Dubbele antwoorden:**
  - Reviews met een antwoord op Google worden overgeslagen.
  - Elke afgehandelde review (ok, skipped of failed) wordt vastgelegd in `automation_runs` en niet opnieuw gedaan.
  - Een antwoord op Google is per review één enkel antwoord (PUT `…/reply`): ook bij herhaling ontstaat er nooit een tweede openbaar antwoord, hoogstens wordt het bestaande vervangen.
- **Mislukte of onduidelijke requests:** die worden als "failed" vastgelegd en niet automatisch opnieuw geprobeerd. Als Google het antwoord toch heeft ontvangen, ziet de volgende run dat via `reply`.
- **Overlappende runs:** die kunnen in theorie dubbele AI-kosten geven, maar geen dubbel openbaar antwoord.

**Verbeteringen (in deze branch)**
1. **Een afgehandelde review wordt nooit opnieuw gedaan.**
   - Probleem: dat werd eerder alleen gecontroleerd in de laatste 100 runs van álle workflows. Bij een cron van 5 minuten verdwenen afgehandelde reviews uit dat venster, waardoor een voorstel steeds opnieuw AI-credits kon kosten of een mislukte poging opnieuw werd gedaan.
   - Nu wordt het per review-id opgezocht, zonder limiet. Bij een leesfout gebeurt er niets.
2. **Dry run.**
   - `POST /api/cron/publish?dryRun=reviews` (met `CRON_SECRET`) en `dryRunReviewReplies()` geven per review de beslissing (`auto`/`draft`/`manual`/`skip`), plus `nextRun`.
   - Er gebeurt geen AI-call, geen schrijfactie naar Google en er wordt niets vastgelegd.
3. **Workflows los te plannen.**
   - `?workflows=a,b` voert alleen die automatiseringen uit; onbekende namen betekent niets uitvoeren.
   - Het onderhoud (Google-health, review-sync, mediajobs, weekoverzicht) draait alleen in de job zonder `workflows` of met `&housekeeping=1`.
4. **Tests:** dry run (geen AI, geen post, geen records), geen herhaling buiten de geschiedenis van 100 runs, en een social-only run die reviews niet raakt.

**Bijgewerkt cron-plan (vervangt de publish-job hierboven, na akkoord)**
- `*/5 * * * *`: `curl -fsS -m 240 -X POST -H @/home/u993817446/.mafix/cron-header "https://mafix.nl/api/cron/publish?workflows=instagram_publish_scheduled,email_send_scheduled&housekeeping=1" -o /dev/null`
- `*/10 * * * *` (alleen na apart akkoord voor reviews): `curl -fsS -m 240 -X POST -H @/home/u993817446/.mafix/cron-header "https://mafix.nl/api/cron/publish?workflows=review_auto_reply" -o /dev/null`
- `17 * * * *`: de contacts-job zoals hierboven.
- Eerst één keer `?dryRun=reviews` aanroepen nadat `CRON_SECRET` en de bestandsheader staan, en de uitkomst laten beoordelen.

### Telepizza-werkruimte: alleen voorstellen bij de livegang (ingesteld 19 december 2026)
- **Productiedata aangepast** (alleen deze werkruimte, `a81c4faa-…812e`, via een atomaire update met `version` +1):
  - `review.settings.ratingRules` staat voor 1–5 sterren op `{ enabled: true, mode: "approve" }`.
  - Auto Reply maakt dus alleen voorstellen in de review-cache; er wordt niets openbaar geplaatst.
  - Gevoelige onderwerpen worden in code altijd een voorstel, ongeacht de regels.
- **Oudere reviews nooit automatisch (codewijziging):**
  - Bij de eerste echte run legt Auto Reply eenmalig een startmoment vast als run-rij (`item_id = "__since__"`).
  - Reviews die vóór dat moment zijn geschreven, worden nooit behandeld en ook niet vastgelegd. De 151 oudere onbeantwoorde reviews blijven dus ongemoeid.
  - Een dry run gebruikt "nu" en slaat niets op. Hiervoor is een test toegevoegd.
- **Gescheiden van social en e-mail:** via een eigen cron job `?workflows=review_auto_reply`. De social- en e-mailjob gebruikt `?workflows=instagram_publish_scheduled,email_send_scheduled&housekeeping=1`.
- **Ongewijzigd:** maximaal 3 per run, de credit- en budgetcontrole van `metered`, en de bescherming tegen dubbele antwoorden.
- **Later, alleen na apart akkoord van de eigenaar, automatisch openbaar maken bij 4–5 sterren** (1–3 sterren en gevoelige reviews blijven een voorstel):
  - In de app: Reviews → regels per sterrenaantal, 4 en 5 sterren op "Direct plaatsen".
  - Of in SQL: `ratingRules` "4" en "5" op `mode: "publish"`, met `version` +1.
