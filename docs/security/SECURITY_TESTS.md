# Beveiligingstests

Laatste volledige run: 22 december 2026, branch `security/hardening`. Alles met verzonnen gegevens en nagebootste leveranciers.

| Controle | Geslaagd | Mislukt | Overgeslagen |
|---|---|---|---|
| `npm test` (alle tests) | 679 | 0 | 0 |
| waarvan nieuw in dit project | 48 | 0 | 0 |
| `npm run test:db` (echte PostgreSQL 16, lokaal) | 17 | 0 | 0 |

De 17 databasetests tellen niet mee in de 679.

| Andere controle | Resultaat |
|---|---|
| `npm run typecheck` | 0 fouten |
| `npm run lint` | 0 fouten, 21 waarschuwingen (vooral afbeeldingen en navigatie, al bekend) |
| `npm run build` | Geslaagd, met herkenbare testgeheimen |
| Geheimenscan bestanden | 898 bestanden, 0 gevonden |
| Geheimenscan geschiedenis | 271 commits, 0 gevonden |
| Geheimenscan browserbestanden | 307 bestanden, 0 gevonden |
| `npm audit` | 0 bekende kwetsbaarheden |
| Hersteltest | 57 tabellen en alle toegangsregels gelijk |
| Productiebuild lokaal met strikte browserregels | Openbare pagina's 200; API zonder login 401; cron zonder geheim 401; te grote aanvraag 413 |

## Waar staat wat
| Onderwerp | Bestand |
|---|---|
| Inloggen, tweestapsverificatie, limieten, beveiligingslog | `tests/auth-security.test.mjs` (15) |
| Klantscheiding, noodschakelaars, bestanden, AI-budget, webtekst, sleutels | `tests/security-hardening.test.mjs` (32) |
| Database: rechten, klant A en B, terugdraaien | `tests/db/authorization.dbtest.mjs` (17) |
| Elke route vraagt een sessie, SSRF | `tests/security-boundaries.test.mjs` |
| CSRF | `tests/same-origin.test.mjs` |
| Webhooks en berichten | `tests/inbox.test.mjs` |
| Gelijktijdig AI-gebruik | `tests/openai.test.mjs`, `tests/media-studio.test.mjs` |
| Agent alleen met bevestiging | `tests/agent-actions.test.mjs` |

## Niet getest
- Tweestapsverificatie met een echt Supabase-account en een echte telefoon.
- Pagina's achter de login met afgedwongen strikte browserregels in een productiebuild. In de ontwikkelversie: 34 pagina's zonder overtreding.
- CI op GitHub: de branch is nog niet gepusht.
- Echte koppelingen, e-mails, publicaties en AI-aanroepen. Dat mocht niet in dit project.
- PostgreSQL 17, de versie van productie.
- Uploads boven 10 MB.
- Er is geen penetratietest gedaan.

## Database lokaal testen
Alleen tegen een lokale testdatabase. Het script weigert andere adressen.
```bash
TEST_DATABASE_URL=postgres://gebruiker:wachtwoord@127.0.0.1:5432/postgres npm run test:db
```
