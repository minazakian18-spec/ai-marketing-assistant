# Wat er nog moet gebeuren

De volledige uitleg per actie (waarom, waar, kosten, uitval, controle) staat in [PRODUCTION_ACTIONS.md](PRODUCTION_ACTIONS.md).

## Kritiek: vóór de eerste nieuwe klant
| Risico | Actie |
|---|---|
| Een eerder gedeelde Supabase-sleutel geeft mogelijk nog toegang tot alle gegevens | PA-04 |
| Er is geen back-up. Een fout of storing kan alle klantgegevens wissen | PA-09 |

## Hoog
| Risico | Actie |
|---|---|
| De live versie kan vastlopen door één gemanipuleerde e-mail of webpagina. De oplossing staat klaar in de branch | PA-07 |
| De code is voor iedereen te lezen | PA-00 |
| Andere gedeelde sleutels zijn mogelijk nog geldig | PA-05 |
| Te ruime databaserechten in productie | PA-01, PA-03 |
| Beheer heeft live geen tweede inlogstap | PA-06, PA-07 |
| Geen noodstop in de live versie | PA-02, PA-07 |
| Niet bevestigd of 2FA overal aan staat | PA-13, PA-14 |
| Misbruik of uitval wordt niet automatisch gemeld | PA-18 |

## Middel
| Risico | Actie |
|---|---|
| Limiet per adres is te omzeilen | PA-10 |
| Strikte browserregels melden alleen | PA-11 |
| Gelekte wachtwoorden worden niet geweigerd | PA-08 |
| Geen maximale sessieduur | Bij Supabase Pro |
| Reviewkopie blijft staan na ontkoppelen, anders dan de privacytekst zegt | Besluit, zie PRIVACY.md |
| Geen vaste bewaartermijnen en geen juridische controle | PA-17 |
| Webfirewall niet bevestigd | Vraag Hostinger |

## Laag
| Risico | Actie |
|---|---|
| Oud domein staat nog bij Google en Supabase | PA-16 |
| Geen virusscan op uploads | Besluit D-12 |
| Draaiboeken nog niet geoefend | Elk half jaar |

## Kleine codepunten
- Uploads boven 10 MB in de Bibliotheek mislukken waarschijnlijk. Geen veiligheidsrisico, wel een onjuiste belofte op het scherm.
- Demo-planning in Beheer schrijft geen auditregel.
- Een factuur verwijderen in Beheer is definitief.
- Sessiecookie een `__Host-`-naam geven. Dat logt iedereen één keer uit.
- Leg vast hoe Mafix iemands identiteit controleert bij een verloren telefoon.
