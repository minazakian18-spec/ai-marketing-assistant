# Video Studio: Higgsfield instellen

Stand 12 december 2026 (API-documentatie opnieuw nagelopen op 12 december: eindpunten, velden, statussen en terugbetaling kloppen met de code). Video Studio zit in Content Studio (tab "Video Studio", adres `/media`) en draait alleen op Higgsfield. ElevenLabs (voice-overs) staat uit en blijft uit tot de eigenaar besluit het aan te bieden (`MEDIA_VOICE=on`).

Tijdens de ontwikkeling is geen betaalde generatie gestart. Alle tests gebruiken een nagebootste Higgsfield.

## 1. Wat de eigenaar moet doen

1. **Account en API-sleutel.** Maak op `cloud.higgsfield.ai` een account aan en kies onder API keys "Create". Je krijgt een Key ID en een Secret; het Secret zie je maar één keer.
2. **Tegoed.** Higgsfield werkt met vooraf gekocht tegoed. Zet bij Higgsfield een laag tegoed en, als dat kan, een automatische aanvulling uit, zodat een fout nooit veel kost.
3. **Variabelen op de Node-host (Hostinger volgens de overdracht)** (alleen server, nooit `NEXT_PUBLIC_`):
   - `HF_API_KEY_ID`: de Key ID.
   - `HF_API_KEY_SECRET`: het Secret.
   - `HF_WEBHOOK_SECRET` (optioneel): begint met `whsec_`. Zonder dit vraagt Mafix zelf elke paar seconden de status op. Webhooks gebruikt Mafix alleen als `APP_URL` met https begint. Webhook-adres: `https://<APP_URL>/api/media/webhooks/higgsfield`.
4. **Migratie.** Valideer `supabase/migrations/20261211090000_media_credits.sql` en de opvolgende engineeringmigratie eerst in staging. Die maakt de tabellen voor credits, jobs en het grootboek. Zonder deze migratie toont Video Studio "Video Studio wordt nog ingericht." Test daarna met `supabase/tests/media_credits_selftest.sql`.
5. **Aanzetten in Beheer.** Zet bij `/beheer` (Video & Voice) betaalde generatie aan en controleer de instellingen (zie §3). Standaard staat alles uit.
6. **Eerste test door de eigenaar zelf.** Kies het kortste en goedkoopste model (bijv. Hailuo 2.3, 6 sec, 768p). Controleer daarna in Beheer of de gerekende credits overeenkomen met wat Higgsfield in rekening bracht.

## 2. Hoe Mafix Higgsfield aanroept

Bron: de officiële API-documentatie van Higgsfield (`docs.higgsfield.ai`).

- Basisadres `https://api.higgsfield.ai`, header `Authorization: Key <ID>:<SECRET>`.
- **Prijs vooraf:** `POST /estimate/{model}` geeft `{ usd }`. Mafix vraagt dit vóór elke generatie op en toont de credits in het bevestigingsvenster.
- **Starten:** `POST /{model}` met de instellingen. Je krijgt een `request_id` terug.
- **Status:** `GET /requests/{id}/status` (queued, in_progress, completed, failed, nsfw, canceled), of via de webhook.
- **Annuleren:** `POST /requests/{id}/cancel` (alleen zolang de job in de wachtrij staat).
- **Eigen foto of video:** `POST /files/generate-upload-url` geeft een upload-adres. Mafix zet het bestand daar neer en geeft het openbare adres aan het model.
- Bij een bevestigde mislukte, afgekeurde of geannuleerde job gebruikt Mafix de bestaande terugbetaalregel. Verifieer die per model tegen de providerfactuur. Time-outs of ontbrekende aanvraag-ID kunnen nog kosten hebben. De reservering blijft dan open.
- Het resultaat wordt in de Mediabibliotheek van de workspace opgeslagen. Het adres van Higgsfield verloopt, dus Mafix bewaart een eigen kopie.
- **Opruimen:** zodra de kopie in de Bibliotheek staat en de credits zijn afgerekend, verwijdert Mafix de aanvraag bij Higgsfield (`DELETE /requests/{id}`): prompt en bestanden staan dan niet meer 7 dagen bij Higgsfield. Lukt dat niet, dan verwijdert Higgsfield ze zelf na 7 dagen.
- **In Content Studio:** bij een klare video kies je "In Content Studio". Mafix maakt er één concept van (geen dubbele bij een tweede klik). Daar schrijf je de tekst, kies je een moment (dan staat hij in de kalender) en download je de video. Mafix plaatst video nog niet zelf op Instagram of Facebook; dat staat er ook zo bij.

## 3. Werkstromen in Video Studio

| Werkstroom | Wat het doet | Modellen |
|---|---|---|
| AI Video Generator | Video vanuit een beschrijving | Kling 2.5 Turbo Pro, Hailuo 2.3, Seedance 2.0, Cinema Studio 4.0 |
| Image to Video | Een foto laten bewegen | Kling 2.5 Turbo Pro, Hailuo 2.3 (image-to-video) |
| Social Media Reels | Staand 9:16 voor Reels en Stories | Seedance 2.0, Cinema Studio 4.0 (beeldverhouding vast op 9:16) |
| AI Commercials | Korte brief → Mafix schrijft een prompt (1 AI-credit) → je past hem aan → pas daarna betaald genereren | Kling, Seedance, Cinema Studio |
| Cinema Studio | Filmische shots met camerabeweging, lens en tempo | Cinema Studio 4.0 |
| AI Video Editor | Beweging uit een video (MP4, minstens 4 seconden) overnemen op één tot acht eigen foto's. | Motion transfer (Genjutsu) |

- De instellingen passen zich aan het gekozen model aan: alleen de duur, resolutie, beeldverhouding en camera-opties die dat model ondersteunt.
- Cinema Studio 4.0 accepteert geen "auto"-waarden. Mafix stuurt camera, lens en tempo daarom alleen mee als je ze kiest.
- Vóór elke betaalde generatie verschijnt een bevestigingsvenster met het aantal credits. Zonder klik op "Bevestigen" start er niets.
- "Video bewerken" en "verlengen" (Seedance 2.5, Kling O3) zijn in de documentatie van Higgsfield te vinden, maar nog niet in Mafix ingebouwd. Video Studio toont ze niet.

## 4. Credits en veiligheid

Alle bedragen staan in Beheer (`media_settings`). Ze zijn voorlopig; de eigenaar bepaalt de echte prijzen.

| Instelling | Standaard | Betekenis |
|---|---|---|
| Betaalde generatie | uit | Niets kost geld tot een beheerder dit aanzet |
| Credits per maand | Starter 150 · Professional 400 · Business 1000 | Tegoed per abonnement |
| Euro per credit | € 0,05 | Doel: maximale directe API-kosten per credit |
| Veiligheidsmarge | 1,25× | Voor wisselkoers en prijswijzigingen |
| Daglimiet per workspace | 200 credits | 0 = geen daglimiet |
| Maandbudget voor alle workspaces samen | $ 50 | Daarboven start niemand meer een generatie |
| Gelijktijdige jobs per workspace | 3 | Voorkomt dat één klant de wachtrij vult |
| Plafond zonder prijsopgave | $ 0,40 per seconde | Voor modellen die Higgsfield niet vooraf kan prijzen. Cinema Studio start zonder prijsopgave helemaal niet. |

Zo werkt een generatie:
1. **Reserveren.** Mafix reserveert de maximale prijs in credits in de database, in één transactie met een vergrendelde regel. Twee tabbladen tegelijk kunnen het saldo dus niet onder nul brengen.
2. **Afrekenen.** Na afloop rekent Mafix de echte prijs, nooit meer dan gereserveerd. Het verschil gaat terug naar het saldo.
3. **Terugboeken.** Bij een fout, afkeuring of annulering wordt alles teruggeboekt. Elke boeking staat in het grootboek met wie het deed en het saldo erna.
4. **Idempotent.** Elke aanvraag heeft een `Idempotency-Key`. Dubbelklikken of opnieuw versturen start geen tweede betaalde job.
5. **Workspace altijd van de server.** De workspace komt uit de sessie op de server, nooit uit wat de browser meestuurt.
6. **Geheimen blijven geheim.** Sleutels en tokens komen niet in de browser of in logs.

## 5. Voorwaarden en privacy

- De voorwaarden van Higgsfield (§12.1) staan commercieel gebruik van gegenereerde video's toe zolang het account betaald is. Lees ze zelf na vóór de lancering.
- Higgsfield kan invoer gebruiken om modellen te trainen. In de voorwaarden (§7.2) staat hoe je daar bezwaar tegen maakt. Doe dat voordat klanten eigen foto's uploaden.
- Zet Higgsfield als verwerker in het privacybeleid. Vraag om een verwerkersovereenkomst als klanten herkenbare personen uploaden.
- Mafix laat klanten geen video's maken van echte, herkenbare personen zonder toestemming. Higgsfield keurt zulke verzoeken deels zelf af (status nsfw; de credits gaan dan terug).

## 6. ElevenLabs (staat uit)

De code voor voice-overs bestaat nog, maar is uitgeschakeld:
- Zonder `MEDIA_VOICE=on` doet Mafix geen enkele aanroep naar ElevenLabs, ook niet als `ELEVENLABS_API_KEY` gezet is.
- De tabs "Voice-over" en "Samenvoegen" zijn dan verborgen.
- Zet het pas aan na een eigen besluit en een betaald ElevenLabs-abonnement (nodig voor commercieel gebruik).

## 7. Problemen oplossen

| Melding | Oorzaak | Oplossing |
|---|---|---|
| "Video Studio wordt nog ingericht." | Migratie ontbreekt | §1 stap 4 |
| "Video Studio staat nog uit." | Betaalde generatie staat uit in Beheer | §1 stap 5 |
| "De videoprovider is nog niet gekoppeld." | `HF_API_KEY_ID` of `HF_API_KEY_SECRET` ontbreekt | Variabelen zetten en opnieuw deployen |
| "Je media-credits zijn op." | Maandtegoed op | Wachten op de nieuwe maand of tegoed toekennen in Beheer |
| "Je hebt de daglimiet voor media-credits bereikt." | De workspace gebruikte de daglimiet | Morgen opnieuw, of de limiet in Beheer verhogen |
| "Je credits zijn teruggezet" | Higgsfield weigerde of faalde | Prompt aanpassen. De credits staan al terug. |
| Job blijft op "bezig" | Webhook komt niet aan | Mafix vraagt de status zelf op. Controleer `HF_WEBHOOK_SECRET` en `APP_URL`. |
