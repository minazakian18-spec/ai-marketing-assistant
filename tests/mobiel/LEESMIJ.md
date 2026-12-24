# Telefoontests

Alles draait op voorbeeldgegevens. De tests vangen elk verzoek af: er wordt niets verstuurd, geplaatst, betaald of verwijderd.

```bash
npm run build
```

```bash
npm run test:mobiel
```

Heb je nog geen testbrowsers, installeer die dan één keer met `npx playwright install chromium webkit`.

| Bestand | Controleert |
|---|---|
| `specs/schermen` | elk scherm op zes formaten: niet zijwaarts schuiven, niets buiten beeld of over elkaar, knoppen van 44 pixels, velden van 16 pixels, geen fouten |
| `specs/vensters` | drukt op elke knop en meet elk venster, menu en tabblad dat verschijnt |
| `specs/toestanden` | elk scherm leeg, ladend en met een fout |
| `specs/taken` | de zes volledige taken uit de opdracht, plus de terugknop, draaien, Vraag Mafix en de kalender |
| `specs/terugknop` | de terugknop bij menu's, vensters, stappen en formulieren met getypte tekst |
| `specs/computerfouten` | kleine fouten op de computer die hersteld zijn |
| `specs/toegankelijk` | WCAG A en AA met axe |
| `specs/snelheid` | traag netwerk en trage processor (alleen Chromium) |
| `specs/gelijk` | telefoonversie en marketingsite zijn gelijk aan een andere versie |

De vergelijking draait alleen als je een tweede versie start, bijvoorbeeld `main` in een eigen map op poort 3132:

```bash
BASIS=http://localhost:3132 npm run test:mobiel -- gelijk --project chromium
```

- `schermen.ts` is de lijst van alle schermen. Zet een nieuw scherm hierin, dan wordt het overal meegenomen.
- `nabootsing.ts` geeft de nagemaakte antwoorden van de server.
- `https.ts` zet een tijdelijke https-verbinding voor de app. WebKit heeft die nodig omdat de app onveilige verzoeken weigert.
- Met `FOTOS=/pad` bewaren `vensters` en `toestanden` een foto van alles wat ze openen.
