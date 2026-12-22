# Beveiligingsplan Mafix

Start: 21 december 2026. Branch: `security/hardening`. Basis: commit `ffcc8b3` (gelijk aan `main`).
Norm: OWASP ASVS 5.0 niveau 2, met enkele eisen van niveau 3 voor beheer, tokens en AI-kosten.

## Uitgangspunten
- Bestaande functies en het uiterlijk blijven gelijk.
- Alleen werken in een aparte branch, met verzonnen gegevens en nagebootste leveranciers.
- Geen productieacties, publicaties, e-mails, cronjobs of aankopen.
- Een controle telt pas als bewezen wanneer er een test of meting is.

## Beginmeting op `ffcc8b3`
| Controle | Resultaat |
|---|---|
| Tests | 631 geslaagd, 0 mislukt, 0 overgeslagen |
| TypeScript | 0 fouten |
| Lint | 0 fouten, 22 waarschuwingen |
| Build | Geslaagd |
| `npm audit` | 0 bekende kwetsbaarheden |

Er waren geen fouten die al bestonden.

## Volgorde
| Prioriteit | Fases |
|---|---|
| P0 | 1 geheimen, 2 database, 3 klantscheiding, 4 inloggen, 5 rollen, 8 en 9 koppelingen |
| P1 | 6 backend, 7 browser, 10 en 11 AI, 12 limieten, 13 bestanden, 14 taken, 15 hosting, 16 en 17 codebeheer |
| P2 | 18 logboek, 19 back-ups, 20 privacy, 21 betalingen, 22 incidenten, 23 tot en met 25 tests en rapport |

Voortgang: [SECURITY_PROGRESS.md](SECURITY_PROGRESS.md). Register: [SECURITY_CHECKLIST.md](SECURITY_CHECKLIST.md).
