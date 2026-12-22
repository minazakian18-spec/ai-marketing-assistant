# Beveiligingsarchitectuur

Beschrijft de branch `security/hardening`. Productie draait nog op `main` en mist de nieuwe onderdelen.

## Hoofdlijn
```
Browser → Hostinger (HTTPS, CDN) → Next.js-server → Supabase (database, inloggen, bestanden)
                                        ├→ OpenAI
                                        ├→ Google en Meta
                                        └→ Resend, Higgsfield, ElevenLabs, Twilio, Stripe (alleen indien ingesteld)
```
De browser praat met de Mafix-server en krijgt geen geheime sleutels.

## Lagen van toegang
1. `src/proxy.ts` stuurt bezoekers zonder sessie naar de inlogpagina. Dit is gemak, geen beveiliging.
2. Elke route controleert zelf: `workspace(rollen)`, `identity()` of `platformAdmin()` in `src/lib/server/access.ts`.
3. De werkruimte komt uit het lidmaatschap van de gebruiker. Een meegestuurd id geeft nooit toegang.
4. De database heeft op alle tabellen regels per rij (RLS). Na PA-01 leest de browserrol nog zes tabellen.

## Rollen
| Actie | Eigenaar | Beheerder | Medewerker | Mafix-beheer |
|---|---|---|---|---|
| Gegevens van de werkruimte bekijken | Ja | Ja | Ja | Nee, alleen accountgegevens |
| Reviews en berichten beantwoorden, agenda gebruiken, video's maken | Ja | Ja | Ja | Nee |
| Bedrijfsgegevens, contacten, bibliotheek en koppelingen wijzigen | Ja | Ja | Nee | Nee |
| Social publiceren, campagnes en automatisering | Ja | Ja | Nee | Nee |
| Collega's uitnodigen of verwijderen, werkruimte deactiveren | Ja, na recente login | Nee | Nee | Nee |
| Abonnement | Ja | Nee | Nee | Status en limieten |
| Aanvragen goedkeuren, werkruimte pauzeren, noodschakelaars | Nee | Nee | Nee | Ja, met code van 6 cijfers en recente login |

"Medewerker" is de rol met de minste rechten; een aparte alleen-lezenrol bestaat niet.
Alleen Mafix-beheer ziet `admin_note` en de prijsafspraak. In productie geldt dat pas na PA-01.

## Inloggen
- Manieren: e-mail met wachtwoord, en Google. Beide via Supabase Auth. Beide geven daarna alleen een werkruimte die op goedkeuring wacht.
- Wachtwoord: 12 tot 128 tekens, geen verplichte soorten tekens, geen naam, e-mail, bedrijfsnaam of "mafix" als basis.
- Limieten: 5 pogingen per minuut en 50 per uur per account, 30 per minuut per adres, 600 per minuut in totaal. Er is geen blokkade van een account, zodat niemand een ander kan buitensluiten.
- Tweestapsverificatie (TOTP): vrij voor klanten, verplicht voor Mafix-beheer. Een wachtwoordherstel slaat de tweede stap niet over.
- Sessies: HttpOnly-cookies, Secure, SameSite=Lax. Uitloggen geldt voor alle apparaten.
- Het Supabase-gratis plan heeft geen eigen instelling voor maximale sessieduur. Gevoelige acties vragen daarom een login van hoogstens 15 minuten oud (Mafix-beheer: 60 minuten).

## Limieten
| Onderdeel | Limiet |
|---|---|
| AI in totaal | $8 per maand en $4 per dag (standaard, instelbaar) |
| AI per werkruimte | Maandlimiet in tokens en per pakket |
| Aanvraag (body) | Klein voor openbare en accountroutes; hoger voor bestanden |
| Import contacten | 10 MB, 20.000 rijen, 100 kolommen, 200 MB uitgepakt |
| Bibliotheek | 50 MB in de code. Next.js bewaart door de proxy hoogstens 10 MB, dus grotere bestanden mislukken waarschijnlijk (bestaand probleem) |

Toegestane bestandstypen staan in `src/lib/server/file-check.ts`. De inhoud bepaalt het type, niet de naam.

### Tekst van buiten
Websites, robots.txt en e-mails komen van vreemden. Mafix verwijdert HTML in één keer (`src/lib/strip-tags.ts`) en stopt de analyse van een webpagina na 1 seconde (`src/lib/server/time-limit.ts`). Zo kan één pagina of mail de server niet laten vastlopen.

## Versleuteling
| Gebruik | Methode | Sleutel |
|---|---|---|
| Tokens van koppelingen | AES-256-GCM, gebonden aan werkruimte en koppeling | `OAUTH_ENCRYPTION_KEY` |
| Afmeldlinks | HMAC-SHA-256 | `NEWSLETTER_HMAC_KEY`, anders de sleutel hierboven |
| Uitnodigingen en OAuth-state | Willekeurig, alleen als SHA-256-hash bewaard | — |
| Wachtwoorden | Bij Supabase Auth (bcrypt) | — |
| Verbinding | TLS 1.2 en 1.3; 1.0 en 1.1 geweigerd (gemeten 22 december 2026) | Certificaat van Hostinger |

SHA-1 komt één keer voor: het voorgeschreven formaat van de optionele controle op gelekte wachtwoorden. Het beveiligt niets.

## AI
Instructies en gegevens zijn gescheiden. Reviews, berichten en websites gelden als onbetrouwbare tekst. De Agent kiest nooit zelf een werkruimte en stelt wijzigingen alleen voor. Een mens bevestigt ze en de server controleert dan opnieuw de rol.

## Logboek
| Log | Inhoud | Waar | Bewaren |
|---|---|---|---|
| `audit_logs` | Wie deed wat in welke werkruimte | Supabase | Nog geen termijn |
| Beveiligingslog, regels met `"kind":"security"` | Login, mislukte login of code, geweigerde toegang, limiet geraakt | Runtime-log van Hostinger | Termijn van Hostinger, niet bevestigd |
| Foutlog | Naam van de gebeurtenis en code | Runtime-log van Hostinger | Zelfde |
| `csp_report` | Geblokkeerde soort en domein | Runtime-log van Hostinger | Zelfde |
| Inloglog van Supabase | Inlogpogingen | Supabase | Beperkt op het gratis plan |

In de eigen logs staan geen e-mailadressen, IP-adressen, tokens of klantteksten. Accounts en adressen staan er als hash.
Er is geen apart logsysteem met alarmen. Alleen het AI-budget geeft een melding (50, 80 en 100%).

## Hosting: wie doet wat
| Onderdeel | Status |
|---|---|
| Beveiligingsheaders, limieten, toegangscontrole | In de code |
| HTTPS, certificaat, doorsturen van HTTP | Hostinger, gemeten |
| Basisbescherming tegen DDoS, CDN | Hostinger; omvang niet bevestigd |
| Webfirewall (WAF) | Niet bevestigd. Een extra dienst zoals Cloudflare is een aparte keuze |
| Omgevingsvariabelen, bestandsrechten, 2FA | Handmatig door de eigenaar |
| SSH | Uit |

## Componenten
465 npm-pakketten staan vast in `package-lock.json`. Meest gebruikte licenties: MIT 364, Apache-2.0 36, ISC 20, MPL-2.0 13, LGPL-3.0 10 (beeldbibliotheek).
Alleen `xlsx` komt niet van npm maar van de officiële site van de maker, met vaste hash. Alleen `unrs-resolver` heeft een installatiescript.
Oplostermijn: kritiek 48 uur, hoog 7 dagen, middel 30 dagen, laag bij het kwartaalonderhoud.
