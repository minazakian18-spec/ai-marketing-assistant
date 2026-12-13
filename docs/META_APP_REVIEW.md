# Meta: Facebook-pagina's koppelen en App Review

Stand 10 december 2026. Dit document legt uit waarom het koppelen van een Facebook-pagina nog niet werkt, wat in Mafix is opgelost, en wat de eigenaar zelf bij Meta moet regelen. Mafix omzeilt de goedkeuring van Meta niet.

## 1. Waarom koppelen nu mislukt (diagnose)

Er spelen drie dingen. De eerste blokkeert iedereen, ook de eigenaar.

1. **De database-update voor Facebook staat nog niet op productie.** De migratie `supabase/migrations/20261209150000_facebook_page_provider.sql` voegt `facebook` toe aan de toegestane koppelingen. Zonder deze migratie weigert de database het opslaan (foutcode 23514). Mafix toont dan "Tijdelijk niet beschikbaar" (`error=setup`). Dit is de eerste blokkade en hij staat los van Meta.
2. **Meta geeft de machtigingen alleen aan mensen met een rol in de Meta-app.** Zolang de app geen *Advanced Access* heeft voor de pagina-machtigingen, kunnen alleen beheerders, ontwikkelaars en testers van de app ze geven. Advanced Access vraagt bedrijfsverificatie plus App Review. Een klant zonder rol komt terug zonder machtigingen.
3. **Het label was misleidend (opgelost).** Mafix toonde standaard "Wacht op goedkeuring van Meta", ook als er nog nooit een koppelpoging was gedaan.

## 2. Wat in Mafix is aangepast

De statussen zijn nu duidelijk en eerlijk. Ze staan in `src/lib/server/facebook-page.ts` en `src/components/account/facebook-page-card.tsx`.

| Situatie | Status in Mafix | Wat de gebruiker ziet |
|---|---|---|
| Nog nooit gekoppeld | Niet verbonden | Knop "Koppelen" |
| Login kwam terug zonder machtigingen en goedkeuring is niet bevestigd | Goedkeuring vereist | Uitleg dat Meta de machtigingen nog niet vrijgeeft (App Review). Er is niets gekoppeld. |
| Goedkeuring bevestigd, maar de persoon vinkte iets uit | Onvoldoende machtigingen | Welke machtigingen ontbreken, plus "Opnieuw verbinden" |
| Toegang verlopen | Toegang verlopen | "Opnieuw verbinden" |
| Meta vraagt opnieuw inloggen | Opnieuw verbinden | "Opnieuw verbinden" |
| Meer dan één pagina | Kies een pagina | Keuzelijst met pagina's waarop de persoon mag publiceren |
| Meta-app niet ingesteld of migratie ontbreekt | Tijdelijk niet beschikbaar | Geen foutmelding met technische details |
| Gekoppeld | Verbonden | Naam van de pagina |

- "Goedkeuring vereist" verschijnt alleen na een echte koppelpoging die zonder machtigingen terugkwam. Het is dus nooit een standaardstatus.
- `META_FACEBOOK_PAGES_APPROVED=1` zet de eigenaar pas als Meta de machtigingen echt heeft goedgekeurd. Daarna betekent een ontbrekende machtiging "Onvoldoende machtigingen".
- Instagram blijft werken zoals voorheen. De publicatie-stap geeft per platform een eigen resultaat. Als Instagram lukt en Facebook niet, staat de post niet als volledig gepubliceerd. Een tweede poging plaatst alleen nog op Facebook.
- Tokens en pagina-tokens komen nooit in de browser of in logs.

## 3. Welke machtigingen Mafix vraagt

**Facebook-pagina** (Facebook Login for Business, optioneel met `META_FACEBOOK_CONFIG_ID`):
- `pages_show_list`: welke pagina's de persoon beheert.
- `pages_read_engagement`: nodig voor publiceren; Meta stelt deze machtiging verplicht naast `pages_manage_posts`.
- `pages_manage_posts`: berichten en stories op de pagina plaatsen.
- Op de pagina zelf moet de persoon de taak "Content maken" (CREATE_CONTENT) hebben, dus de rol Beheerder of Redacteur.

**Instagram** (bestaat al):
- Via Facebook Login: `instagram_basic` en `instagram_content_publish` (plus de pagina-machtigingen hierboven).
- Via Instagram Login: `instagram_business_basic` en `instagram_business_content_publish`.
- Het Instagram-account moet zakelijk of creator zijn.

Mafix vraagt geen machtigingen voor advertenties, berichten lezen of statistieken van pagina's die het niet gebruikt.

**Social media-inzichten** (12 december 2026, `src/lib/server/social-insights.ts`, alleen lezen):
- Instagram: volgers en posts met likes en reacties. Meta vraagt hiervoor `instagram_basic` plus `pages_read_engagement` (de lijst met posts werkt ook met `pages_show_list`). Zonder `pages_read_engagement` toont Mafix de posts, maar geen volgersaantal. Voeg `pages_read_engagement` toe aan de Instagram-configuratie (META_INSTAGRAM_CONFIG_ID) voor het volgersaantal.
- Facebook-pagina: volgers en gepubliceerde posts met reacties, opmerkingen en delen (`pages_read_engagement`, pagina-token). Meta noemt bij de feed van een pagina ook `pages_read_user_content`; als Meta zonder die machtiging weigert, toont Mafix "Facebook gaf nu geen cijfers" in plaats van cijfers.
- Bereik per post: alleen met `instagram_manage_insights` (Facebook Login) of `instagram_business_manage_insights` (Instagram Login). Mafix leest bereik pas als die machtiging bij de koppeling is verleend. Vraag hem aan in App Review als je bereik wilt tonen; screencast: Social media > Instagram > "Bereik per post".
- `read_insights` (Page Insights) gebruikt Mafix niet.

## 4. Wat de eigenaar moet doen (volgorde)

1. **Migratie uitvoeren.** Voer `20261209150000_facebook_page_provider.sql` uit op productie. Mafix doet dat niet zelf.
2. **Eerst zelf testen met een rol in de app.** Voeg jezelf (en eventueel een testaccount) toe als beheerder of tester in de Meta-app. Koppel daarna een eigen pagina bij Integraties. Zonder App Review werkt dit voor rolhouders.
3. **Bedrijfsverificatie** in Meta Business Manager (Instellingen > Beveiligingscentrum). Daarvoor zijn KvK-gegevens en een domein of telefoonnummer nodig.
4. **App-instellingen invullen** (App-dashboard > Instellingen > Basis):
   - App-pictogram van 1024 × 1024 pixels.
   - Privacybeleid: `https://<jouw-domein>/privacy`.
   - Gebruiksvoorwaarden: `https://<jouw-domein>/voorwaarden`.
   - Instructies voor gegevensverwijdering: verwijs naar de privacypagina. Mafix heeft een verwijderverzoek-route (`/api/privacy/deletion`) die het verzoek vastlegt voor handmatige afhandeling door een beheerder.
   - Categorie: Zakelijk. Doel van de app: "Klanten" (je beheert pagina's van klanten).
5. **Geldige redirect-URI** bij Facebook Login for Business: `https://<APP_URL>/api/integrations/facebook/callback`.
6. **App Review aanvragen** voor `pages_show_list`, `pages_read_engagement` en `pages_manage_posts`.
   - Meta eist dat de app elke gevraagde machtiging de afgelopen 30 dagen minstens één keer heeft gebruikt. Doe daarom eerst stap 2.
   - Lever per machtiging een schermopname aan (zie hieronder).
7. **Na goedkeuring:** zet `META_FACEBOOK_PAGES_APPROVED=1` op de gebruikte Node-host na stagingvalidatie en releasegoedkeuring.

## 5. Schermopnames voor App Review

Meta beoordeelt per machtiging een video. Eisen:
- 1080p.
- De interface in het Engels (wissel de taal of zet ondertitels).
- Duidelijk laten zien waarom de machtiging nodig is.
- Geen echte klantgegevens.

Voorstel per opname:
- **Inloggen en pagina kiezen** (`pages_show_list`): Integraties > Facebook > Koppelen > Meta-login > pagina kiezen > status "Verbonden".
- **Publiceren** (`pages_manage_posts`, `pages_read_engagement`):
  1. Social media > nieuwe post.
  2. Kies Facebook als platform en Post of Story.
  3. Bekijk de preview.
  4. Keur goed > Nu publiceren > bevestigen.
  5. Laat daarna de post op de pagina zien.
- Gebruik een testpagina. Publiceer niets op pagina's van klanten.

Beschrijf in de aanvraag kort en eerlijk: "Business owners connect their own Facebook Page to schedule and publish posts and stories they created in Mafix. Mafix only publishes after the user confirms each post."

## 6. Tokens en verloop

- Mafix wisselt de korte login-token om voor een langlevende gebruikerstoken van ongeveer 60 dagen. De pagina-token die daarvan komt verloopt niet.
- Meta trekt de toegang tot gegevens in na 90 dagen zonder activiteit. Mafix toont dan "Toegang verlopen" of "Opnieuw verbinden". Opnieuw koppelen lost het op.
- De Graph-versie staat op `v25.0` (`META_GRAPH_VERSION`). Die versie is geldig tot juli 2028. Upgraden kan later met een test op een rolhouder-account.

## 7. Niet gedaan

Bewust niet gedaan, vanwege de opdracht en de regels van Meta:
- Geen omweg om zonder App Review toch pagina-machtigingen te krijgen.
- Er is niets gepubliceerd tijdens de ontwikkeling. Alle tests gebruiken een nagebootste Meta.
- Er is geen migratie op productie uitgevoerd.
