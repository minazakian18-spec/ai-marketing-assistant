# Merkfoto's naar de Bibliotheek

Stand: gebouwd en getest op `feature/snelheid-en-pc`. Nog niet live, en er is niets uitgevoerd op de echte database.

## Waarom

Foto's uit de Brand Hub staan nu als lange tekst in de werkruimte. Bij de grootste klant is dat 1,50 van de 1,53 miljoen tekens. Dat maakt laden en opslaan zwaar. Straks staat de foto in de Bibliotheek en bewaart de werkruimte alleen een verwijzing.

Het gaat om het logo, de bedrijfsfoto's, de inspiratiebeelden en de productfoto's. Staat precies dezelfde foto ook in een post of e-mail, dan gaat die mee.

## Hoe het veilig blijft

1. **Eerst kopiëren.** Elke foto gaat naar de Bibliotheek, in het album "Brand assets".
2. **Dan controleren.** Mafix leest elke kopie terug en vergelijkt alles. Klopt er één niet, dan stopt het en verandert er niets.
3. **Dan pas vervangen.** In één keer. Slaat iemand op hetzelfde moment iets op, dan blijft die wijziging bewaard.
4. **Te weinig ruimte?** Dan verandert er niets. De klant komt nooit boven de limiet van het abonnement en de foto's blijven werken.
5. **Wie mag het?** Alleen een eigenaar of beheerder, voor de eigen werkruimte.
6. **Niet per ongeluk weg.** Een foto die de Brand Hub gebruikt, kan niet uit de Bibliotheek worden verwijderd. Eerst weghalen in de Brand Hub.
7. **Eigen gegevens downloaden** levert nog steeds de foto's zelf op.

Oude, nieuwe en gemengde werkruimtes werken allemaal. Er is geen databasewijziging nodig. Nieuwe foto's in de Brand Hub gaan meteen naar de Bibliotheek; lukt dat niet, dan worden ze bewaard zoals nu.

## Uitvoering op productie

Elke stap hieronder begint pas na toestemming van de eigenaar.

1. **Back-up.** Maak een back-up van de database. Let op: bestanden uit de Bibliotheek zitten daar niet in. Na het verplaatsen moet je dus ook de opslag `library` meenemen in je back-ups.
2. **Live zetten** met de rest van deze branch. Er verandert dan nog niets aan bestaande foto's.
3. **Eerst je eigen werkruimte.** Ga naar Bibliotheek en klik bij de melding op "Naar Bibliotheek".
4. **Controleren.** Kijk in de Brand Hub, bij een post en bij een e-mail of je alle foto's ziet. Klopt er iets niet, klik dan op "Ongedaan maken".
5. **Andere klanten.** Na stap 2 ziet elke klant met oude merkfoto's dezelfde melding. Klanten klikken zelf; er loopt niets vanzelf.
6. **Meten.** Dit leest alleen aantallen, geen inhoud:

```sql
select workspace_id, length(data::text) as tekens,
       (length(data->>'profile') > 100000) as nog_oude_fotos
from public.business_profiles order by tekens desc limit 20;
```

## De weg terug

- **Voor één werkruimte:** "Ongedaan maken", direct na het verplaatsen. Later kan het met `POST /api/library/brand-photos` en `{"action":"restore"}`, ingelogd als eigenaar of beheerder. De tekst komt letterlijk terug. De bestanden blijven staan.
- **Uitzondering:** een foto die daarna in de Bibliotheek een andere naam kreeg, of die daar zelf gekozen is, blijft een verwijzing. Mafix meldt hoeveel dat er zijn.
- **De hele update terugdraaien:** zet eerst de foto's terug, draai daarna pas de code terug. De oude code accepteert geen verwijzing bij inspiratiebeelden; de Brand Hub van zo'n klant kan dan niet opslaan.

## Tests

- `tests/brand-photos.test.mjs` (11): oude, nieuwe en gemengde gegevens, letterlijke weg terug, beschadigde kopie, mislukte upload, volle opslag, opslaan tijdens het verplaatsen, toegang per werkruimte, verwijderen en downloaden.
- `tests/mobiel/specs/merkfotos.spec.ts`: de knop op computer en telefoon, in Chromium en WebKit.
- Niet getest: de echte opslag van Supabase. Daarvoor is stap 3.
