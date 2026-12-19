# Mafix integration handover — 19 December 2026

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
