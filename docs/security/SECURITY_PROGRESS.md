# Voortgang en overdracht

Stand: 22 december 2026. Branch `security/hardening`, vanaf `ffcc8b3`. Niet samengevoegd met `main` en niet live.

| Fase | Gedaan | Nog open |
|---|---|---|
| 0 Start | Beginmeting, plan, register | — |
| 1 Geheimen | Startcontrole, scanner, sleutelwissel zonder verlies | Vervangen door eigenaar (PA-04, PA-05), repository privé (PA-00) |
| 2 Database | Migraties, terugdraaien en 17 tests | Uitvoeren (PA-01, PA-02, PA-03) |
| 3 Klantscheiding | 540 databasevragen nagelopen, matrix met 8 soorten bezoekers | — |
| 4 Inloggen | Tweestapsverificatie, recente login, limieten, wachtwoordregels | Test met echt account (PA-06), sessieduur |
| 5 Beheer | Verplichte tweede stap, logregels | Auditregel bij demo-planning |
| 6 Backend | Grootte, time-outs, **serverstilstand door tekst van buiten opgelost** | — |
| 7 Browser | Headers, strikte regels in meldstand, browserkopie wissen | Afdwingen (PA-11), cookienaam met `__Host-` |
| 8 Google | Intrekken bij ontkoppelen, auditregel | Oud domein (PA-16) |
| 9 Meta | Noodstop die berichten niet verliest | — |
| 10 en 11 AI | Daglimiet, meldingen, noodstop | Limiet bij OpenAI (PA-15) |
| 12 Limieten | Per account, adres en totaal | Bezoekersadres (PA-10) |
| 13 Bestanden | Echt type, SVG, importgrenzen, veilige export | Virusscan, uploads boven 10 MB |
| 14 Taken | Lang geheim, slot, stappenplan | Niet geactiveerd, zoals gevraagd |
| 15 Hosting | Verdeling van taken, TLS gemeten | WAF bevestigen |
| 16 en 17 Codebeheer | CI, Dependabot, instellingen Claude Code | Eerste CI-run, branchregels (PA-13) |
| 18 Logboek | Beveiligingslog zonder persoonsgegevens | Alarmen, apart logsysteem |
| 19 Back-up | Plan en lokale hersteltest | Echte back-up (PA-09) |
| 20 Privacy | Overzicht, ruimere export | Termijnen, reviewkopie, jurist (PA-17) |
| 21 Betalen | Beschreven, niet geactiveerd | — |
| 22 Incidenten | 14 draaiboeken, noodschakelaars | Oefenen |
| 23 en 24 Tests en regels | 48 nieuwe tests, 17 databasetests, CLAUDE.md, checklist | — |
| 25 Rapport | Compleet | — |

## Voor de volgende sessie
1. Lees [REMAINING_ACTIONS.md](REMAINING_ACTIONS.md) en [PRODUCTION_DEPLOYMENT_PLAN.md](PRODUCTION_DEPLOYMENT_PLAN.md).
2. Voer niets uit op productie zonder akkoord van de eigenaar.
3. Kleine codepunten staan onderaan REMAINING_ACTIONS.
