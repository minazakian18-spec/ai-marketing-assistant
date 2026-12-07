# Startprompt voor een nieuwe Claude-sessie

Plak dit als eerste bericht in Claude Code, geopend in de projectmap:

---

Je werkt verder aan Mavix, een Nederlandstalige marketing-app voor kleine lokale zaken (restaurants, cafés, winkels). Lees eerst `CLAUDE.md`, `AGENTS.md` en daarna in `docs/OVERDRACHT.md` de secties "Stand december 2026" en "Werkafspraken met de eigenaar". Houd je strikt aan die werkafspraken (Nederlands, geen geheimen tonen, geen productie-migraties zonder toestemming, alleen pushen als ik "push" zeg).

Doe daarna:
1. `git pull` en `npm ci`; controleer dat `.env.local` bestaat (toon de inhoud niet).
2. Draai `npm test` en `npm run build` en meld kort of alles werkt.
3. Vat in 5 korte punten samen wat de huidige stand is en wat nog open staat.
4. Wacht dan op mijn volgende opdracht.

---
