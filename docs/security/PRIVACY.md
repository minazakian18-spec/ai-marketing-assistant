# Privacy: overzicht van gegevens

Dit is een technisch overzicht. Het is **geen** verklaring dat Mafix aan de AVG voldoet. Dat moet een deskundige beoordelen.

| Gegevens | Doel | Opslag | Gaat naar | Bewaren nu | Verwijderen |
|---|---|---|---|---|---|
| Account (naam, e-mail, telefoon, foto) | Inloggen en contact | Supabase | — | Tot verwijdering | Op verzoek, handmatig door Mafix |
| Bedrijfsgegevens en content | De dienst leveren | Supabase | OpenAI, wat nodig is per AI-verzoek | Tot verwijdering | In de app, of met de werkruimte |
| Contacten van de klant | Marketing van de klant | Supabase | Resend bij een campagne | Tot verwijdering | In de app; afmelding blijft als hash bewaard |
| Nieuwsbrief en toestemming | Bewijs van toestemming | Supabase | — | Geen vaste termijn | Handmatig |
| Berichten (Instagram, Facebook) | Klanten antwoorden | Supabase | OpenAI bij een voorstel | Geen vaste termijn | Met de werkruimte |
| Google-reviews | Beantwoorden | Supabase (kopie) | OpenAI bij een voorstel | **Blijft staan na ontkoppelen** | Met de werkruimte |
| Agenda, zoekcijfers, advertentiecijfers | Inzichten | Grotendeels direct bij Google gelezen | — | Kort of tot ontkoppelen | Ontkoppelen |
| Bestanden | Bibliotheek | Supabase Storage (privé) | Meta bij publiceren; Higgsfield bij video | Tot verwijdering | In de app |
| Tokens van koppelingen | Verbinding | Supabase, versleuteld | Google of Meta | Tot ontkoppelen | Direct bij ontkoppelen |
| Logboek (audit) | Veiligheid | Supabase | — | Geen vaste termijn | Nog te bepalen |
| AI-gebruik | Kosten bewaken | Supabase, alleen aantallen | — | Geen vaste termijn | Nog te bepalen |

Verwerkers: Supabase, Hostinger, OpenAI, Google, Meta en, als ze zijn ingesteld, Resend, Higgsfield, ElevenLabs, Twilio en Stripe.
Een deel verwerkt mogelijk buiten de EU. Controleer per leverancier de regio en het contract.

## Wat technisch werkt
Gegevens inzien, wijzigen en downloaden (nu ook lidmaatschappen, AI-gebruik en eigen activiteit), koppelingen verbreken met intrekken bij Google, afmelden voor e-mail, werkruimte deactiveren en verwijdering aanvragen.

## Nog open
1. **Reviewkopieën.** De privacyverklaring zegt dat reviews alleen bewaard blijven zolang de koppeling actief is. De code verwijdert de kopie niet bij ontkoppelen. Kies: kopie wissen bij ontkoppelen (advies) of de tekst aanpassen. Omdat dit klantgegevens wist, is het niet zonder akkoord ingebouwd.
2. **Bewaartermijnen.** Voorstel: audit 12 maanden, AI-gebruik 24 maanden, berichten 24 maanden, gedeactiveerde werkruimte 30 dagen.
3. **Definitief verwijderen** is handwerk.
4. **Export** bevat geen berichten en geen bestanden.

## Vragen voor een jurist
- Zijn de verwerkersovereenkomst en de lijst met subverwerkers volledig?
- Welke grondslag geldt voor contacten die klanten importeren?
- Is een DPIA nodig voor AI met berichten en reviews?
- Zijn doorgifte buiten de EU en de afspraken met OpenAI goed geregeld?
- Voldoen cookies en privacyteksten, ook aan de regels van Google en Meta?
