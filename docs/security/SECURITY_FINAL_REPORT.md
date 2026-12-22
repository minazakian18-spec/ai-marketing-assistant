# Eindrapport beveiliging Mafix

Datum: 22 december 2026. Branch: `security/hardening`. Er is niets live gezet en niets gewijzigd in productie.

> ## Advies: ROOD — nog geen nieuwe klanten toelaten
> De code in de branch is veel sterker. Maar de live versie heeft die verbeteringen nog niet. Er is geen back-up, en eerder gedeelde sleutels zijn nog niet aantoonbaar vervangen.
>
> **Oranje** (kleine, begeleide pilot) wordt mogelijk na PA-00 tot en met PA-09, PA-13, PA-14, PA-18 en een geslaagde controlelijst.

## 1. Samenvatting
De basis van Mafix was al goed: klanten zijn gescheiden, tokens zijn versleuteld en reviews gaan alleen na goedkeuring naar buiten.
Er zijn nu extra lagen gebouwd: een tweede inlogstap, noodschakelaars, strengere databaserechten, controle van bestanden en een rem op AI-kosten.

De belangrijkste vondst: **één gemanipuleerde e-mail of webpagina kon de hele server laten vastlopen.** Dat is opgelost in de branch, maar bestaat nog in de live versie.

## 2. Huidige opzet
De browser praat alleen met de Mafix-server. Die controleert bij elke aanvraag wie je bent, bij welke werkruimte je hoort en wat je mag. De database controleert dat ook zelf. Zie [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md).

## 3. Verbeterd
- **Inloggen:** code uit een app (verplicht voor Mafix-beheer), opnieuw inloggen bij gevoelige acties, betere limieten en wachtwoordregels.
- **Team:** een lid verwijderen kan nu en stopt de toegang direct.
- **Noodstop:** zeven schakelaars, voor iedereen of voor één klant.
- **Stabiliteit:** vreemde e-mails, webpagina's en robots.txt kunnen de server niet meer blokkeren.
- **Bestanden:** Mafix kijkt naar de inhoud, niet naar de naam. Imports hebben grenzen.
- **AI:** een daglimiet naast de maandlimiet, met waarschuwingen.
- **Koppelingen:** ontkoppelen trekt ook de toestemming bij Google in.
- **Browser:** strengere regels (nog in meldstand) en opgehaalde reviews verdwijnen bij uitloggen.
- **Sleutels:** vervangen kan zonder dat koppelingen kapotgaan. Een scanner zoekt naar gelekte sleutels.
- **Logboek:** mislukte logins en geweigerde toegang zijn terug te vinden, zonder persoonsgegevens.
- **Database:** strengere rechten staan klaar, met tests en een weg terug.
- **Codebeheer:** automatische controles, updates en vaste regels.

## 4. Behouden
Klantscheiding, versleutelde tokens, controle van webhooks, bescherming tegen vervalste aanvragen, bevestiging bij de Agent en goedkeuring van nieuwe accounts.
Telepizza is niet aangeraakt: alle sterren blijven op goedkeuring, oude reviews blijven uitgesloten en de startdatum is gelijk.
Er is niets gepubliceerd, verstuurd of geactiveerd.

## 5. Bewijs
Van 62 punten in het [register](SECURITY_CHECKLIST.md) zijn er 35 bewezen, 3 gebouwd maar niet apart getest, 8 deels klaar, 7 open, 8 afhankelijk van jou of een leverancier, en 1 niet van toepassing.
De koppeling aan de norm staat in de [controlematrix](SECURITY_CONTROL_MATRIX.md): 253 eisen, waarvan 55 bewezen en 73 nagelezen in de code.
Dit zegt hoeveel is gecontroleerd. Het zegt niet hoe groot het risico is. Mafix voldoet hiermee **niet** aantoonbaar volledig aan de norm.

## 6. Kritieke risico's
1. De eerder gedeelde Supabase-sleutel is niet aantoonbaar vervangen (PA-04).
2. Er is geen back-up van database en bestanden (PA-09).

## 7. Hoge risico's
1. De live versie kan vastlopen door tekst van buiten (PA-07).
2. De repository is openbaar (PA-00).
3. Andere gedeelde sleutels zijn mogelijk nog geldig (PA-05).
4. Te ruime databaserechten in productie (PA-01, PA-03).
5. Beheer heeft live geen tweede inlogstap en geen noodstop (PA-02, PA-06, PA-07).
6. 2FA bij leveranciers is niet bevestigd (PA-13, PA-14).
7. Er is geen automatische melding bij misbruik of uitval (PA-18).

## 8. Middelgrote risico's
Limiet per adres, strikte browserregels, gelekte wachtwoorden, sessieduur, bewaartermijnen, de reviewkopie na ontkoppelen, en de webfirewall. Zie [REMAINING_ACTIONS.md](REMAINING_ACTIONS.md).

## 9. Lage risico's
Oud domein bij leveranciers, geen virusscan, draaiboeken nog niet geoefend, demo-planning zonder auditregel.

## 10. Niet te controleren
- Of oude sleutels zijn ingetrokken en of 2FA overal aan staat.
- Hoe Hostinger bezoekersadressen doorgeeft, en of er een webfirewall is.
- De interne werking van Supabase Auth, zoals eenmalig gebruik van een code.
- Tweestapsverificatie met een echt account en telefoon.
- Of leveranciers en contracten aan de AVG voldoen.

## 11. Wat jij moet doen
Alle acties staan in [PRODUCTION_ACTIONS.md](PRODUCTION_ACTIONS.md), met reden, plek, kosten, uitval en controle. Begin hiermee:
1. Zet de GitHub-repository op privé.
2. Maak een back-up.
3. Zet 2FA aan bij Hostinger, Supabase, GitHub en je e-mail.
4. Geef akkoord voor de database en de update.
5. Zet tweestapsverificatie aan in Mafix.
6. Vervang de sleutels, met Supabase als eerste.

## 12. Instellingen in productie
Site URL, wachtwoordregels en TOTP in Supabase (PA-08), `TRUSTED_PROXY_HOPS` (PA-10), later `CSP_MODE=enforce` (PA-11). Alle namen staan in `.env.example`.

## 13. Sleutels vervangen
Supabase, OpenAI, Google, Meta en als laatste de versleutelingssleutel. De volgorde is belangrijk: anders werken koppelingen of afmeldlinks niet meer.

## 14. Database
Vijf bestanden, in deze volgorde: drie oudere migraties (PA-03), noodschakelaars (PA-02), rechten (PA-01). Er wordt geen klantgegeven verwijderd.

## 15. Hosting
Geen verhuizing nodig. Wel 2FA, bewaking en een antwoord van Hostinger over bezoekersadres en webfirewall.

## 16. Extra kosten per maand
| Onderdeel | Kosten | Nodig? |
|---|---|---|
| Supabase Pro | Ongeveer $25 | Sterk aangeraden vóór betalende klanten: dagelijkse back-up, gelekte wachtwoorden, sessieduur |
| Uptimebewaking | Gratis mogelijk | Ja |
| Webfirewall, logsysteem | Hangt af van de keuze | Later |

Niets is aangeschaft. Controleer prijzen vóór je kiest. Juridisch advies en een externe test zijn eenmalige of jaarlijkse kosten.

## 17. Testresultaten
| | Geslaagd | Mislukt | Overgeslagen |
|---|---|---|---|
| Alle tests | 679 | 0 | 0 |
| Databasetests | 17 | 0 | 0 |

Bij de start waren er 631 tests. Wat niet is getest, staat in [SECURITY_TESTS.md](SECURITY_TESTS.md).

## 18. Build
Geslaagd. TypeScript 0 fouten, lint 0 fouten en 21 waarschuwingen, 0 bekende kwetsbare pakketten, 0 geheimen gevonden in bestanden, geschiedenis en browserbestanden. De automatische controle op GitHub heeft nog nooit gedraaid.

## 19. Live zetten
Volg [PRODUCTION_DEPLOYMENT_PLAN.md](PRODUCTION_DEPLOYMENT_PLAN.md). Dit gebeurt alleen na jouw akkoord.

## 20. Terugdraaien
Code met `git revert`, database met de twee terugdraaibestanden. Beide databasebestanden zijn lokaal getest.

## 21. Onderhoud
Wekelijks updates, log en back-up. Maandelijks toegang en advies van Supabase. Elk kwartaal een hersteltest. Zie [SECURITY_MAINTENANCE.md](SECURITY_MAINTENANCE.md).

## 22. Onafhankelijke controle
- Laat een extern bureau een test doen vóór je veel klanten toelaat, en daarna elk jaar. Let vooral op klantscheiding, inloggen, uploads, de Agent en koppelingen.
- Laat een privacyjurist de contracten en teksten controleren.
- Dit rapport is gemaakt door de partij die ook de code schreef. Dat is geen onafhankelijk oordeel.

Geen enkele website is onmogelijk te kraken. Deze maatregelen maken misbruik moeilijker en de schade kleiner.
