# Mafix integration handover — 19 December 2026

## Latest work on this integration branch

Continue from the **HEAD of `integration/mafix-20261219`**. This branch builds on the verified `e8eb85c` checkpoint; the commit containing this section is the new continuation checkpoint. Do not start from the old `work` or pricing branches. No deployment or merge to `main` was authorized.

- **Google login:** The OAuth initiation now returns to the host that started the request. `/auth/callback` exchanges its PKCE code before proxy session refresh, then navigates on that same host. This targets the reported first-attempt “Sessie is verlopen” and return to login. A real Google sign-in still needs staging verification after the external settings below are applied.
- **Domain:** Public canonical fallback is `https://mafix.nl`. With production `APP_URL=https://mafix.nl`, `www.mafix.nl` and the old `mavix.webbo-solutions.nl` host permanently redirect to the canonical host, preserving path and query. Existing internal legacy identifiers are deliberately kept for compatibility.
- **Dashboard:** `/api/dashboard` provides measured dashboard and insight data using one server read; the overview consumes it. `/api/dashboard/preferences` stores each signed-in user's block order and visibility in Supabase Auth user metadata. Existing browser layouts migrate when no account preference exists; browser storage remains a fallback and the demo remains local. No database migration is needed for this preference.
- **Content Studio and AI cost:** When the brief explicitly names an active Brand Hub product, its saved description is included as verified image context. Existing real location/photo references continue to take precedence. The image route reuses its already loaded subscription plan inside `metered`, avoiding a duplicate plan lookup; credit reservation, caps, idempotency, and Library ownership remain in place.
- **Subscription logic:** The separate 30-day trial, regular monthly option, annual 90-day promotion and 10% annual discount are retained. The pending SQL migration `supabase/pending-approval/202611190004_remove_whatsapp_messenger_data.sql` was not applied.

Verification for this continuation: `npm test` passed **625/625**, `npm run typecheck` passed, and `npm run build` passed with **94 static pages**. `npm run lint` passed with 22 existing warnings and no errors; an existing internal-link lint error in the homepage offer banner was corrected. Tests use mocks for Google, Supabase, OpenAI and external providers; the real first Google login and OAuth branding need the staging checks below.

### Manual production configuration and verification

1. Set DNS/TLS for `mafix.nl`, `www.mafix.nl`, and the old host so requests reach the new release before enabling redirects. Set `APP_URL=https://mafix.nl` on the hosting service. In Supabase Auth URL Configuration set the Site URL to `https://mafix.nl` and allow `https://mafix.nl/auth/callback` (plus intentional staging callbacks). Test password reset and email verification as well as Google login.
2. In Google Cloud, set the OAuth consent app name to **Mafix**, add the verified `mafix.nl` authorized domain and the Mafix logo/policy links, then publish/verify the consent screen as needed. “Doorgaan naar Supabase.com” reflects the OAuth redirect host. To show a Mafix host there, configure a Supabase custom auth domain such as `auth.mafix.nl`, complete its DNS/TLS verification, update the Google OAuth client's authorized redirect URI to `https://auth.mafix.nl/auth/v1/callback`, and set `NEXT_PUBLIC_SUPABASE_URL=https://auth.mafix.nl` for the same project. Keep the project's publishable and service role keys unchanged. Test a fresh account in a private browser window, including the first sign-in.
3. Confirm the production migration list and Stripe prices/webhook separately before release. Do not apply pending approval migrations automatically. Test the dashboard layout on two devices, a real façade image, Library access boundaries, and credit consumption in staging.


## Use this branch

- Repository: `minazakian18-spec/ai-marketing-assistant`.
- Continue from `integration/mafix-20261219`. Its merge checkpoint is `f401e80` (parents: local backup `11bb180` and `origin/main` `29ff580`). The handover commit on the same branch is newer.
- `backup/mafix-local-20261219T175421Z` was committed and pushed separately. It preserves the pre-integration local work. Do not treat it as the release branch.
- `origin/main` was at `29ff580` when fetched. This integration has **not** been merged or deployed to production. Obtain the owner's approval before either action.
- The older local `work` branch and `pricing-savings` worktree are not the integrated version.

## What was preserved and integrated

The backup checkpoint contains four legitimate local files: `src/components/instagram/create.tsx`, `src/lib/locations.ts`, `tests/images.test.mjs`, and `tests/social-publish-ui.test.mjs`. They let Content Studio use a saved Brand Hub location photo, such as a façade, as the real scene even without separate brand photos. Automatic location selection requires a matching brief; an explicit location choice takes precedence. The tests verify that the saved photo reaches the image API as an actual image input and that an ambiguous brief does not guess a location.

The integration merged the newer `origin/main`, including the separate 30-day free trial, regular monthly billing, and the 90-day annual promotion plus 10% annual discount. The merged tree differs from that `origin/main` in only the four files above and this handover. No existing work was discarded.

Nine pricing-related paths conflicted. The old branch still described three free months on *monthly* billing; the newer user-approved flow on `main` puts those months on *annual* billing and adds the separate trial. The current `main` versions were selected after inspecting each conflict in `account/facturatie`, the billing API, the offer banner, pricing experience, promo line, promo helper, promo price deletion, and the two corresponding test files. The superseded versions remain recoverable in the backup branch.

## Safety review

- **AI generation and credits:** `src/app/api/generate/image/route.ts` already loads the selected location photo through the workspace-scoped Library resolver, places it first among image inputs, and meters the call as `image_inspire`. The integration did not change that server path or the AI budget and credit safeguards.
- **Billing and authentication:** The latest `main` checkout and trial controls remain in place. Stripe prices are checked against displayed prices before checkout; paid checkout still depends on production configuration. The workspace access checks for pending and expired trials remain in place.
- **Library:** The façade test stores and loads a real workspace-scoped media reference. Existing cross-workspace access tests passed.
- **Database migrations:** No SQL migration was changed or applied in this integration. The production migration state was not accessible here. `supabase/pending-approval/202611190004_remove_whatsapp_messenger_data.sql` remains pending; do not apply it as part of this branch without separate review.
- **Excluded local file:** The ignored `tsconfig.tsbuildinfo` was not committed. A copy with matching SHA-256 was preserved at `/workspace/mafix-preserved/20261219T175421Z/tsconfig.tsbuildinfo` (directory mode `700`, file mode `600`); the original was left in place. No secret or credential file was found among modified, untracked, or inspected local configuration files.

## Verification on the integration branch

- `npm ci --no-audit --no-fund`: passed, 385 packages installed from the lockfile.
- `npm test`: **620 passed, 0 failed**.
- `npm run typecheck`: passed.
- `npm run build`: passed; 92 static pages generated.
- `git diff origin/main --name-status` showed only the four local image files before this handover was added.

## Before any release

Fetch and check out `integration/mafix-20261219`, then review its diff against the current `origin/main` and re-run checks if `main` has moved. Exercise a real façade-photo generation flow in staging with an approved test workspace; verify Library ownership, image credits, and the 30-day/annual billing behavior against staging Stripe. Confirm the applied Supabase migration list and Hostinger deploy configuration through their actual services. Do not merge to `main` or deploy without the owner's approval.
