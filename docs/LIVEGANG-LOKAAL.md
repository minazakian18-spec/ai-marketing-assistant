# Mafix livegang — overdracht naar lokale Claude-sessie (22 december 2026)

Lees ook MAFIX_HANDOVER.md (release, rollback, cronplan, Auto Reply). Antwoord de eigenaar in het Nederlands.

## Vaste afspraken (blijven gelden)
- Geen destructieve Git-commando's, geen hard reset, geen force push.
- Niet mergen in main of deployen zonder expliciet akkoord van de eigenaar.
- Geen secrets tonen of committen. Authenticatie niet omzeilen.
- Geen nep-statistieken; niet-ondersteunde metrics documenteren i.p.v. verzinnen.
- Stripe uit tijdens bèta. De WhatsApp-cleanupmigratie NIET uitvoeren.
- Geen cron jobs activeren, niets publiceren en niet publiek op reviews reageren zonder akkoord.
- De 151 oudere onbeantwoorde reviews NIET automatisch verwerken.
- Automatische publieke review-antwoorden pas na apart akkoord.
- Oude domein mavix.webbo-solutions.nl blijft werken tot mafix.nl + login geverifieerd zijn.
- Betaalde abonnementen (bv. Supabase Pro voor auth.mafix.nl) alleen na akkoord.

## Stand van zaken
- Branch `feat/dashboard-redesign` (gepusht) spoelt vooruit vanaf main `29ff580`; niet gemerged.
  Gecontroleerd: npm test 631/631, typecheck OK, lint 0 fouten, `npm run build` OK met echte xlsx.
- Hostinger: mafix.nl (alias van mavix.webbo-solutions.nl), SSL voor mafix.nl + www actief.
  Auto-deploy op push naar `main`. SSH staat uit. Nog geen cron jobs. APP_URL staat nog op het oude domein.
- DNS mafix.nl: TXT `google-site-verification=...` toegevoegd — LATEN STAAN.
- Supabase (productieproject `llwfsghipxkddwkgdsuy`): redirect-URLs bevatten
  `https://mavix.webbo-solutions.nl/**`, `http://localhost:3000/**`, `https://mafix.nl/**`. Site URL nog mavix.
- Google Cloud (project Mavix, mavix-510819): branding opgeslagen (naam Mafix, logo, links naar
  mafix.nl, /privacy, /voorwaarden; domeinen webbo-solutions.nl, supabase-domein, mafix.nl).
  Search Console: mafix.nl geverifieerd op 21-12-2026.
- Telepizza-workspace: Auto Reply aan, alle sterren in modus "approve" (alleen voorstellen).

## Nog te doen door de eigenaar (Google)
1. Google Auth Platform → Audience → Publish app → Confirm (staat nog op Testing).
2. Vanaf 22-12-2026 (24 uur na verificatie): Branding → View issues → I have fixed the issues → Proceed.
3. Daarna eventueel Data Access-verificatie (gevoelige scopes) via Verification Center.

## Livegang — pas na akkoord, in deze volgorde
1. Akkoord vragen. Dan `feat/dashboard-redesign` fast-forward naar main (`git merge --ff-only`, normale push).
   Hostinger-build volgen tot completed; site controleren.
2. Eigenaar zet in hPanel APP_URL=`https://mafix.nl` en start een nieuwe build.
3. Eigenaar zet Supabase Site URL op `https://mafix.nl` (redirect-URLs laten staan).
4. Eigenaar voegt CRON_SECRET toe in hPanel (sterke waarde, niet in chat) en maakt
   `/home/u993817446/.mafix/cron-header` met `Authorization: Bearer <secret>` (chmod 600).
5. Proefrun: `POST https://mafix.nl/api/cron/publish?dryRun=reviews` met die header; resultaat tonen.
6. Na akkoord cron jobs in hPanel (zie MAFIX_HANDOVER.md voor exacte commando's):
   - elke 5 min: publish `?workflows=instagram_publish_scheduled,email_send_scheduled&housekeeping=1`
   - elk uur (17 * * * *): `/api/cron/contacts`
   - elke 10 min reviews `?workflows=review_auto_reply` — alleen na apart akkoord, in voorstelmodus.
7. Verifiëren: Google-login, wachtwoordreset, redirects, sitemap/canonical op mafix.nl, cache legen.
8. Pas daarna eventueel redirect mavix → mafix en opruimen oud domein (met akkoord).

## Optioneel / later
- auth.mafix.nl (Supabase Pro $25/mnd + custom domain $10/mnd) — alleen met akkoord.
- Ontbrekende env vars: EMAIL_API_KEY/EMAIL_FROM, GOOGLE_ADS_DEVELOPER_TOKEN, META_FACEBOOK_CONFIG_ID.
