# Productieacties voor de eigenaar

Stand: 22 december 2026. **Niets op deze pagina is uitgevoerd.** Elke actie wacht op jouw akkoord.
Voer ze uit in de volgorde van [PRODUCTION_DEPLOYMENT_PLAN.md](PRODUCTION_DEPLOYMENT_PLAN.md).
Zet nooit een sleutel of wachtwoord in een chat, e-mail of document.

| Nr. | Actie | Waarom | Waar | Kosten | Uitval | Klaar als |
|---|---|---|---|---|---|---|
| PA-00 | Maak de GitHub-repository privé | De code staat nu openbaar. Iedereen kan de opbouw en open punten lezen. | GitHub → repository → Settings → General → Danger Zone → Change visibility → Private | Nee | Nee, maar controleer daarna of Hostinger nog automatisch bijwerkt | Uitgelogd geeft de repository een 404 en een nieuwe build in hPanel slaagt |
| PA-01 | Beperk de databaserechten | De browserrollen hebben meer rechten dan nodig | Supabase → SQL Editor → inhoud van `supabase/pending-approval/20261222090000_least_privilege.sql` | Nee | Nee verwacht | De controle hieronder geeft 0 rijen; inloggen en opslaan werken |
| PA-02 | Maak de noodschakelaars aan | Zonder deze tabel werkt alleen de noodstop via hPanel | Supabase → SQL Editor → `supabase/pending-approval/20261222091000_emergency_controls.sql` | Nee | Nee | Beheer → Noodschakelaars toont zeven schakelaars op "Aan" |
| PA-03 | Voer drie oudere migraties uit | Ze staan in de code, maar niet in productie. SEO-taken en de acties van de Agent werken daardoor niet volledig en één oude schrijfregel is nog actief | Supabase → SQL Editor, in deze volgorde: `202610160001_seo_tasks.sql`, `202610170001_agent_actions_projects.sql`, `202610230002_business_profiles_server_writes.sql` (map `supabase/migrations`) | Nee | Nee verwacht | Tabellen `seo_task_states` en `agent_actions` bestaan |
| PA-04 | Vervang de geheime Supabase-sleutel | Deze sleutel is eerder gedeeld en geeft toegang tot alle gegevens | Zie "Sleutels vervangen" | Nee | Kort: één nieuwe build | De oude sleutel is ingetrokken en Mafix werkt |
| PA-05 | Vervang de andere sleutels | Behandel eerder gedeelde sleutels als bekend bij anderen | Zie "Sleutels vervangen" | Nee | Kort per sleutel | Checklist helemaal afgevinkt |
| PA-06 | Zet tweestapsverificatie aan voor je beheerdersaccount | Zonder tweede stap blijft Beheer gesloten na de update | Mafix → Instellingen → Beveiliging en privacy → Tweestapsverificatie | Nee | Beheer werkt pas na deze stap | Beheer opent na je code van 6 cijfers |
| PA-07 | Zet de beveiligingsupdate live | De verbeteringen staan nu alleen in een aparte branch | GitHub: `security/hardening` samenvoegen met `main` | Nee | Ongeveer 2 tot 6 minuten build | Controlelijst in het deploymentplan is groen |
| PA-08 | Zet de inloginstellingen goed | Verkeerde Site URL en zwakke wachtwoordregels | Supabase → Authentication, zie hieronder | Nee | Nee | Herstelmail verwijst naar mafix.nl |
| PA-09 | Regel back-ups | Op het gratis plan zijn er geen automatische back-ups | Zie [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) | Gratis met handwerk, of Supabase Pro (ongeveer $25 per maand) | Nee | Er is een back-up en de hersteltest is geslaagd |
| PA-10 | Bepaal het echte bezoekersadres | Anders kan iemand limieten per IP-adres omzeilen met een nagemaakte header | hPanel → Node.js → omgevingsvariabelen → `TRUSTED_PROXY_HOPS` | Nee | Eén nieuwe build | Zie "TRUSTED_PROXY_HOPS" |
| PA-11 | Zet de strikte browserregels aan | Nu worden overtredingen alleen gemeld, niet geblokkeerd | hPanel → omgevingsvariabele `CSP_MODE=enforce` | Nee | Eén nieuwe build | Minstens 7 dagen zonder echte `csp_report`-regels in het log |
| PA-12 | Geplande taken aanzetten | Nodig voor ingepland publiceren. **Pas na apart akkoord** | [CRON_ACTIVATION.md](CRON_ACTIVATION.md) | Nee | Nee | Proefrun geeft het verwachte antwoord |
| PA-13 | Bescherm GitHub | Een overgenomen account kan code live zetten | GitHub → Settings → Password and authentication (2FA). Repository → Settings → Code security en Rules | 2FA gratis. Regels voor een privérepository kunnen een betaald plan vragen; controleer de prijs eerst | Nee | 2FA staat aan; `main` vraagt een geslaagde CI |
| PA-14 | Zet 2FA aan bij alle leveranciers | Een account bij Hostinger of Supabase geeft toegang tot alles | Accountinstellingen van Hostinger, Supabase, Google, Meta, OpenAI en Resend | Nee | Nee | Overal is een tweede stap nodig |
| PA-15 | Stel bij OpenAI een maandlimiet in | Tweede rem naast het budget in Mafix | OpenAI Platform → Settings → Limits | Nee | Nee | Limiet en waarschuwing zichtbaar |
| PA-16 | Ruim het oude domein op | Oude terugkeeradressen zijn niet meer nodig | Google Cloud → Google Auth Platform → Clients, en Supabase → URL Configuration. Pas 30 dagen na de overstap | Nee | Nee | Alle koppelingen werken met alleen mafix.nl |
| PA-17 | Laat privacy en contracten controleren | Techniek alleen is niet genoeg voor de AVG | Jurist of privacyadviseur, zie [PRIVACY.md](PRIVACY.md) | Ja, vraag een offerte | Nee | Schriftelijk akkoord op de punten in PRIVACY.md |
| PA-18 | Zet bewaking op de website | Nu merkt niemand automatisch dat Mafix offline is | Een uptime-dienst naar keuze op `https://mafix.nl/login` | Er zijn gratis plannen | Nee | Je ontvangt een testmelding |

## PA-01: controle na uitvoeren
```sql
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated')
  and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE')
  and table_name <> 'notification_preferences';
```
Verwacht: 0 rijen. Rechten per kolom (naam en foto in je profiel, melding gelezen) staan niet in deze lijst.
Test daarna: inloggen, profielfoto wijzigen, melding openen, meldingsvoorkeur opslaan, een bedrijfsgegeven opslaan.
Terugdraaien: `supabase/pending-approval/rollback/20261222090000_least_privilege.sql`.

## PA-02: controle na uitvoeren
`select count(*) from public.emergency_controls;` geeft 0. Terugdraaien: het bestand met dezelfde naam in `rollback/`.
De functie `purge_technical_records()` wordt niet ingepland. Dat is een apart besluit.

## Sleutels vervangen (PA-04 en PA-05)
Werkwijze per sleutel: nieuwe maken → in hPanel vervangen → nieuwe build → testen → oude intrekken → aankruisen.
Trek de oude sleutel **niet** eerst in. Dan valt Mafix uit.

- [ ] **Supabase secret/service_role** — Supabase → Project Settings → API Keys. Variabele `SUPABASE_SERVICE_ROLE_KEY`. Test: inloggen en opslaan.
- [ ] **Persoonlijk Supabase-token** — Supabase → Account → Access Tokens. Trek tokens in die je niet meer gebruikt.
- [ ] **OpenAI** — `OPENAI_API_KEY`. Test: één AI-tekst maken.
- [ ] **Google client secret** — Google Cloud → Clients. Variabele `GOOGLE_CLIENT_SECRET`. Pas hem ook aan bij Supabase → Authentication → Google als daar dezelfde client staat.
- [ ] **Meta app secret** — Meta for Developers → App settings → Basic. Variabele `META_CLIENT_SECRET`. Tijdens de wissel kunnen webhooks kort worden geweigerd; Meta probeert het later opnieuw.
- [ ] **Meta verify token** — nieuwe willekeurige tekst in hPanel en in de webhookinstellingen van Meta.
- [ ] **E-mail (Resend)** — alleen als `EMAIL_API_KEY` is ingesteld.
- [ ] **Versleutelingssleutel** — als laatste, met de stappen hieronder.

### OAUTH_ENCRYPTION_KEY vervangen
Deze sleutel versleutelt de tokens van klanten en beveiligt afmeldlinks. Sla geen stap over.
1. Zet de **huidige** waarde ook in `NEWSLETTER_HMAC_KEY` (blijvend) en in `OAUTH_ENCRYPTION_KEY_PREVIOUS` (tijdelijk).
2. Maak een nieuwe sleutel op je eigen computer: `openssl rand -base64 32`. Zet die in `OAUTH_ENCRYPTION_KEY`.
3. Start een nieuwe build en controleer één koppeling.
4. Draai `scripts/reencrypt-credentials.mjs` op een veilige computer. Zonder `--apply` is het een proefrun.
5. Draai het met `--apply`. Verwacht: `unreadable` is 0.
6. Verwijder `OAUTH_ENCRYPTION_KEY_PREVIOUS` en start een nieuwe build.
7. Bewaar de nieuwe sleutel in een wachtwoordkluis, los van de databaseback-up.

Terugdraaien kan tot en met stap 5: wissel de twee waarden om.

## PA-06: tweestapsverificatie voor de beheerder
Ben je je telefoon kwijt? Verwijder dan de factor in Supabase → Authentication → Users → je account. Stel hem daarna meteen opnieuw in.
Bewaar de sleutel die Mafix onder de QR-code toont in een wachtwoordkluis. Dan heb je een reserve.

## PA-08: inloginstellingen in Supabase
- URL Configuration: Site URL `https://mafix.nl`; terugkeeradressen alleen `https://mafix.nl/**` en tijdelijk het oude domein. `http://localhost:3000/**` is niet nodig in productie.
- Sign In / Providers → Email: minimale lengte 12, en recente aanmelding verplicht bij wachtwoord wijzigen.
- Multi-Factor: TOTP aan.
- Bescherming tegen gelekte wachtwoorden: alleen op Supabase Pro. Gratis alternatief: `PASSWORD_BREACH_CHECK=on` in hPanel. Mafix stuurt dan 5 tekens van een hash naar een externe dienst. Vermeld dat in de privacyverklaring.
- Wil je geen open registratie? Zet `MAVIX_SIGNUP=closed`. Nieuwe accounts wachten nu al op jouw goedkeuring.

## TRUSTED_PROXY_HOPS (PA-10)
1. Vraag Hostinger-support: "Welke waarde krijgt `X-Forwarded-For` bij mijn Node.js-app, en vervangt jullie proxy een header die de bezoeker zelf meestuurt?"
2. Vervangt de proxy de header: laat de variabele leeg. Vult de proxy hem aan: gebruik het aantal adressen dat jullie eigen proxy's toevoegen, meestal `1`.
3. Limieten per account en voor alle bezoekers samen werken ook zonder deze stap.
