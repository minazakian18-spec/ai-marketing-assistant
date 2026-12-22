# Wat te doen bij een beveiligingsincident

Verantwoordelijk: de eigenaar van Mafix. Bewaar dit document ook buiten GitHub en Hostinger.

## Eerste 15 minuten
1. Blijf rustig en schrijf de tijd op.
2. Stop de schade met een noodschakelaar (hieronder).
3. Maak schermafbeeldingen en download logs. Verwijder niets.
4. Vervang sleutels die gelekt kunnen zijn.
5. Zijn er persoonsgegevens betrokken? Start meteen draaiboek 14.

## Noodschakelaars
| Wat | Hoe | Wie |
|---|---|---|
| AI, social, e-mail, reviews, achtergrondtaken, Google, Meta | Mafix → Beheer → Noodschakelaars. Voor iedereen of voor één werkruimte | Mafix-beheer met code en recente login. Reden verplicht, komt in het auditlog |
| Hetzelfde, als Beheer niet werkt | hPanel → omgevingsvariabele `MAFIX_EMERGENCY_OFF`, bijvoorbeeld `ai,social`. Of `all`. Start daarna een nieuwe build | Eigenaar |
| Eén werkruimte helemaal stoppen | Mafix → Beheer → werkruimte → pauzeren | Mafix-beheer |
| Alleen Instagram | `INSTAGRAM_PUBLISHING=off` | Eigenaar |
| Nieuwe accounts stoppen | `MAVIX_SIGNUP=closed` | Eigenaar |

De schakelaars in Beheer werken pas na PA-02 en PA-07. De variabele werkt na PA-07.
Nu, vóór die update, kun je alleen: sleutels intrekken bij de leverancier, een werkruimte pauzeren, of de app stoppen in hPanel.
Accountmails, zoals een melding over een nieuw wachtwoord, gaan altijd door.

## Vaste stappen voor elk incident
Elk draaiboek hieronder vult deze tien stappen in. Drie stappen zijn altijd hetzelfde:
- **4. Bewijs:** noteer tijden (UTC), wie, wat en welke werkruimte. Bewaar `audit_logs`, de logs van Hostinger en Supabase en schermafbeeldingen op een veilige plek. Kopieer geen sleutels of klantteksten.
- **7. Klanten:** vertel eerlijk wat er is gebeurd, wat het betekent, wat je deed en wat de klant moet doen. Geen gissingen.
- **8. Melden:** beoordeel altijd of het een datalek is (draaiboek 14).

## 1. Gelekte API-sleutel
1. **Ontdekken:** Melding van een leverancier of GitHub, onverwachte kosten, sleutel zichtbaar in tekst of schermafbeelding.
2. **Eerste beoordeling:** Welke sleutel, sinds wanneer, wat kan iemand ermee?
3. **Stoppen:** Zet het onderdeel uit (AI, Google, Meta of e-mail).
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** Nieuwe sleutel maken, in hPanel zetten, testen, oude intrekken (PA-05).
6. **Herstellen:** Zet het onderdeel weer aan na een test.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Gebruik en kosten bij de leverancier over de lekperiode bekijken.
10. **Herhaling voorkomen:** `npm run secrets` en CI; nooit sleutels delen in chat.

## 2. Databasesleutel bekend bij anderen
1. **Ontdekken:** Sleutel gedeeld of gevonden, vreemde queries in Supabase.
2. **Eerste beoordeling:** Ga ervan uit dat alle klantgegevens leesbaar waren.
3. **Stoppen:** Trek de sleutel in, ook als Mafix daardoor stilvalt.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** PA-04, daarna `OAUTH_ENCRYPTION_KEY`, en laat klanten Google en Meta opnieuw koppelen bij twijfel.
6. **Herstellen:** Vergelijk gegevens met een back-up en herstel alleen wat fout is.
7. **Klanten informeren:** Alle klanten bij wie gegevens leesbaar waren.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Oude sleutel geeft een fout; `platform_admins` en leden kloppen.
10. **Herhaling voorkomen:** Sleutels alleen in een wachtwoordkluis; elk jaar vervangen.

## 3. Overgenomen beheerdersaccount
1. **Ontdekken:** Onbekende login, onbekende regel in het auditlog, melding over een gewijzigd wachtwoord.
2. **Eerste beoordeling:** Wat deed het account in Beheer? Welke werkruimtes?
3. **Stoppen:** Supabase → Users → account blokkeren en rij uit `platform_admins` halen.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** Wachtwoord, authenticator-factor en het e-mailaccount zelf.
6. **Herstellen:** Rechten terugzetten na controle van je eigen apparaat.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Goedkeuringen, limieten en schakelaars nalopen in het auditlog.
10. **Herhaling voorkomen:** Tweestapsverificatie ook op je e-mail.

## 4. Klantgegevens bekeken door een onbevoegde
1. **Ontdekken:** Klant ziet gegevens van een ander, veel `access_denied`, tip van buiten.
2. **Eerste beoordeling:** Welke werkruimtes, welke gegevens, hoelang?
3. **Stoppen:** Pauzeer de werkruimte of zet de app stil bij twijfel over scheiding.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** Alleen als er een sleutel bij betrokken was.
6. **Herstellen:** Los de fout op in een branch, met een test die eerst faalt.
7. **Klanten informeren:** Alleen de geraakte klanten, vandaag nog.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Tests met werkruimte A en B, en de databasetests.
10. **Herhaling voorkomen:** De nieuwe test blijft in CI.

## 5. Misbruikte Google-koppeling
1. **Ontdekken:** Google-waarschuwing, onbekende mail of afspraak.
2. **Eerste beoordeling:** Welk Google-account en welke werkruimte?
3. **Stoppen:** Schakelaar Google uit. Klant verwijdert Mafix bij myaccount.google.com/permissions.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** `GOOGLE_CLIENT_SECRET` als meerdere klanten zijn geraakt.
6. **Herstellen:** Opnieuw koppelen met alleen nodige rechten.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Geen nieuwe acties in het Google-account.
10. **Herhaling voorkomen:** Koppelingen die niet worden gebruikt verbreken.

## 6. Misbruikte Meta-koppeling
1. **Ontdekken:** Onbekende post, waarschuwing van Meta.
2. **Eerste beoordeling:** Welke pagina, wat is geplaatst?
3. **Stoppen:** Schakelaars Meta en Social uit. Klant verwijdert de app bij de bedrijfsintegraties.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** `META_CLIENT_SECRET` en verify token.
6. **Herstellen:** Verkeerde post verwijderen met akkoord van de klant, daarna opnieuw koppelen.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Webhook geeft weer geldige handtekeningen.
10. **Herhaling voorkomen:** Beheerders van de pagina opschonen.

## 7. Onverwachte AI-kosten
1. **Ontdekken:** Budgetmelding (50, 80 of 100%), rekening van OpenAI.
2. **Eerste beoordeling:** Welke werkruimte en functie? Beheer → AI-gebruik.
3. **Stoppen:** Schakelaar AI uit, of alleen voor die werkruimte. Limiet bij OpenAI verlagen.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** `OPENAI_API_KEY` als het verbruik niet in Mafix staat.
6. **Herstellen:** Aanzetten met een lagere daglimiet.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Niet, tenzij er persoonsgegevens weg of gezien zijn.
9. **Controle achteraf:** Verbruik in Mafix en bij OpenAI komt overeen.
10. **Herhaling voorkomen:** PA-15 en lagere limieten per pakket.

## 8. Onbedoelde automatische publicatie
1. **Ontdekken:** Klant ziet een post, mail of antwoord dat niet is goedgekeurd.
2. **Eerste beoordeling:** Handmatig of automatisch? Kijk in `automation_runs` en het auditlog.
3. **Stoppen:** Social, E-mail, Reviews en Achtergrondtaken uit.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** Niet nodig, behalve bij misbruik.
6. **Herstellen:** Verwijderen of corrigeren met akkoord van de klant.
7. **Klanten informeren:** Direct bellen: het is openbaar.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Toestemmingen staan op goedkeuring. Telepizza: alle sterren.
10. **Herhaling voorkomen:** Test toevoegen voor dit geval.

## 9. Verdachte achtergrondtaak
1. **Ontdekken:** Taken op vreemde tijden, `cron` zonder ingestelde taak, dubbele acties.
2. **Eerste beoordeling:** Is de aanroep van onze eigen cronjob?
3. **Stoppen:** Schakelaar Achtergrondtaken uit of cronjob in hPanel verwijderen.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** `CRON_SECRET` en het bestand `cron-header`.
6. **Herstellen:** Eerst een proefrun, daarna pas aanzetten.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Precies één start per moment.
10. **Herhaling voorkomen:** Volg CRON_ACTIVATION.md.

## 10. Klantgegevens kwijt
1. **Ontdekken:** Klant mist gegevens, lege tabel.
2. **Eerste beoordeling:** Verwijderd in de app, door een fout of door misbruik?
3. **Stoppen:** Stop schrijven: Achtergrondtaken uit, werkruimte pauzeren.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** Alleen bij misbruik.
6. **Herstellen:** Volg DISASTER_RECOVERY.md in een apart project. Zet alleen terug wat mist.
7. **Klanten informeren:** Vertel wat terug te halen is en wat niet.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Aantallen vergelijken en de klant laten controleren.
10. **Herhaling voorkomen:** Back-ups en hersteltest elk kwartaal.

## 11. Hostingaccount overgenomen
1. **Ontdekken:** Onbekende login bij Hostinger, gewijzigde site of DNS.
2. **Eerste beoordeling:** Alle omgevingsvariabelen gelden als gelekt.
3. **Stoppen:** Hostinger-support bellen, wachtwoord wijzigen, alle sessies uitloggen.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** Alle sleutels: PA-04 en PA-05 compleet.
6. **Herstellen:** Nieuwe build vanuit een gecontroleerde commit.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** DNS, cronjobs, bestanden en certificaat nalopen.
10. **Herhaling voorkomen:** 2FA bij Hostinger en domeinbeheer.

## 12. GitHub-account overgenomen
1. **Ontdekken:** Onbekende commit, sleutel of login.
2. **Eerste beoordeling:** Welke commits kwamen live?
3. **Stoppen:** Automatische build in hPanel loskoppelen. GitHub-sessies en tokens intrekken.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** GitHub-tokens; andere sleutels als er kwaadaardige code draaide.
6. **Herstellen:** Terug naar de laatste vertrouwde commit met een nieuwe commit, zonder geschiedenis te wissen.
7. **Klanten informeren:** Alleen klanten die er last van hebben of iets moeten doen.
8. **Melden:** Beoordeel met draaiboek 14.
9. **Controle achteraf:** Code vergelijken en CI draaien.
10. **Herhaling voorkomen:** 2FA en branchregels (PA-13).

## 13. Mafix is offline
1. **Ontdekken:** Uptime-melding of klant.
2. **Eerste beoordeling:** Hostinger, Supabase of onze code? Kijk naar statuspagina's en de laatste build.
3. **Stoppen:** Stop nieuwe deployments.
4. **Bewijs bewaren:** Vaste stap.
5. **Sleutels vervangen:** Niet nodig.
6. **Herstellen:** Terug naar de vorige werkende versie (deploymentplan).
7. **Klanten informeren:** Statusbericht bij meer dan 30 minuten.
8. **Melden:** Niet, tenzij er persoonsgegevens weg of gezien zijn.
9. **Controle achteraf:** Login, dashboard en opslaan werken.
10. **Herhaling voorkomen:** PA-18 en een proefversie testen vóór live.

## 14. Datalek met persoonsgegevens
1. **Ontdekken:** Een van de andere draaiboeken, of een melding van buiten.
2. **Eerste beoordeling:** Welke gegevens, hoeveel mensen, welk risico?
3. **Stoppen:** Sluit het lek en bewaar bewijs.
4. **Bewijs bewaren:** Vaste stap. Schrijf daarnaast per persoonsgegeven op om hoeveel mensen het gaat.
5. **Sleutels vervangen:** Alles wat erbij betrokken was.
6. **Herstellen:** Herstel en controleer of gegevens nog ergens openbaar staan.
7. **Klanten informeren:** Mafix verwerkt vaak namens een klant. Informeer die klant zonder onnodige vertraging, met feiten en advies. Bij een hoog risico moeten ook de personen zelf het horen.
8. **Melden:** Bij eigen verantwoordelijkheid: meld binnen 72 uur na ontdekking bij de Autoriteit Persoonsgegevens, tenzij een risico onwaarschijnlijk is. Vraag bij twijfel een jurist. Leg elk lek vast, ook als je niet meldt. Controleer ook de meldplicht bij Google en Meta.
9. **Controle achteraf:** Leg vast dat het lek dicht is.
10. **Herhaling voorkomen:** Verbeterpunten binnen een maand uitvoeren.

## Oefenen
Loop elk half jaar één draaiboek na met een verzonnen geval. Er is nog geen oefening gedaan.
