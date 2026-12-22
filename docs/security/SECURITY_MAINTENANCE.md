# Onderhoud van de beveiliging

| Wanneer | Wat | Hoe |
|---|---|---|
| Elke week | Kijk naar Dependabot, mislukte CI en AI-verbruik | GitHub en Beheer |
| Elke week | Zoek in het log op `"kind":"security"` | hPanel → log. Let op veel `sign_in_failed`, `access_denied` of `rate_limited` |
| Elke week | Back-up, zolang je geen Supabase Pro hebt | DISASTER_RECOVERY.md |
| Elke maand | Beveiligingsadvies van Supabase | Supabase → Advisors |
| Elke maand | Wie heeft toegang? | Hostinger, Supabase, GitHub, Google, Meta, OpenAI, `platform_admins` |
| Elke maand | Kleine updates van pakketten | Dependabot, met geslaagde CI |
| Elk kwartaal | Nieuwe versie van `xlsx`? Met de hand controleren op cdn.sheetjs.com | `package.json`. Dependabot ziet dit pakket niet |
| Elk kwartaal | Hersteltest in een apart project | DISASTER_RECOVERY.md |
| Elk kwartaal | Restpunten en register bijwerken | REMAINING_ACTIONS.md, SECURITY_CHECKLIST.md |
| Elk half jaar | Eén draaiboek oefenen | INCIDENT_RESPONSE.md |
| Elk jaar | Sleutels vervangen | PRODUCTION_ACTIONS.md. Bij een lek direct |
| Elk jaar | Onafhankelijke beveiligingstest | Extern bureau |

## Kwetsbaarheden oplossen
Kritiek binnen 48 uur, hoog binnen 7 dagen, middel binnen 30 dagen, laag bij het kwartaalonderhoud.
Voer nooit `npm audit fix --force` uit. Werk één pakket tegelijk bij en draai alle controles.

## Bij elke wijziging
Gebruik de checklist in `.github/pull_request_template.md`. De vaste regels staan in `CLAUDE.md`.
```bash
npm test
```
```bash
npm run typecheck
```
```bash
npm run secrets
```
