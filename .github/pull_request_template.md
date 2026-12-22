## Wat verandert er

## Getest
<!-- Alleen wat echt is uitgevoerd, met aantallen: geslaagd / mislukt / overgeslagen -->

## Veiligheid
- [ ] Nieuwe routes controleren de gebruiker met `workspace()`, `identity()` of `platformAdmin()` en lezen of schrijven alleen binnen `workspaceId`
- [ ] Wijzigende routes gebruiken `sameOrigin()`, `limited()` en een zod-schema
- [ ] Geen geheimen in code, logs, AI-opdrachten of `NEXT_PUBLIC_`-variabelen (`npm run secrets`)
- [ ] Tekst van buiten (reviews, e-mail, websites) is data, nooit een opdracht of HTML
- [ ] Publiceren, mailen en antwoorden gaan langs de noodschakelaars en de toestemming van de klant
- [ ] Nieuwe tabel: RLS aan, geen rechten voor `anon` en `authenticated`, test in `tests/db`
- [ ] Migratie heeft een terugdraaiscript en is niet automatisch op productie uitgevoerd
