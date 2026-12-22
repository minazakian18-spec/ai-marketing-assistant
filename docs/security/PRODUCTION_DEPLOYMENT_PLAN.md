# Deploymentplan

**Nog niets hiervan is uitgevoerd.** Een push naar `main` zet Mafix meteen live. Doe dit op een rustig moment, bijvoorbeeld een ochtend buiten het weekend.
Verwachte onderbreking: enkele seconden tijdens de wissel. Reken voor alles samen op een dagdeel.

## Stap 0: voorbereiden
- [ ] PA-00: repository is privé. Hostinger kan daarna nog bij de code.
- [ ] PA-09: er is een verse back-up van de database en de bestanden, buiten Supabase.
- [ ] PA-14: 2FA staat aan bij Hostinger, Supabase en GitHub.
- [ ] Schrijf de huidige live commit op: `ffcc8b3`.
- [ ] CI is op de branch `security/hardening` geslaagd.
- [ ] Controleer in hPanel dat `APP_URL` op `https://mafix.nl` staat en `OAUTH_ENCRYPTION_KEY` bestaat.

## Stap 1: database
Voer uit in deze volgorde en controleer na elk bestand (zie [PRODUCTION_ACTIONS.md](PRODUCTION_ACTIONS.md)):
1. PA-03: de drie oudere migraties.
2. PA-02: noodschakelaars.
3. PA-01: databaserechten.

De huidige live versie blijft hiermee werken: de databasetests voeren deze migraties uit op een kopie van de productiestand en controleren alles wat de app met een gebruikerssessie doet. Test toch meteen inloggen en opslaan.
Voer `202611190004_remove_whatsapp_messenger_data.sql` **niet** uit.

## Stap 2: code live
1. Voeg `security/hardening` samen met `main` met een gewone merge.
2. Wacht tot de build in hPanel klaar is.
3. Loop de controlelijst na.

## Stap 3: direct daarna
- [ ] PA-06: tweestapsverificatie voor de beheerder. Tot dan is Beheer gesloten.
- [ ] PA-04 en PA-05: sleutels vervangen, één voor één.
- [ ] PA-08, PA-10, PA-15 en PA-18.

## Controlelijst na de update
- [ ] `https://mafix.nl/login` opent; het slotje is geldig.
- [ ] Inloggen met e-mail en met Google werkt.
- [ ] Dashboard, contacten, reviews, inbox en agenda laden. Er staan geen fouten op het scherm.
- [ ] Een kleine wijziging opslaan werkt en blijft staan na verversen.
- [ ] Een afbeelding uploaden in de Bibliotheek werkt.
- [ ] Koppelingen tonen "gekoppeld".
- [ ] Beheer → Noodschakelaars toont zeven keer "Aan".
- [ ] Reviews: alle sterren op goedkeuring. Geen cronjobs in hPanel.
- [ ] hPanel → log: geen herhaalde regels met `request_failed` en code 503.

## Terugdraaien
| Wat | Hoe | Gevolg |
|---|---|---|
| Code | `git revert -m 1 <merge-commit>` en pushen. Nooit force-push | Vorige versie staat na de build weer live |
| PA-01 | `supabase/pending-approval/rollback/20261222090000_least_privilege.sql` | Oude, ruimere rechten terug |
| PA-02 | `supabase/pending-approval/rollback/20261222091000_emergency_controls.sql` | Schakelaars weg; variabele blijft werken |
| Sleutels | Oude sleutel zolang die nog niet is ingetrokken | Trek daarom pas in na de test |

Stop en draai terug als inloggen, opslaan of klantscheiding niet klopt. Draai na een sleutelwissel van `OAUTH_ENCRYPTION_KEY` de code niet terug zonder eerst de oude sleutel terug te zetten: de vorige versie kent de reservesleutel niet.

## Later
- PA-11 (strikte browserregels) na 7 rustige dagen.
- PA-12 (geplande taken) alleen na apart akkoord.
- PA-16 (oud domein) na 30 dagen.
