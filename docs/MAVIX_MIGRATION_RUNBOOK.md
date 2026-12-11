# Mavix — migration runbook (release/mavix-refinement)

Status: **definitief voor lokaal en staging**. Op productie alleen na expliciete goedkeuring van de eigenaar, met een backup vooraf. Dit runbook voert zelf niets uit.

## 1. Uitgangspunt

- Productie draait (volgens `docs/OVERDRACHT.md`, 10 december 2026) zonder de vier migraties van 9–11 december. De drie engineering-migraties van 11 december komen daar bovenop.
- Alle zeven bestanden zijn idempotent (`create table if not exists`, `create or replace function`, `create index if not exists`). Twee keer draaien is veilig. Geen enkel bestand verwijdert data.
- De code op `release/mavix-refinement` **verwacht** de nieuwe RPC's. Zonder `ai_budget_snapshot` geeft elke AI-aanroep 503 ("AI is tijdelijk niet beschikbaar"); zonder `save_workspace_with_unsubscribes` geeft een werkruimte-opslag die een contact uitschrijft 503. Daarom: **migraties vóór of tegelijk met de code-deploy**, nooit erna.

## 2. Volgorde (chronologisch, één transactie per bestand)

| # | Bestand | Wat | Afhankelijk van | Risico |
|---|---------|-----|-----------------|--------|
| 1 | `20261209120000_contact_sources.sql` | Tabellen `contact_sources`, `contact_source_items` (+RLS, indexen, trigger) | bestaande `workspaces` | Laag: alleen nieuwe tabellen |
| 2 | `20261209150000_facebook_page_provider.sql` | Check-constraint op `integration_connections.provider` uitgebreid met `facebook` | — | Laag: constraint drop + recreate; bestaande rijen blijven geldig |
| 3 | `20261210090000_review_cache.sql` | Tabellen `google_reviews`, `google_review_sync` (+RLS, indexen) | — | Laag. Let op gedragsverandering: bestaande klanten met auto-antwoord krijgen daarna ook voor 1–3★ AI-concepten ter goedkeuring (kost AI-credits) |
| 4 | `20261211090000_media_credits.sql` | Tabellen `media_settings`, `media_credit_accounts`, `media_jobs`, `media_credit_ledger`, `media_webhook_events`; functies `media_grant`, `media_reserve` (eerste versie), e.a. | — | Middel: eerste financiële tabellen; zelftest beschikbaar |
| 5 | `20261211100000_ai_budget_snapshot.sql` | Index `ai_usage_budget_created_idx`; functie `ai_budget_snapshot(uuid,uuid,timestamptz,timestamptz,timestamptz,timestamptz)` (service_role) | `ai_usage` (bestaand) | Laag, maar **vereist door de code** |
| 6 | `20261211101000_workspace_consent_save.sql` | Functie `save_workspace_with_unsubscribes(uuid,bigint,jsonb,jsonb)` (service_role) | `business_profiles`, `newsletter_subscribers`, `newsletter_consent_events`, `email_suppressions` (bestaand) | Laag, **vereist door de code** |
| 7 | `20261211102000_media_budget_exposure.sql` | Vervangt `media_reserve` (blootstelling van onopgeloste jobs telt over maandgrenzen mee) | #4 | Middel: wijzigt de budgetberekening van video-jobs |

## 3. Stappen op lokaal/staging

1. Backup of restore-punt maken (Supabase: Database → Backups, of `pg_dump`).
2. Bestanden 1 t/m 7 in bovenstaande volgorde uitvoeren in de SQL-editor of met `psql -f`.
3. Controleren:
   ```sql
   select proname from pg_proc where proname in ('ai_budget_snapshot','save_workspace_with_unsubscribes','media_reserve','media_grant');
   select has_function_privilege('authenticated','public.ai_budget_snapshot(uuid,uuid,timestamptz,timestamptz,timestamptz,timestamptz)','execute'); -- moet false zijn
   select has_function_privilege('authenticated','public.save_workspace_with_unsubscribes(uuid,bigint,jsonb,jsonb)','execute'); -- moet false zijn
   select to_regclass('public.contact_sources'), to_regclass('public.google_reviews'), to_regclass('public.media_jobs');
   ```
4. Zelftests draaien (beide in een transactie, rollen alles terug; **nooit op productie**):
   ```sh
   psql "$STAGING_DATABASE_URL" -f supabase/tests/media_credits_selftest.sql
   psql "$STAGING_DATABASE_URL" -f supabase/tests/engineering_selftest.sql
   ```
   Beide zelftests zijn op 10 december 2026 **nog niet op een echte PostgreSQL uitgevoerd** (geen lokale database beschikbaar bij Claude en bij Codex). Een falende `assert` betekent: niet naar productie.
5. Daarna de code deployen en `npm test` plus een handmatige rode draad op staging doen.

## 4. Productie (alleen na goedkeuring)

- Zelfde volgorde, zelfde controles, backup vooraf.
- Timing: liefst direct vóór de deploy van `main`. Tussen migratie 7 en de nieuwe code is er een kort venster waarin de **oude** code met de **nieuwe** `media_reserve` werkt; dat is veilig (zelfde signatuur, strengere telling). Andersom (nieuwe code, oude database) geeft 503's op AI en op uitschrijvingen.
- Cron: `POST /api/cron/contacts` (uurlijks, `Authorization: Bearer <CRON_SECRET>`) nog inrichten voor contactbronnen (zie `docs/OVERDRACHT.md`).

## 5. Rollback

- Tabellen laten staan (geen dataverlies, geen effect op oude code).
- Functies terugdraaien als de code teruggezet wordt naar `47f3ca3`:
  - `drop function public.ai_budget_snapshot(uuid,uuid,timestamptz,timestamptz,timestamptz,timestamptz);`
  - `drop function public.save_workspace_with_unsubscribes(uuid,bigint,jsonb,jsonb);`
  - `media_reserve` terug naar de eerste versie: het `create or replace function public.media_reserve(...)`-blok uit `20261211090000_media_credits.sql` opnieuw uitvoeren.
- De oude code (`47f3ca3`) werkt zonder deze functies; ze ongemoeid laten is ook veilig.

## 6. Niet in dit runbook

- Oudere, in `docs/OVERDRACHT.md` genoemde migraties (`202610050001_inbox.sql`, `202610060001_library.sql`, `202610070001_research.sql`) vallen buiten deze release; controleer per omgeving of ze al zijn toegepast. Het lokale bestand `supabase/apply-pending-2026-10.txt` bundelt ze; het wordt niet gecommit.
