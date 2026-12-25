# Computertests

Dezelfde voorbeeldgegevens als de telefoontests (`tests/mobiel`). Elk verzoek wordt afgevangen: er wordt niets verstuurd, geplaatst, betaald of verwijderd.

```bash
npm run build
```

```bash
npm run test:computer
```

| Bestand | Controleert |
|---|---|
| `schermen` | elk scherm op 1024 (menu open en dicht), 1280, 1440 en 1920: niets buiten beeld of over elkaar, geen fouten |
| `toetsenbord` | elk scherm in licht, donker en paars met axe (WCAG A en AA), en 45 keer Tab: de gekozen knop is altijd zichtbaar |
| `taken` | de zes volledige taken, slepen in de kalender, Escape, weggaan bij niet-opgeslagen werk, "Opnieuw proberen", snel klikken, terug en vooruit, en herladen na een update |
