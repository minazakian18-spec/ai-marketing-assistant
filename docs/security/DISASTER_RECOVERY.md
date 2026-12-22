# Back-up en herstel

## Wat staat waar
| Onderdeel | Plek | Automatische back-up nu | Herstel |
|---|---|---|---|
| Database (klanten, instellingen, berichten) | Supabase, gratis plan | **Nee** | Uit eigen back-up |
| Bestanden in de Bibliotheek | Supabase Storage | **Nee**, en ze zitten ook nooit in een databaseback-up | Uit eigen kopie |
| Broncode en migraties | GitHub en je eigen computer | Ja, via Git | Opnieuw klonen |
| Instellingen van de app | hPanel | Niet bevestigd | Opnieuw invullen uit je wachtwoordkluis |
| Versleutelingssleutel | hPanel | **Nee** | Alleen uit je wachtwoordkluis. Kwijt = alle koppelingen opnieuw maken |

## Voorgestelde doelen (nog door de eigenaar vast te stellen)
| | Gratis met handwerk | Supabase Pro |
|---|---|---|
| Hoeveel gegevens je hoogstens verliest (RPO) | 7 dagen bij een wekelijkse back-up | Ongeveer 24 uur |
| Hoe snel je weer werkt (RTO) | 4 tot 8 uur | 2 tot 4 uur |
| Kosten | Geen | Ongeveer $25 per maand, eerst controleren |

Advies: neem Supabase Pro vóór de eerste betalende klant. Blijf ook dan maandelijks een eigen kopie maken.

## Eigen back-up maken
Op een computer met versleutelde schijf en PostgreSQL 17-gereedschap. De verbindingsgegevens staan in Supabase → Connect.
```bash
pg_dump --format=custom --no-owner --schema=public --schema=auth --file=mafix.dump "$DATABASE_URL"
```
```bash
gpg --symmetric --cipher-algo AES256 mafix.dump
```
Verwijder daarna het onversleutelde bestand. Bewaar het versleutelde bestand op een plek buiten Supabase en Hostinger, met alleen toegang voor de eigenaar.
Download ook de bestanden uit de bucket `library`. Bewaar 4 wekelijkse en 3 maandelijkse versies en verwijder oudere.

## Herstellen
1. Zet de noodschakelaars "Achtergrondtaken", "Social", "E-mail" en "Reviews" uit. Zo gaat er tijdens het herstel niets naar buiten.
2. Maak een **nieuw, leeg** Supabase-project. Herstel nooit over productie heen.
3. Zet de back-up terug met `pg_restore`. Vergelijk aantallen per tabel en de toegangsregels.
4. Zet de bestanden terug in de privébucket `library`.
5. Test met een eigen account. Laat Mafix daarna pas naar het nieuwe project wijzen.
6. Verwijder opnieuw wat klanten ná de back-up lieten verwijderen.
7. Bij gelekte sleutels: vervang eerst alle sleutels, herstel daarna.

## Uitgevoerde test
22 december 2026, in een lokale database met 50 verzonnen klanten: back-up en herstel met PostgreSQL 16.
57 tabellen hadden dezelfde aantallen en alle toegangsregels waren gelijk.

**Niet getest:** een back-up van de echte database, herstel van bestanden en herstel in een nieuw Supabase-project. Plan dit bij PA-09 en herhaal het elk kwartaal.
