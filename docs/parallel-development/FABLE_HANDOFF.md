# Fable-overdracht: product-, UX- en designronde (10 december 2026)

Branch: `feature/fable-product` (worktree `C:\Documents\mavix-fable`).
Basiscommit: `3a383e8` (Grote productupdate, op `feature/mavix-stripe-inspired-redesign`).
Commits van deze ronde: `071a2ea` (designsysteem), `ebe4f9a` (Integraties en Inbox), `67ae647` (Reviews, dashboard, kalender, bibliotheek, Social) en de commit van dit document.
Eindcommit: de laatste commit op `feature/fable-product` (`git log -1`), dit document inbegrepen.
Niet gepusht, niet gemerged, niets gedeployed, geen databasewijziging.

## 1. Welke verbeteringen zijn doorgevoerd

Het uitgangspunt was de inventarisatie uit fase 1 (drie verkenningsrapporten plus eigen doorlopen van alle hoofdpagina's in testmodus). Alleen wat echt kapot, dubbel of misleidend was, is aangepakt; werkende onderdelen zijn met rust gelaten.

- **Integraties**: per dienst staat vóór het koppelen in gewone taal waarvoor Mavix toegang vraagt. Instagram noemt nu ook publiceren (posts en stories), niet alleen DM's. Google Analytics heeft zijn eigen logo (was het Bedrijfsprofiel-logo). Onbereikbare code in de beheerdialoog (Gmail-leestoegang, testmail, Bedrijfsprofiel-locatiekeuze) is verwijderd; die diensten lopen via de Google-accountkaart.
- **Inbox**: Gmail stond in de kanaallijst als "Niet verbonden", terwijl e-mail bewust niet wordt ingelezen. Nu staat er "Lezen komt later". Het statusfilter (Alles, Open, Toegewezen aan mij, Afgehandeld) bestond in de code maar was nergens te bereiken; het zit nu in het lijstmenu, op elke schermbreedte. Een concept herschrijven kon op twee plekken (chips én toverstaf-menu); er is nog één rij chips onder de composer. Dubbele statusbadge en overbodige "Kanalen"-sectie uit het detailpaneel. Het menu viel achter de gesprekslijst (stapelvolgorde) en is gefixt.
- **Reviews**: de knop "Verbeter met Mavix" deed exact hetzelfde als "Beantwoorden" en is weg. Nieuwe snelle filter "Onbeantwoord" naast "Onbeantwoord met tekst". Tab heet "Alle reviews". De Brand Hub-voetnoot staat alleen nog bij tabs waar hij slaat op antwoorden. Dubbele "Integraties"-knop in de koptekst verwijderd (zijbalk heeft hem al). Geen AI-aanroep bij laden of filteren (was al zo, gecontroleerd).
- **Dashboard**: KPI's heten wat ze meten. "Bereik" was Search Console-vertoningen, "Actieve campagnes" was "deze maand aangemaakt", "Interacties" was e-mailopens plus klikken. Nu: "Vertoningen in Google", "Campagnes gestart (deze maand)", "E-mailinteracties", en bij reviews "Onbeantwoord (recent)" omdat dat op de 50 nieuwste reviews is gebaseerd.
- **Contentkalender**: "Instagram-story" stond op "binnenkort" terwijl de editor stories al ondersteunt, en Facebook ontbrak. Beide openen nu de bestaande editor via de URL-afspraak (zie §7).
- **Bibliotheek**: concepten werden allemaal als Instagram gelabeld; nu tonen ze platform (Instagram, Facebook, beide) en Post of Story. Nieuwe actie "Gebruiken in een post" op afbeeldingen opent de postwizard met die foto. `library.css` werd twee keer geïmporteerd.
- **Social**: de knop "Assist activeren" zette een instelling die nergens meer effect had; weg, net als teksten over "Auto Create".
- **Brand Hub**: de fotostap zei "20 foto's" terwijl de voortgang bij 5 al afvinkt; nu "minstens 5 (20 is ideaal)". "Automatische Instagram-posts" vervangen door wat Mavix echt doet.
- **Designsysteem**: zie §3.
- **Zoeken**: het zoekwoord "whatsapp" is bij de Inbox weggehaald; er is geen WhatsApp-kanaal.

## 2. Gewijzigde pagina's en componenten

| Gebied | Bestanden |
|---|---|
| Integraties | `src/app/(app)/account/integraties/page.tsx`, `src/components/account/facebook-page-card.tsx`, `src/app/account.css` |
| Inbox | `src/components/inbox/channel-rail.tsx`, `conversation-list.tsx`, `thread.tsx`, `context-panel.tsx`, `src/app/inbox.css`, `src/components/global-search.tsx` |
| Reviews | `src/components/review/live.tsx`, `live-card.tsx`, `workspace.tsx`, `bulk-reply.tsx`, `auto-reply-live.tsx` |
| Dashboard | `src/components/dashboard/overview.tsx`, `reviews-snapshot.tsx`, `src/app/dashboard-agent.css` |
| Kalender | `src/lib/calendar/planning.ts`, `src/components/calendar/plan-menu.tsx`, `detail-panel.tsx` |
| Bibliotheek | `src/components/library/drafts.tsx`, `file-tile.tsx`, `src/app/(app)/library/page.tsx` |
| Social | `src/components/instagram/workspace.tsx`, `queues.tsx`, `carousel-studio.tsx`, `src/components/post-wizard/wizard.tsx`, `src/components/studio/ideas-board.tsx` |
| Brand Hub | `src/lib/brand-strategy.ts`, `src/components/brand-hub/brand-hub.tsx` |
| Thema | `src/app/app-theme.css` |
| Overig | `src/components/account/account-menu.tsx`, `ai-preferences.tsx`, `src/components/ads/ads-dashboard.tsx`, `ads-module.tsx` (alleen icoon) |

## 3. Designbeslissingen

- `app-theme.css` blijft het canonieke tokenbestand. Componenten die nog oudere namen gebruikten (`--app-border`, `--app-border-strong`, `--app-text-2`, `--app-surface`, `--app-radius-lg`, `--app-shadow-sm`, `--app-shadow-md`) krijgen aliassen naar de canonieke tokens, zodat ze niet meer op browserstandaarden terugvallen.
- De Agent-kaart op het dashboard is vlak (lichte accentachtergrond, 1px accentlijn) in plaats van een gradiënt; dat sluit aan op de rest van de app.
- Sparkles-iconen staan alleen nog waar ze een AI-actie markeren (knoppen die Mavix iets laten schrijven). Decoratieve exemplaren bij koppen, labels en meldingen zijn weg.
- Het breekpunt waarop de integratierij de status en knop onder de tekst zet is 900px (was 640/650px), omdat op een tablet met zijbalk de tekstkolom anders te smal wordt. Beide bestanden (`account.css` en `app-theme.css`) gebruiken nu hetzelfde breekpunt.
- Lijstkoppen met een menu (`.ib-list-head`) hebben een eigen stapelcontext; de geanimeerde rijen eronder hebben een transform en schoven anders over het menu.
- Twaalf ongebruikte bestanden zijn verwijderd (zie §6). Dat is gecontroleerd met de typechecker en een import-zoektocht; niets verwijst er nog naar.

Niet gedaan, wel aanbevolen (zie §13): de vijftien globale CSS-lagen samenvoegen, de dubbele inklapregels voor de zijbalk in `navigation.css` en `soft.css` samenvoegen, één segmented-control-component (er zijn er veertien), één lege-staat-component, en de controlehoogte (32 vs 36px) gelijktrekken.

## 4. Nieuwe functionaliteit

- Inbox: statusfilter in het lijstmenu; herschrijf-chips onder de composer zodra er tekst staat (ook bij eigen tekst, niet alleen bij een AI-voorstel).
- Reviews: snelle filter "Onbeantwoord".
- Kalender: "Instagram-story" en "Facebook-post" als werkende planopties.
- Bibliotheek: "Gebruiken in een post" op afbeeldingen; wizard accepteert een foto uit de bibliotheek via `?media=`.
- Integraties: uitleg "waarvoor Mavix toegang vraagt" per dienst, gestuurd door een nieuw optioneel veld `access` in de integratielijst en een vaste tekst op de Facebook-kaart.

## 5. Hergebruikte componenten

`Menu` (lijstmenu Inbox), `BrandIcon`/`PlatformLogo`, `FacebookLogo`/`InstagramLogo` uit `brand-logos`, `PageLayout`, `EmptyState`, de bestaande `CreateStudio`/`PostWizard` editors (kalender en bibliotheek sturen er alleen naartoe), `mediaRef` voor bibliotheekverwijzingen. Er zijn geen nieuwe UI-componenten toegevoegd.

## 6. Gewijzigde en verwijderde bestanden

Gewijzigd: zie §2 plus `src/app/app-theme.css`, `src/app/account.css`, `src/app/inbox.css`, `src/app/dashboard-agent.css`, `tests/calendar-planning.test.mjs`.

Verwijderd (ongebruikt sinds de update van 10 december):
`src/app/dashboard.css`, `src/components/dashboard-review.tsx`, `src/components/dashboard/content-sections.tsx`, `quick-actions.tsx`, `new-content-menu.tsx`, `src/components/review/inbox.tsx`, `review-card.tsx`, `src/components/account/integration-health.tsx`, `src/components/instagram/autopilot.tsx`, `readiness.tsx`, `brand-assets.tsx`, `src/components/brand/brand-voice.tsx`.

## 7. Frontend- en backendcontracten

### Kalender naar Social (bestaand contract, uitgebreid)

`/social?tab=assist&type=Post|Story[&platform=facebook]&date=YYYY-MM-DD[&time=HH:mm]&source=calendar`
`/email?tab=assist&date=YYYY-MM-DD[&time=HH:mm]&source=calendar`

Nieuw: `type=Story` (Instagram-story) en `type=Post&platform=facebook` (Facebook-post). Beide worden in `src/lib/calendar/planning.ts` opgebouwd en door `src/components/instagram/workspace.tsx` gelezen.

### Bibliotheek naar postwizard (nieuw)

`/social?tab=assist&media=/api/library/media/<fileId>`

De wizard accepteert alleen verwijzingen die met `/api/library/media/` beginnen; andere waarden worden genegeerd.

### Video Studio (bestaande backend, hier gedocumenteerd als contract voor de UI)

Alle routes vereisen een ingelogde werkruimte; antwoorden zijn `Cache-Control: no-store`.

| Stap | Route | Request | Response |
|---|---|---|---|
| Modelcatalogus | geen route; `VIDEO_MODELS` in `src/lib/media-models.ts` wordt in de client gebundeld | – | per model: id, label, duur-, resolutie- en beeldverhoudingopties, of het beeld/video-invoer accepteert |
| Beschikbaarheid en tegoed | `GET /api/media/status` | – | `{ credits, video: boolean, voice: boolean, merge: boolean }` (video = Higgsfield geconfigureerd; voice staat uit) |
| Schatting | `POST /api/media/estimate` | `{ kind: "video" \| "voice", input }` | `{ credits, reserve, basis, final: false }` |
| Upload (beeld/video-invoer) | `POST /api/library/files` | multipart `files[]`, optioneel `albumId`, `kind`; max 20 bestanden van 50 MB | bibliotheekbestanden met `id` |
| Starten | `POST /api/media/jobs` | `{ kind: "video" \| "voice" \| "merge", input, idempotencyKey, title? }` | `202 { job }` |
| Lijst | `GET /api/media/jobs?kind=video` | – | `{ jobs: PublicJob[] }` |
| Status | `GET /api/media/jobs/{id}` | – | `{ job: PublicJob }` |
| Annuleren | `POST /api/media/jobs/{id}/cancel` | – | `{ job }` |
| Resultaat | `PublicJob.url` (voorvertoning) en `PublicJob.fileId` | – | – |
| Download | `GET /api/library/files/{fileId}/download` | – | bestand |
| Webhook (provider) | `POST /api/media/webhooks/higgsfield` | door Higgsfield | – |

`input` voor video (`cleanVideoInput`): `model`, `prompt` (max 2000), optioneel `duration`, `resolution`, `aspectRatio`, `audio`, `cfgScale`, `negativePrompt` (max 500), `promptOptimizer`, `imageFileId`, `imageFileIds` (max 9), `videoFileId`. Alleen velden uit het schema van het gekozen model worden meegenomen.

`PublicJob`: `id`, `kind`, `model`, `status` (`queued`, `processing`, `completed`, `failed`, `cancelled`), `title`, `settings`, `estimateCredits`, `reservedCredits`, `chargedCredits`, `error`, `fileId`, `url`, `createdAt`, `finishedAt`.

De Video Studio-UI is in deze ronde niet gewijzigd; dit contract is de basis voor het gedeelde editorontwerp uit fase 9. Er zijn geen betaalde generaties gestart.

## 8. Afhankelijkheden van Codex

Geen harde afhankelijkheden. Twee punten raken het Codex-domein (`audit/codex-engineering`) en zijn bewust niet door mij aangepast:

- Inbox-Gmail: de backend levert het Gmail-kanaal mee in `/api/inbox`; de UI filtert het weg. Als Codex e-mail lezen toevoegt, verwijdert de UI alleen de filterregel in `inbox-view.tsx` en de tekst "Lezen komt later" in `channel-rail.tsx`.
- Reviews-dashboardkaart: "Onbeantwoord (recent)" is gebaseerd op `pageSize=50`. Een telling over alle reviews vraagt een backendveld.

## 9. Mogelijke mergeconflicten

- `src/app/app-theme.css`: tokenaliassen bovenaan de `.app-shell`-tokens en het breekpunt van `.int-row` (640 naar 900px).
- `src/app/inbox.css`: de regel die `.ib-filter-menu` op desktop verborg is verwijderd; twee nieuwe regels onderaan.
- `src/app/account.css`: breekpunt 650 naar 900px; `.int-why` onderaan.
- `src/components/inbox/thread.tsx`: het `Wand2`-menu is weg en het chipsblok is verplaatst naar onder de AI-melding. Een branch die het toverstaf-menu aanpast, conflicteert hier.
- `src/app/(app)/account/integraties/page.tsx`: `sendTest`, `locations` en de Gmail/Bedrijfsprofiel-takken zijn verwijderd (zo'n 90 regels).
- De twaalf verwijderde bestanden: een branch die ze nog aanpast, krijgt een modify/delete-conflict. Ze werden nergens geïmporteerd.
- `tests/calendar-planning.test.mjs`: de verwachte lijst planopties is uitgebreid.

## 10. Tests

Uitgevoerd op de eindstand van de code (voor het schrijven van dit document):

| Controle | Resultaat |
|---|---|
| `npm test` | 555 tests, 0 fouten |
| `npx tsc --noEmit -p .` | 0 fouten |
| `npx eslint src tests` | 0 fouten, 18 waarschuwingen (alle bestaand, onder meer `app-shell.tsx`) |
| `npm run build` | geslaagd, 110 statische pagina's |

Niet uitgevoerd: end-to-end-tests met een echt account (geen live koppelingen gebruikt, geen echte berichten, posts of generaties), performancemetingen, en de tests van de Codex-branch.

## 11. Screenshots en visuele controle

Gecontroleerd in de ingebouwde browser op een productiebuild (`next start`, poort 3110, testmodus via cookie `mavix-local-demo=1`), op 1920, 1440, 768 en 375/390 px. 1280 en 1024 zijn alleen op de Integraties- en Inbox-pagina's bekeken via de tussenliggende breedtes van het paneel; daar zijn geen afwijkingen gezien, maar ze zijn niet apart vastgelegd.

Gezien en in orde: Integraties (uitleg per dienst, logo's, wrap onder 900px), Inbox (Gmail-tekst, filtermenu op desktop en mobiel, statusfilter werkt: "Afgehandeld" toont alleen het afgehandelde gesprek), Reviews (filters, geen dubbele knoppen), Dashboard (nieuwe KPI-labels), Kalender ("Plannen"-menu met vijf werkende opties; story- en Facebook-links landen in "Nieuwe story" en "Nieuwe Facebook-post").

Niet visueel gecontroleerd: de Bibliotheek-acties (de bibliotheek vraagt een echt account; in testmodus is er geen bestandenlijst) en de herschrijf-chips in de Inbox (AI-voorstellen zijn in testmodus geblokkeerd, dus de chips verschijnen daar niet). Beide zijn wel door de typechecker en de build gegaan.

Screenshots zijn niet in de repository opgeslagen (geen binaire bestanden toegevoegd).

## 12. Externe blokkades

- Meta App Review (Instagram/Facebook publiceren en DM's): zie `docs/META_APP_REVIEW.md`.
- Higgsfield-sleutel en tegoed voor Video Studio: zie `docs/HIGGSFIELD_SETUP.md`.
- Gmail lezen in de Inbox: vereist een restricted Google-scope en verificatie; bewust niet gebouwd.
- ElevenLabs: niet geïntegreerd (conform opdracht).

## 13. Openstaande punten

Bewust niet gedaan in deze ronde, aanbevolen volgorde:

1. **Video Studio gedeelde editor** (fase 9): één editorcomponent dat uit `VIDEO_MODELS` de beschikbare velden afleidt, met het contract uit §7. Vraagt een dag; raakt `src/components/media/*`.
2. **CSS-lagen samenvoegen**: vijftien globale CSS-bestanden, waarvan `navigation.css` en `soft.css` elkaar tegenspreken bij de ingeklapte zijbalk (werkt wel). `.page-heading`-regels zijn dood.
3. **Eén segmented control en één lege staat**: veertien varianten van tab-/schakelknoppen en meerdere lege-staat-klassen; een gedeelde component en gelijke controlehoogte (36px).
4. **Testbanner op 768 tot 1024px** valt deels achter de zijbalk (bestaand, niet door deze ronde veroorzaakt).
5. **Google Ads**: onderscheid tussen klikken, vertoningen, conversieacties, gemeten verkopen en omzet is in de tabs aanwezig; een expliciete uitleg per cijfer op het Overzicht-tabblad ontbreekt nog.
6. **Onboarding** (fase 13): "welk account kies ik" en "opnieuw verbinden" staan nu als tekst bij Integraties; een stap-voor-stap-wizard voor eerste gebruik is er niet.
7. **Reviews-telling** over alle reviews op het dashboard (backendveld nodig, zie §8).

## 14. Aanbevelingen voor integratie

- Merge `feature/fable-product` na `audit/codex-engineering`, of andersom met de conflictpunten uit §9 in de hand; de conflicten zijn klein en lokaal.
- Laat `app-theme.css` als laatste CSS-laag staan; de aliassen bovenaan de `.app-shell`-tokens moeten vóór alle componentregels komen.
- Draai na de merge `npm test`, `npx tsc --noEmit -p .` en `npm run build`; controleer Integraties op 768px en het Inbox-lijstmenu op desktop.
- `next-env.d.ts` en `AGENTS.md` worden door `next dev` herschreven; niet meecommitten.

## 15. Werkwijze en grenzen

Gewerkt in de eigen worktree, niet in de Codex-worktree, zonder branchwissel, zonder reset/clean/force-push, zonder wijzigingen aan middleware, authenticatie, provider-adapters, usage ledgers, RLS of gedeelde server-infrastructuur. SEO Intelligence is inhoudelijk niet aangeraakt. Er zijn geen prijzen, zoekvolumes, conversies of omzetcijfers verzonnen en geen testresultaten bedacht.
