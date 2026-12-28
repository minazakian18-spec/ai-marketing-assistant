# Google OAuth-verificatie (13 december 2026)

Controle van Mafix voor de verificatie van de Google OAuth-app. Bronnen (officiële Google-pagina's, gelezen op 13 december 2026): Verification requirements (support.google.com/cloud/answer/13464321), Restricted scopes (13464325), Demo video (13804565), Google API Services User Data Policy, OAuth 2.0 "Refresh token expiration" (developers.google.com/identity/protocols/oauth2#expiration).

> **Bijgewerkt 28 december 2026:** Google Ads (`adwords`) en Google Analytics (`analytics.readonly`) doen niet mee aan de eerste aanvraag. Ze staan uit met `GOOGLE_EXTRAS = false` in `src/lib/google-extras.ts`: verborgen in de app, niet te koppelen en niet op de privacypagina's. Vraag in Google Cloud alleen de overige toestemmingen aan en sla stap 8 en 9 van de demovideo over. Trek vóór de opname oude toegang in via myaccount.google.com/permissions, anders kan het toestemmingsscherm eerder gegeven toestemmingen meenemen. Terugzetten: de waarde op `true` zetten en beide toestemmingen apart bij Google aanvragen.

## 1. Welke toestemmingen Mafix vraagt

| Toestemming | Waar | Waarvoor | Restricted? |
|---|---|---|---|
| `openid`, `email` | Koppel Google, Ads, Analytics | Account-ID en geverifieerd e-mailadres van het gekoppelde account | Nee |
| `openid`, `email`, `profile` | Inloggen met Google (Supabase Auth) | Inloggen met naam en e-mailadres | Nee |
| `business.manage` | Koppel Google | Reviews lezen en jouw antwoorden plaatsen | Nee |
| `calendar.events` | Koppel Google | Marketingplanning in je agenda | Nee |
| `webmasters.readonly` | Koppel Google | Zoekcijfers van je website (alleen lezen) | Nee |
| `gmail.send` | Koppel Google | E-mail versturen vanaf je eigen adres (Mafix leest geen e-mail) | Nee |
| `analytics.readonly` | Google Analytics koppelen (los) | Bezoekerscijfers (alleen lezen) | Nee |
| `adwords` | Google Ads koppelen (los) | Campagnes en resultaten tonen; Mafix leest alleen (`googleAds:search`), wijzigt niets | Nee |

- Geen enkele toestemming staat op Googles lijst van restricted scopes. Een jaarlijkse beveiligingsaudit (CASA) is volgens Google alleen voor restricted scopes, dus niet nodig.
- `gmail.readonly` wordt **niet** gevraagd. `src/lib/server/inbox.ts` noemt hem alleen voor een Gmail-leesfunctie die uit staat (`GMAIL_READING = false`). Zet die functie niet aan zonder nieuwe verificatie: dan wordt het een restricted scope met CASA.
- Of een scope "sensitive" of "non-sensitive" is, toont de Google Cloud Console bij het toevoegen. Verwacht: de meeste zijn sensitive, dus verificatie met demovideo is nodig.

## 2. Wat in deze stap is aangepast

- **Minder toestemmingen:** "Koppel Google" vraagt niet langer `profile`. Mafix gebruikt alleen het account-ID en het e-mailadres (`src/lib/server/google-account.ts`).
- **Privacybeleid compleet:** `analytics.readonly` en `adwords` stonden niet in het privacybeleid, terwijl Mafix ze wel vraagt. Ze zijn nu toegevoegd aan `/privacy` en `/en/privacy`. Beide pagina's hebben de Limited Use-verklaring (Google API Services User Data Policy).
- **Test:** `tests/google-oauth.test.mjs` controleert dat elke gevraagde scope op beide privacypagina's staat. Hij controleert ook dat er geen restricted Gmail-scope gevraagd wordt, en dat `invalid_grant` leidt tot "opnieuw koppelen".

## 3. Koppelen en tokens vernieuwen (al in orde)

- **Veilig koppelen:** OAuth met PKCE en `state` (cookie plus `oauth_states`), `access_type=offline` en `include_granted_scopes=true`.
- **Toestemmingsscherm alleen als het moet:** het scherm verschijnt alleen als Mafix nog geen refresh token heeft, of als de koppeling opnieuw moet. Anders kiest de gebruiker alleen een account, zonder het toestemmingsscherm opnieuw te zien.
- **Opslag:** tokens staan versleuteld in `integration_connections`, per dienst met een eigen sleutelcontext. Het access token wordt vernieuwd als het binnen 60 seconden verloopt.
- **Gelijktijdig vernieuwen gaat goed:** schrijven gebeurt alleen als de rij niet intussen is gewijzigd. Als dat wel zo is, probeert Mafix het één keer opnieuw.
- **`invalid_grant`** (ingetrokken of verlopen toestemming) → status `reconnect_required` met de melding "Koppel opnieuw". Netwerk-, configuratie- en limietfouten verbreken de koppeling nooit.
- **Toestemming ingetrokken bij vernieuwen** → `permission_missing`.
- **Ontkoppelen** trekt de toestemming in bij Google (`oauth2.googleapis.com/revoke`) en wist alle Google-rijen.

## 4. Wat de eigenaar moet doen in Google Cloud Console

1. **Publicatiestatus op "In production".** In de status "Testing" verlopen refresh tokens na 7 dagen. Koppelingen vallen dan elke week weg.
2. **Gegevens van het toestemmingsscherm (Branding):**
   - App-naam "Mafix" en logo.
   - Supportmail.
   - Homepage `https://<domein>/`.
   - Privacybeleid `https://<domein>/privacy`. Deze link moet precies dezelfde zijn als op de homepage; de footer linkt al naar `/privacy`.
   - Voorwaarden `https://<domein>/voorwaarden`.
3. **Geautoriseerde domeinen:** voeg het domein toe en verifieer het in Google Search Console, als eigenaar of editor van het project.
4. **Scopes (Data access):** voeg precies de scopes uit tabel 1 toe, niet meer. Geef per scope een korte uitleg; de teksten uit de kolom "Waarvoor" zijn bruikbaar.
5. **Redirect-URI's van de OAuth-client:**
   - `https://<APP_URL>/api/integrations/google/callback`
   - `https://<APP_URL>/api/integrations/google_ads/callback`
   - `https://<APP_URL>/api/integrations/google_analytics/callback`
   - De callback van Supabase Auth, als inloggen met Google via dezelfde client loopt.
6. **Contactgegevens van het project** actueel houden; Google mailt daarheen.
7. **Verificatie indienen** en de demovideo (zie hieronder) sturen als antwoord op de mail van het verificatieteam.

## 5. Demovideo: wat erin moet

Google vraagt: hetzelfde app (naam en branding), de hele OAuth-flow, het volledige toestemmingsscherm met de exacte scopes in het **Engels**, en per scope de functie die hem gebruikt. Gesproken uitleg wordt aangeraden. Volgorde:

1. **Homepage:** open `https://<domein>/` en laat zien wat Mafix is. Scroll naar de footer en klik op het privacybeleid. Laat de sectie over Google-gegevens zien, met de tabel en de Limited Use-verklaring.
2. **Inloggen:** log in en ga naar Integraties.
3. **Toestemmingsscherm:** zet eerst de taal van het Google-scherm op English (linksonder). Klik op "Koppel Google". Laat het volledige toestemmingsscherm zien, met de app-naam Mafix en alle gevraagde toestemmingen, en geef toestemming.
4. **`business.manage`:** open Reviews. De reviews van het bedrijfsprofiel laden. Schrijf een antwoord, keur het goed en plaats het. Laat het antwoord daarna zien in Google Maps of het Bedrijfsprofiel.
5. **`calendar.events`:** open Contentkalender, plan een post in en laat de afspraak zien in Google Agenda.
6. **`webmasters.readonly`:** open SEO Intelligence en laat de klikken, vertoningen en zoekwoorden zien. Benoem dat Mafix alleen leest.
7. **`gmail.send`:** verstuur een e-mail of inbox-antwoord vanaf het eigen adres en laat zien dat hij aankomt. Benoem dat Mafix geen e-mail leest.
8. **`analytics.readonly`:** koppel Google Analytics (toestemmingsscherm, in het Engels) en laat de bezoekerscijfers bij Inzichten zien.
9. **`adwords`:** koppel Google Ads (toestemmingsscherm, in het Engels) en laat de campagnes en resultaten zien bij Google Ads. Benoem dat Mafix niets wijzigt.
10. **Ontkoppelen:** klik bij Integraties op ontkoppelen en laat zien dat de toegang weg is. Laat eventueel ook myaccount.google.com/permissions zien.

Gebruik een testbedrijf of je eigen bedrijf. Laat geen gegevens van klanten zien die daar geen toestemming voor gaven.

## 6. Nog open

- **Niet live getest:** de flow met een echt Google-account is niet getest in deze controle. Er zijn geen inloggegevens gebruikt.
- **Te controleren in de console:** of de app nu op "Testing" of "In production" staat.
- **Gebruiksregels:** Google Ads vraagt naast OAuth ook een goedgekeurd developer token (`GOOGLE_ADS_DEVELOPER_TOKEN`). Ook gelden er toegangsregels voor de Business Profile API. Dat zijn aparte aanvragen naast de OAuth-verificatie.
