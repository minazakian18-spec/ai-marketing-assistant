# Beveiligingsregister

Stand: 22 december 2026, branch `security/hardening`. **VERIFIED betekent: getest of gemeten in de branch.** Onderdelen met een productieactie werken pas in productie na die actie.

| Status | Aantal |
|---|---|
| VERIFIED | 35 |
| IMPLEMENTED — NOT YET VERIFIED | 3 |
| PARTIALLY IMPLEMENTED | 8 |
| PENDING | 7 |
| BLOCKED | 8 |
| NOT APPLICABLE WITH JUSTIFICATION | 1 |
| Totaal | 62 |

| ID | Categorie | Eis | Stand in productie | Verbetering | Prioriteit | Status | Verificatie | Bewijs | Restrisico | Productieactie | Onderdeel |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SEC-01 | Geheimen | Geen geheimen in code, geschiedenis of browserbestanden | Schoon | Scanner en CI | P0 | VERIFIED | Scan | Bestanden, 271 commits en build: 0 gevonden | Scanner kent niet elk formaat | — | scripts/secret-scan |
| SEC-02 | Geheimen | Controle van instellingen bij het starten | Ontbrak | `env.ts`, stopt bij geheim in openbare variabele | P0 | VERIFIED | Test | tests/security-hardening | Meldt namen, geen juistheid | PA-07 | lib/server/env |
| SEC-03 | Geheimen | Eerder gedeelde sleutels vervangen | Niet bevestigd | Draaiboek per sleutel | P0 | BLOCKED | Eigenaar | PRODUCTION_ACTIONS | **Kritiek** tot vervanging | PA-04, PA-05 | Eigenaar |
| SEC-04 | Geheimen | Versleutelingssleutel vervangbaar zonder verlies | Niet mogelijk | Vorige sleutel en omzetscript | P1 | VERIFIED | Test | tests/security-hardening | Script niet op productie gedraaid | PA-05 | lib/server/crypto |
| SEC-05 | Geheimen | Broncode niet openbaar | Repository is openbaar | Privé maken | P0 | BLOCKED | GitHub-API | `visibility: public`, 22-12-2026 | Aanvaller leest opbouw en open punten | PA-00 | GitHub |
| DB-01 | Database | RLS op alle tabellen | Aan | — | P0 | VERIFIED | Productiecatalogus, databasetest | tests/db/authorization | — | — | Supabase |
| DB-02 | Database | Minimale rechten voor browserrollen | Te ruim, ook TRUNCATE | Migratie met intrekken | P0 | PARTIALLY IMPLEMENTED | Databasetest | tests/db/authorization; niet in productie | Hoog tot uitvoering | PA-01 | pending-approval |
| DB-03 | Database | Oude schrijfregel op bedrijfsgegevens weg | Nog actief | Migratie | P0 | PARTIALLY IMPLEMENTED | Databasetest | tests/db/authorization; niet in productie | Eigenaar omzeilt servercontroles voor eigen gegevens | PA-01, PA-03 | migrations |
| DB-04 | Database | Interne velden niet leesbaar voor klanten | `admin_note` en prijs leesbaar | Rechten per kolom | P0 | PARTIALLY IMPLEMENTED | Databasetest | tests/db/authorization; niet in productie | Klant leest interne notitie over zichzelf | PA-01 | pending-approval |
| DB-05 | Database | Functies met hoge rechten niet aanroepbaar | In orde, op `member_role` na (bewust) | Leeg zoekpad | P0 | PARTIALLY IMPLEMENTED | Databasetest, Supabase-advies | tests/db/authorization | `member_role` geeft alleen de eigen rol | PA-01 | pending-approval |
| DB-06 | Database | Bestanden privé | Privébucket, geen openbare regels | — | P0 | VERIFIED | Productiecatalogus | Gelezen 21-12-2026 | — | — | Supabase Storage |
| DB-07 | Database | Alle migraties toegepast | Drie ontbreken | Volgorde beschreven | P0 | BLOCKED | Productiecatalogus | Gelezen 21-12-2026 | Functies werken deels niet | PA-03 | Supabase |
| TEN-01 | Klantscheiding | Werkruimte komt uit de sessie | Aanwezig | — | P0 | VERIFIED | Test, code-inventaris | 540 databasevragen doorgelopen; matrix met 8 soorten bezoekers op 4 routes | Nieuwe code moet dit volgen | — | lib/server/access |
| TEN-02 | Klantscheiding | Database scheidt klanten zelf ook | Aanwezig | Tests A/B, verwijderd lid, wachtend | P0 | VERIFIED | Databasetest | tests/db/authorization | PostgreSQL 16 lokaal, 17 in productie | — | RLS |
| TEN-03 | Klantscheiding | Caches per werkruimte | Aanwezig op de server; browserkopie bleef staan | Browserkopie wissen | P0 | VERIFIED | Test | tests/security-hardening | — | PA-07 | connections-client |
| AUT-01 | Inloggen | Bescherming tegen raden | Limieten | Per account, adres en totaal | P0 | VERIFIED | Test | tests/auth-security | Adreslimiet te omzeilen tot PA-10 | PA-07, PA-10 | auth-limit |
| AUT-02 | Inloggen | Wachtwoordregels | Lengte 12 | Geen voorspelbare woorden | P0 | VERIFIED | Test | tests/auth-security | Geen lijst met gelekte wachtwoorden | PA-08 | password-policy |
| AUT-03 | Inloggen | Gelekte wachtwoorden weigeren | Uit | Optionele controle gebouwd | P1 | PENDING | Supabase-advies | Waarschuwing staat open | Middel | PA-08 | Supabase |
| AUT-04 | Inloggen | Tweestapsverificatie, verplicht voor Mafix-beheer | Ontbrak | TOTP op elke route | P0 | VERIFIED | Test | tests/auth-security | Niet met een echt account getest | PA-06, PA-07 | account/mfa |
| AUT-05 | Inloggen | Opnieuw inloggen bij gevoelige acties | Ontbrak | 15 of 60 minuten | P0 | VERIFIED | Test | tests/auth-security | — | PA-07 | session-assurance |
| AUT-06 | Inloggen | Maximale sessieduur | Geen | — | P2 | PENDING | Documentatie | Vereist betaald Supabase-plan | Middel; verzacht door AUT-05 | PA-09 | Supabase |
| AUT-07 | Inloggen | Google en registratie omzeilen de goedkeuring niet | Aanwezig | — | P0 | VERIFIED | Test | tests/private-beta | Registratie staat open, zonder toegang | PA-08 | access_status |
| AUT-08 | Inloggen | Veilige uitnodigingen | Aanwezig | Limiet en recente login | P0 | VERIFIED | Test, databasetest | tests/db/authorization; tests/auth-security | Token staat in de link; eenmalig en per e-mailadres | PA-07 | team |
| ROL-01 | Rollen | Elke route controleert de rol | Aanwezig | — | P0 | VERIFIED | Test op sessie, rol nagelezen | tests/security-boundaries; tests/auth-security | — | — | api |
| ROL-02 | Rollen | Lid verwijderen, toegang stopt direct | Ontbrak | Nieuwe route en scherm | P0 | VERIFIED | Test | tests/auth-security | — | PA-07 | team/members |
| ROL-03 | Rollen | Beheeracties vastgelegd | Meestal | Logregels toegevoegd | P1 | PARTIALLY IMPLEMENTED | Nagelezen | Demo-planning zonder auditregel | Laag | — | admin |
| WEB-01 | Backend | Invoer gecontroleerd en begrensd | Schema's aanwezig | Limiet op grootte | P1 | VERIFIED | Test, meting | tests/security-hardening; 70 kB geeft 413 | — | PA-07 | proxy |
| WEB-02 | Backend | Verzoeken van andere sites geweigerd (CSRF) | Aanwezig | — | P1 | VERIFIED | Test | tests/same-origin | — | — | origin |
| WEB-03 | Backend | Tekst van buiten legt de server niet stil | **Kwetsbaar:** e-mail, webpagina's, robots.txt | Lineaire verwerking en harde stop | P0 | VERIFIED | Test, meting | tests/security-hardening; eerst meer dan 60 s, nu binnen de limiet | Analyse blokkeert hooguit 1 s per pagina | PA-07 | strip-tags, time-limit |
| WEB-04 | Backend | Geen verzoeken naar interne adressen (SSRF) | Aanwezig | — | P1 | VERIFIED | Test | tests/security-boundaries, seo | — | — | safe-fetch |
| WEB-05 | Browser | Beveiligingsheaders | Grotendeels | COOP en basis-CSP erbij | P1 | VERIFIED | Meting | Productiebuild lokaal; HSTS live gemeten | — | PA-07 | next.config |
| WEB-06 | Browser | Strikte scriptregels (CSP) | Ontbrak | Klaar, meldt alleen | P1 | PARTIALLY IMPLEMENTED | Browsertest | 34 pagina's zonder overtreding | Middel tot afdwingen | PA-11 | csp |
| INT-01 | Koppelingen | OAuth met state, PKCE en eigen werkruimte | Aanwezig | — | P0 | VERIFIED | Test | tests/google-*, gmail-backend, security-boundaries | — | — | *-oauth |
| INT-02 | Koppelingen | Tokens versleuteld | Aanwezig | Zie SEC-04 | P0 | VERIFIED | Test | tests/security-hardening | — | — | crypto |
| INT-03 | Koppelingen | Toestemming intrekken bij ontkoppelen | Alleen lokaal verwijderd | Intrekken bij Google | P1 | VERIFIED | Test | tests/security-hardening | Meta: klant verwijdert de app zelf | PA-07 | google-account |
| INT-04 | Koppelingen | Webhooks met handtekening en zonder dubbele verwerking | Aanwezig | — | P0 | VERIFIED | Test | tests/inbox, publishing | — | — | webhooks |
| INT-05 | Koppelingen | Oud domein uit terugkeeradressen | Staat er nog in | Plan | P2 | PENDING | Eigenaar | — | Laag | PA-16 | Google, Supabase |
| REV-01 | Reviews | Alle sterren alleen op goedkeuring | Zo ingesteld | Test bewaakt dit | P0 | VERIFIED | Test, productie gelezen | tests/security-hardening; 19-12-2026 | — | — | automation |
| AI-01 | AI | Instructies gescheiden van gegevens | Aanwezig | — | P1 | IMPLEMENTED — NOT YET VERIFIED | Nagelezen | ai.ts, agent | Een model blijft te misleiden; daarom bevestiging door mens | — | ai |
| AI-02 | AI | Agent voert niets uit zonder bevestiging | Aanwezig | — | P0 | VERIFIED | Test | tests/agent-actions | — | — | agent |
| AI-03 | AI-kosten | Limieten en gelijktijdige reservering | Maandlimiet | Daglimiet en meldingen | P0 | VERIFIED | Test | tests/security-hardening; tests/openai (gelijktijdig) | Limiet bij OpenAI niet bevestigd | PA-15 | ai-usage |
| EMR-01 | Noodstop | Onderdelen uitzetten, met logregel | Ontbrak | Beheer en variabele | P0 | VERIFIED | Test | tests/auth-security | Beheer pas na PA-02 | PA-02, PA-07 | emergency |
| RL-01 | Limieten | Limieten met juiste bezoekersadres | Eerste adres in header | Instelbaar | P1 | BLOCKED | Hostinger | Waarde onbekend | Middel | PA-10 | client-ip |
| FIL-01 | Bestanden | Echt bestandstype controleren | Alleen opgegeven type | Inhoud en SVG | P1 | VERIFIED | Test | tests/security-hardening | Geen virusscanner | PA-07 | file-check |
| FIL-02 | Bestanden | Grenzen aan import en veilige export | Gedeeltelijk | Rijen, kolommen, uitgepakte grootte, formules | P1 | VERIFIED | Test | tests/security-hardening | — | PA-07 | contact-import |
| FIL-03 | Bestanden | Upload tot 50 MB zoals beloofd | Boven 10 MB waarschijnlijk stuk | Vastgelegd | P2 | PENDING | Documentatie Next.js | Niet live getest | Geen veiligheidsrisico | — | library |
| JOB-01 | Taken | Geheim, slot en controle bij uitvoeren | Geheim | Minimaal 32 tekens, één start per 4 minuten | P1 | VERIFIED | Test | tests/security-hardening | Taken zijn uit | PA-12 | cron |
| HOS-01 | Hosting | TLS 1.2 of hoger | In orde | — | P1 | VERIFIED | Meting | 1.0 en 1.1 geweigerd | — | — | Hostinger |
| HOS-02 | Hosting | Webfirewall en DDoS-bescherming bevestigd | Onbekend | Vraag aan Hostinger | P2 | BLOCKED | Hostinger | — | Middel | PA-10 | Hostinger |
| SUP-01 | Codebeheer | Automatische controles bij elke wijziging | Ontbraken | CI, Dependabot, checklist | P1 | IMPLEMENTED — NOT YET VERIFIED | Bestand geldig | CI is nog nooit gedraaid | Middel tot eerste geslaagde run | PA-07, PA-13 | GitHub |
| SUP-02 | Codebeheer | Geen bekende kwetsbare pakketten | 0 | — | P1 | VERIFIED | npm audit | 0 gevonden | Verandert dagelijks | — | npm |
| SUP-03 | Codebeheer | 2FA en beschermde `main` | Niet bevestigd | Stappen beschreven | P0 | BLOCKED | Eigenaar | — | Hoog | PA-13, PA-14 | GitHub |
| LOG-01 | Logboek | Login, weigering en limieten herleidbaar | Alleen een code | Beveiligingslog zonder persoonsgegevens | P1 | VERIFIED | Test | tests/auth-security | — | PA-07 | security-log |
| LOG-02 | Logboek | Alarmen en apart opgeslagen logs | Ontbreekt | Keuze voor eigenaar | P1 | PENDING | — | — | Hoog bij groei: misbruik wordt laat gezien | PA-18 | Eigenaar |
| BCK-01 | Back-up | Automatische back-up van de database | Geen | Plan | P0 | BLOCKED | Supabase-plan | Gratis plan | **Kritiek:** gegevens kunnen definitief weg zijn | PA-09 | Supabase |
| BCK-02 | Back-up | Back-up van bestanden | Geen | Plan | P0 | BLOCKED | Documentatie | — | Hoog | PA-09 | Storage |
| BCK-03 | Back-up | Herstel getest | Nooit | Lokale proef | P1 | PARTIALLY IMPLEMENTED | Hersteltest | 57 tabellen gelijk, synthetisch | Echte back-up niet getest | PA-09 | PostgreSQL |
| PRV-01 | Privacy | Inzage, export, verwijderen | Deels | Export uitgebreid | P1 | PARTIALLY IMPLEMENTED | Test | tests/security-hardening | Verwijderen is handwerk | PA-17 | privacy |
| PRV-02 | Privacy | Bewaartermijnen | Niet vastgesteld | Voorstel | P1 | PENDING | — | PRIVACY.md | Middel | PA-17 | Eigenaar |
| PRV-03 | Privacy | Reviewkopie weg na ontkoppelen | Blijft staan, tekst zegt iets anders | Besluit nodig | P1 | PENDING | Nagelezen | PRIVACY.md | Middel | PA-17 | review-cache |
| BIL-01 | Betalen | Veilige betaling | Stripe staat uit | Niet geactiveerd | P2 | NOT APPLICABLE WITH JUSTIFICATION | — | Geen betalingen. Bij start: betaalpagina van Stripe, prijs op de server, getekende webhook, dubbele events weigeren (al in code) | — | — | billing |
| INC-01 | Incidenten | Draaiboeken | Ontbraken | 14 draaiboeken | P1 | IMPLEMENTED — NOT YET VERIFIED | Document | INCIDENT_RESPONSE | Nog niet geoefend | — | Eigenaar |
