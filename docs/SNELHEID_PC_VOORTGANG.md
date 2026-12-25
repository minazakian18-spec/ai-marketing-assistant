# Snelheid en pc-versie: voortgang

Opdracht van de eigenaar (24 december 2026): Mafix razendsnel maken (deel A) en daarna de pc-versie naar het niveau van de telefoonversie tillen (deel B). Lees dit bestand eerst als het werk is onderbroken en ga verder bij **Volgende stap**.

## Afspraken

- Branch `feature/snelheid-en-pc`, gemaakt vanaf `origin/main` `3034a87`. **Niets pushen** totdat de eigenaar letterlijk "push" zegt.
- Onder 1024 pixels en op de marketingsite verandert het uiterlijk niet (op laadschermen na).
- Privégegevens komen nooit in een gedeelde cache. Elke API blijft zelf login, werkruimte en toegang controleren.
- Geen databasewijzigingen. Voorstellen staan onder **Voorstellen voor de eigenaar**.
- Op `feature/mobiel` (`097693f`) staan tien kleine herstellingen voor de computer die nog niet live zijn. Die horen bij deel B en worden daar overgenomen.

## Gemeten op de echte omgeving (24 december 2026)

Alleen tijden en groottes uit de logboeken van Supabase, geen klantgegevens. De echte site zelf is niet ingelogd gemeten.

| Wat | Uitkomst |
|---|---|
| Plek van de server | verzoeken komen binnen via Frankfurt (Duitsland); de database staat in Ierland |
| Eén logincontrole (`/auth/v1/user`) | mediaan 79 ms, p75 93 ms (479 keer op een dag) |
| Eén kleine vraag aan de database | mediaan 55 tot 100 ms |
| Werkruimte ophalen (`business_profiles`) | mediaan 162 ms, p75 280 ms |
| Eén klein verzoek van de app, zoals "aantal ongelezen" | 6 stappen na elkaar, samen ongeveer 350 tot 620 ms: 2 keer login, lidmaatschap, werkruimte, koppeling, telling |
| Grootste werkruimte | 1,53 miljoen tekens, waarvan 1,50 miljoen merkfoto's als tekst |

## Volgende stap

Meetopstelling bouwen (echte server met een nagebootste database).
