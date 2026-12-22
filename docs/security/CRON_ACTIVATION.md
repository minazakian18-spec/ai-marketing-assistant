# Geplande taken activeren

**Status: niet actief.** Er zijn geen cronjobs en `CRON_SECRET` ontbreekt in productie (gecontroleerd op 22 december 2026).
Deze stappen vragen apart akkoord van de eigenaar. Begin pas na de beveiligingsupdate (PA-07).

1. Maak op je eigen computer een geheim van minstens 32 tekens: `openssl rand -hex 32`. Deel het met niemand.
2. hPanel → Node.js → omgevingsvariabelen → `CRON_SECRET`. Start een nieuwe build.
3. hPanel → File Manager → thuismap (dus niet in `public_html`): map `.mafix`, bestand `cron-header` met één regel `Authorization: Bearer <geheim>`. Rechten 600.
4. Doe eerst een proefrun: `/api/cron/publish?dryRun=reviews`. Die maakt geen AI-teksten en plaatst niets. Bekijk de uitvoer samen.
5. Maak na akkoord de taken voor publiceren, e-mail en contacten. De precieze regels staan in `MAFIX_HANDOVER.md`.
6. De taak voor reviews vraagt daarna nog een **apart** akkoord.

Beveiliging die al is ingebouwd:
- Een geheim korter dan 32 tekens wordt geweigerd.
- Dezelfde taak start hoogstens één keer per 4 minuten.
- Toegang, toestemming en goedkeuring worden op het moment van uitvoeren opnieuw gecontroleerd.
- De noodschakelaar "Achtergrondtaken" stopt alles.

Telepizza: alle sterren blijven op goedkeuring. De oude reviews en de startdatum blijven zoals ze zijn.

Stoppen: verwijder de cronjobs in hPanel, of zet de noodschakelaar uit, of haal `CRON_SECRET` weg.
