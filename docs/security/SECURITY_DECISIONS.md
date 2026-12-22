# Beveiligingskeuzes

| Nr. | Keuze | Reden | Gevolg |
|---|---|---|---|
| D-01 | Databasewijzigingen staan in `supabase/pending-approval` | Zo voert niemand ze per ongeluk uit | Eigenaar voert PA-01 en PA-02 uit |
| D-02 | Tweestapsverificatie verplicht voor Mafix-beheer, vrij voor klanten | Beheer raakt alle klanten; klanten buitensluiten breekt bestaande toegang | ASVS 6.3.3 is voor klanten niet volledig gehaald |
| D-03 | Wachtwoord wijzigen vraagt een recente login in plaats van het oude wachtwoord | Werkt ook voor accounts met alleen Google | Gelijkwaardige maatregel, geen letterlijke invulling van ASVS 6.2.3 |
| D-04 | Strikte browserregels eerst alleen melden | Een fout breekt anders de site | Eigenaar zet later `CSP_MODE=enforce` |
| D-05 | Noodschakelaars via Beheer én via de hosting | De tweede weg werkt ook zonder database | Een typefout in de variabele zet alles uit |
| D-06 | Is de noodtabel onleesbaar, dan weigert Mafix | Veilig falen | Bij een databasestoring liggen AI en publiceren stil |
| D-07 | Ontbreekt de noodtabel helemaal, dan staat alles aan | Anders valt Mafix uit vóór PA-02 | Tot PA-02 alleen de noodstop via hPanel |
| D-08 | Google-toestemming alleen intrekken als geen andere koppeling dat account gebruikt | Anders verbreken we een koppeling die de klant wil houden | Bij twijfel blijft de toestemming bij Google staan |
| D-09 | Controle op gelekte wachtwoorden staat uit | Er gaat een deel van een hash naar buiten; dat is een keuze van de eigenaar | `PASSWORD_BREACH_CHECK=on` |
| D-10 | Dagbudget voor AI is standaard de helft van het maandbudget | Eén dag kan niet alles opmaken | Instelbaar |
| D-11 | `xlsx` blijft | Vaste versie en hash, alleen lezen, met limieten | Bij elk onderhoud opnieuw bekijken |
| D-12 | Geen virusscanner | Alleen betaald of als extra dienst mogelijk | Typecontrole, SVG-controle en download zonder uitvoeren |
| D-13 | Reviewkopieën niet automatisch wissen bij ontkoppelen | Dat verwijdert klantgegevens | Besluit nodig, zie PRIVACY.md |
| D-14 | Demo-planning en facturen in Beheer niet verbouwd | Bestaand gedrag, alleen voor Mafix-beheer | Demo-planning mist een auditregel; facturen worden echt verwijderd. Op de restlijst |
| D-15 | Nieuwsbriefformulier zonder ingevulde websites werkt overal | Bestaand gedrag; dubbele bevestiging beschermt | Klant kan toegestane sites invullen |
| D-16 | Eerst de repository privé, dan pas pushen | De code staat openbaar en deze documenten noemen open punten | PA-00 staat bovenaan |
