# Snelheid en veiligheid van het wisselen tussen pagina's

Deze tests openen Mafix met een echte login en klikken van pagina naar pagina. De database en de inlogdienst zijn nagebootst op je eigen computer (`achterkant.mjs`), met verzonnen gegevens en vaste wachttijden. Er gaat niets naar buiten.

## Nodig

- Postgres 16 (`PGBIN` als die niet in `/usr/lib/postgresql/16/bin` staat).
- PostgREST 12 (één los programma, van GitHub). Geef het pad mee met `POSTGREST`.

## Starten

1. `POSTGREST=/pad/naar/postgrest node --experimental-strip-types tests/snelheid/achterkant.mjs` en laat dit draaien.
2. Zet deze instellingen, bouw en start de app op poort 3131:

```sh
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:5490 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test
export APP_URL=https://localhost:3441 OAUTH_ENCRYPTION_KEY=$(head -c 32 /dev/zero | base64)
export SUPABASE_SERVICE_ROLE_KEY=$(curl -s localhost:5490/test/info | node -pe 'JSON.parse(require("fs").readFileSync(0)).service')
npm run build && npx next start -p 3131
```

3. `npm run test:snelheid`.

## Wat staat waar

- `specs/veiligheid.spec.ts`: uitloggen, een ander op dezelfde browser, twee tabbladen, wisselen van werkruimte, ingetrokken toegang, verlopen sessie, vervalst koekje.
- `specs/wisselen.spec.ts`: snel klikken, terug en vooruit, trage server, even geen internet.
- `specs/doelen.spec.ts`: de snelheidsdoelen op pc en telefoon.
- `wissels.ts`: de meting zelf, met een tabel per pagina: `SOORT=pc RONDES=10 node --experimental-strip-types tests/snelheid/wissels.ts`.
- `sprong.ts`: laat zien welk onderdeel verspringt.
