# Phase 3 menu translation — Cloudflare Workers AI

## Scope and permanent dish-name rule

The current local backend is `../chillow-api`; the older `../Quickserve-be` tree is
not this implementation's source of truth. Cloudflare Workers AI is the sole
automatic menu translation provider. The previous Google provider, SDK and its
unused dependency tree, project gate, public badge and translation-specific
environment declarations have been removed. Google Places and review links are
unrelated and remain unchanged. There is no provider fallback or new Worker.

`MenuItem.name` remains exactly as the restaurant entered it in every language.
Jollof Rice, Egusi Soup, Sushi, Paella, Fufu and Tiramisu are never automatically
renamed. Names are neither independent provider inputs nor translation/cache
fields. A name-only edit does not enqueue work or change source hashes.

Only descriptions and category display labels enter translation. Canonical
category/filter strings, IDs, prices, availability, order routing, basket/order
snapshots, guest notes and verified allergen labels remain authoritative. This
does not establish a review process for allergens or safety information embedded
in free-text descriptions; machine translations are not safety assurances.

## Provider and verified contract

`src/services/cloudflareMenuTranslationProvider.js` calls the backend-only REST
endpoint directly, using native `fetch` and `AbortController`:

```text
POST https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/run/@cf/meta/m2m100-1.2b
Authorization: Bearer {CLOUDFLARE_AI_TOKEN}
Content-Type: application/json
```

```json
{ "text": "Served with rice", "source_lang": "en", "target_lang": "it" }
```

Each synchronous request contains one string. Requests are serial, not Google
`contents[]` batches, and do not use the separate asynchronous Batch API. Success
requires an OK HTTP response, `success: true`, no reported envelope errors and a
nonempty `result.translated_text`. Invalid JSON, async-only results, empty/oversize
outputs, authentication errors, rate limits, network failures and timeouts fail
safely. No automatic inference retries occur. Errors/logs contain safe reason
codes and counts, never response bodies, menu text, tokens or headers.

The model page currently has inconsistent examples: examples use language names,
but parameter descriptions specify language codes. Its raw synchronous output
schema currently describes an async `request_id`. The implementation follows the
REST translation response contract (`result.translated_text`) and code parameter
descriptions. An async-only result is rejected. A live model contract/quality test
remains required before rollout; no inference was made during this migration.

The hosted model page publishes no numeric synchronous input maximum. Meta's
published model configuration has 1,024 positions, which is not a Cloudflare API
character limit. Chillow therefore applies a conservative **512 UTF-8 bytes per
prepared string**, including protection markers; oversized fields retain source
text rather than being silently truncated. This is an application safeguard, not
a claim about tokenizer equivalence or Cloudflare's maximum. At most 8 distinct
strings / 5,000 Unicode characters / 20 entities are considered per job.

The request timeout defaults to 5 seconds and is clamped to 15 seconds. A shared
45-second maximum bounds the serial operation below the 60-second entity lease.
Timeouts cover reading the response body and abort the request. Remaining strings
are not submitted after failure. A failed batch retains source fallback; already
consumed inference and conservatively reserved usage are not refunded.

Sources checked for this migration:

- [Cloudflare M2M100 model and input parameters](https://developers.cloudflare.com/workers-ai/models/m2m100-1.2b/)
- [REST execution and translation result schema](https://developers.cloudflare.com/api/resources/ai/methods/run/)
- [REST authentication and response envelope](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)
- [Task rate limits](https://developers.cloudflare.com/workers-ai/platform/limits/)
- [Meta model language list](https://huggingface.co/facebook/m2m100_1.2B)
- [Meta model configuration](https://huggingface.co/facebook/m2m100_1.2B/blob/main/config.json)

## Language handling

`Business.menuSourceLanguage` is explicitly configured through the existing
authorized `PATCH /business/settings` endpoint, for example
`{ "menuSourceLanguage": "en" }`. It defaults to null. General account
`Business.language` is not assumed to describe the menu's authoring language.
Unknown/missing source language, unsupported targets or equal source/target pairs
return original content without inference. No automatic language detection occurs.

The existing Chillow source allowlist is a subset of Meta's supported languages.
Codes map directly to M2M100's documented language-code parameter:

| Chillow / M2M100 code | Language |
| --- | --- |
| en | English |
| it | Italian |
| fr | French |
| de | German |
| es | Spanish |
| pt | Portuguese |
| nl | Dutch |
| el | Greek |
| ar | Arabic |
| ja | Japanese |
| zh | Chinese |
| ko | Korean |
| tr | Turkish |
| pl | Polish |
| uk | Ukrainian |

Guest targets remain English and development-only experimental Italian. Backend
`MENU_TRANSLATION_EXPERIMENTAL_LANGUAGES=it` is ignored in production. The existing
frontend development-language configuration/dictionaries remain unchanged. Source
support does not expose more guest languages. Additional targets require separate
dictionary and guest QA work.

## MongoDB cache and BullMQ

The existing `MenuTranslation` model and `menu_translations` collection remain.
The unique index is unchanged: businessId + entityType + entityId + sourceLanguage
+ targetLanguage. No new model, collection, queue or translation platform exists.
Items use their canonical MongoDB IDs; categories use existing canonical strings.
Business status/source-language eligibility and tenant-scoped reads remain intact.

Current metadata is `provider: "cloudflare"`, `model: "@cf/meta/m2m100-1.2b"`,
`cacheVersion: 1`. All three participate in field/source fingerprints and must
match before a ready result or previous field is reused. Older records are treated
as misses and conditionally regenerated into the same unique record when generation
is explicitly enabled. There is no code path accepting an obsolete provider.
No existing records are deleted, bulk relabeled or represented as validated results.
The configured database was inspected using read-only aggregate metadata during
the provider migration; its translation collection contained no saved records at
that point. This is historical inspection evidence, not a current record count.

Normalized description/category source text, field name and explicit source
language determine the remaining fingerprint. Description edits invalidate only
the affected description; category renames invalidate the category label. Cleared
source fields cannot resurrect old cached display text. Price, stock, availability
and name edits do not regenerate translations. Names are never cache fields.

Public menu and popular-menu endpoints keep canonical DTO/cache behavior and add
localized presentation overlays after the canonical response cache. Language reads
use the guest projection even with an owner cookie. MongoDB hits need no inference;
the API waits at most 750 ms for decoration and never waits for the provider.
Original content remains available for pending, unavailable, stale or failed fields.
Current cached translations remain readable when new generation is disabled.

Missing content uses the existing deterministic BullMQ job identities and
`menu-translations` queue. Jobs contain scoped IDs/hashes, not menu content. Worker
concurrency remains 2 and the queue-wide limiter remains 10 jobs/minute (at most
80 synchronous model requests/minute through this queue at the 8-string ceiling).
MongoDB atomic claims, random lease tokens, 60-second leases, source rereads and
conditional writes preserve concurrent deduplication and prevent stale overwrites.
Failures keep the existing one-minute cooldown. Oversized fields can remain in
source language across bounded guest polling; there is no automatic truncation,
full-menu sweep or background scheduler added here.

Known dish-name mentions inside descriptions retain the existing bounded exact
marker protection. Names loaded in the canonical worker batch provide up to 100
case-sensitive, word-bounded terms, longest first. Each generated marker must
survive exactly once and is restored before persistence. Corrupt markers reject
the result. Names outside the loaded batch, unknown terms and spelling variants
are not guaranteed. Names used for protection do not enter source fingerprints.

## Budgets and account sharing

The existing Redis Lua reservation atomically checks and increments both tenant
and global daily character ceilings across worker replicas before inference.
Failures are conservatively charged; Redis/budget failure prevents provider work.
Daily counters reset by UTC date and are separate from AI Analyst usage. Zero
configured budget disables generation; existing upper clamps remain in place.

These are **operational character ceilings, not Cloudflare monetary caps**.
Cloudflare meters model input/output token usage through Neurons; generated output,
tokenization and other account models affect costs. The account's free daily
allowance is shared across Workers AI models, including the AI Business Analyst.
Do not budget translation as if it has a separate free account allowance. Monitor
the account's actual Workers AI usage and billing before enabling this feature.
See [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).

## Configuration and worker runtime

Backend API and existing BullMQ worker require the same server-side credentials
and translation configuration. The existing AI Analyst client is chat-specific,
so only account/authentication configuration is shared; its client, prompts,
schedules, entitlements, response handling and reports remain untouched.

```dotenv
# Existing Cloudflare credentials: reuse, do not replace or expose to browsers.
CLOUDFLARE_ACCOUNT_ID=existing_account_id
CLOUDFLARE_AI_TOKEN=existing_workers_ai_token
# Existing CLOUDFLARE_AI_MODEL remains exclusively the Analyst's model.
MENU_TRANSLATION_MODEL=@cf/meta/m2m100-1.2b
MENU_TRANSLATION_ENABLED=false
MENU_TRANSLATION_EXPERIMENTAL_LANGUAGES=
MENU_TRANSLATION_TIMEOUT_MS=5000
MENU_TRANSLATION_DAILY_BUSINESS_CHARACTERS=25000
MENU_TRANSLATION_DAILY_GLOBAL_CHARACTERS=250000
BULLMQ_ENABLED=true
REDIS_URL=existing_redis_url
```

Only the pinned M2M100 model is accepted; an unrelated model setting disables
generation rather than borrowing `CLOUDFLARE_AI_MODEL`. Missing credentials, Redis,
master flag or BullMQ flag also disable generation. The private local environment
was initially left with `MENU_TRANSLATION_ENABLED=false` and an independent model
value after the provider migration. The later dashboard implementation found that
the owner had enabled local generation and Italian testing; see the current local
verification below. Neither task changes remote environment variables.

Use the existing `npm run worker` runtime with the translation flag enabled
only after approval, its Redis and MongoDB connections configured, and the existing
queue infrastructure deployed. API enqueuing alone does not run translation jobs.
There is no additional Cloudflare Worker deployment. In development, opt into
Italian separately on API/worker and the existing frontend development setting.

The configured token passed Cloudflare's free read-only verification endpoint as
active. Its token-policy details returned HTTP 403, so its exact permission scopes
remain unverified. Cloudflare's REST setup recommends account-scoped Workers AI
Read and Edit (API permission name Workers AI Write) on the configured account.
The execution reference also lists Workers AI Read as an accepted permission.
Confirm the token's account scope in the dashboard; do not expand permissions,
replace credentials or perform an inference test automatically.

## Render cleanup checklist (owner action after verification)

No Render dashboard or remote secret file was changed. On **both** API and worker:

1. Keep the existing Cloudflare account/token and the Analyst's
   `CLOUDFLARE_AI_MODEL`, timeout and other settings unchanged.
2. Configure the independent translation variables above, initially disabled.
3. Confirm source language and allowed development/test guest language settings.
4. After an explicitly approved model check, remove `GOOGLE_CLOUD_PROJECT`,
   `GOOGLE_CLOUD_PROJECT_ID` and `GOOGLE_APPLICATION_CREDENTIALS` only when used
   exclusively for the retired translation integration. These declarations were
   removed from the private local environment; no credential file was deleted.
5. Remove the corresponding translation service-account JSON Render secret file
   only after confirming it is unused by every other Google integration. Preserve
   Google Places keys, unrelated Google services and their files/configuration.
6. Deploy API/worker together through the normal separately approved process;
   monitor usage, queue failures and source fallback before any wider enablement.

## Guest presentation, licensing and validation

The existing language selector, saved preference and i18next system are unchanged.
Only the provider discriminator and machine-translation notice changed. Names stay
canonical; descriptions/category labels have language tags, with a disclosure that
translations are not professionally reviewed and a link to the hosted model.
The old public Google badge is removed. Cloudflare links this model to the
[fairseq MIT license](https://github.com/facebookresearch/fairseq/blob/main/LICENSE);
the repository/model license does not call for a Google-style vendor badge. This
integration calls a hosted API and does not distribute model weights or fairseq.
Keep applicable Cloudflare service terms and future license changes under review.

Automated coverage uses mocked Cloudflare responses, including request shape,
authentication, serial calls, language handling, invalid envelopes, HTTP failures,
timeouts, model independence, cache invalidation and original-content fallback.
MongoDB integration tests use a random, explicitly local test database and remove
only that test database. Guest component/source regressions cover canonical names,
cart persistence, category identity, language switches, orders and visit scope.
No live inference, payment, customer communication, production-data modification,
commit, push or deployment is part of this migration.

Before release, complete an explicitly authorized short inference test for the
documented response/language contract, then mobile/desktop browser QA with a
dedicated fixture: switch English/Italian; verify names, descriptions, custom
categories, source fallback and attribution; add items and verify basket, checkout,
order history and guest presence remain intact. Model accuracy, culinary terms,
marker survival, latency and long-description fallback require that live QA.

## Migration verification results

Current checks passed on the local working trees:

- 150 backend tests, including the real isolated local MongoDB uniqueness,
  concurrent claims and obsolete-provider replacement test; translation/API cache,
  pricing, BullMQ, restaurant ordering, visit isolation and AI Analyst regressions.
- 34 frontend component tests across menu display/loading, language selection,
  saved preference, canonical basket fields and order history.
- 74 guest source/behavior regressions covering QR menu, bottom navigation,
  notifications, order timing, visit scope, ordering boundaries and assistance.
- Standalone `tsc --noEmit --incremental false` and focused frontend ESLint.
- Focused backend ESLint using the existing frontend-installed recommended rules
  and Node globals; no new dependency or permanent lint configuration was added.
- Production `next build --webpack` in an isolated temporary copy with the current
  runtime changes, preserving the active development `.next` cache. The existing
  build skips type validation; the separate TypeScript check above passed.
- `git diff --check` in both repositories; `npm ls @google-cloud/translate --all`
  reports an empty dependency tree. Source/config scans found no remaining active
  Google translation integration. Historical variable names remain only in the
  removal checklist above.

The existing AI Analyst provider SHA-256 remained
`2C09747BF2B97C179481B328819A12E3078B5DC95F368E2C0B3B3530BC016176`.
No Analyst source files were changed by the migration. Its model setting remains
independent; only the existing account/token are reused.

Redis admission and Cloudflare calls use mocks in these automated tests; no live
Redis budget-exhaustion exercise or real inference was performed. Token activation
was checked through free metadata APIs only. Browser/mobile journeys with actual
model results remain pending. The implementation is ready for a separately
authorized bounded live contract test, with generation still disabled by default.

## Files affected by the provider migration

Backend (`chillow-api`):

- Added `src/services/cloudflareMenuTranslationProvider.js`; removed
  `src/services/googleMenuTranslationProvider.js`.
- Updated `src/services/menuTranslationConfig.js`,
  `src/services/menuTranslationService.js`, `src/models/MenuTranslation.js`,
  `test/menuTranslation.test.js`, `test/menuTranslation.integration.test.js`,
  `.env.example`, `package.json` and `package-lock.json`.
- Updated only the obsolete translation declarations, independent translation
  model and disabled master flag in the ignored private `.env`.

Frontend (`chillow-app`):

- Updated `lib/guest-i18n/menu-content.ts`,
  `lib/guest-i18n/dictionaries/en.ts`, `lib/guest-i18n/dictionaries/it.ts`,
  `components/menu-translation-notice.tsx`,
  `components/menu-content.component.test.tsx`,
  `components/table-menu-view.component.test.tsx`,
  `lib/guest-i18n/menu-content.component.test.tsx` and this document.
- Removed the obsolete `public/google-translate-attribution.png` from the served
  application; a recovery copy remains in ignored `.tmp`.

Pre-existing worktree changes, including earlier localization/menu work and
unrelated container/dependency changes, were preserved. There is no new data model,
database migration, pricing/entitlement change, infrastructure deployment or
vulnerability-remediation work in this provider migration.

## Business Dashboard: Menu Language

Owners and permitted co-owners can configure the existing field under
**Settings → Preferences → Menu Language → Original menu language**. The card uses
the existing Radix Select and Save Changes action. It follows the current food
service settings visibility and owner-settings authorization; operational managers
do not gain access to the owner-only update route. Existing hotel translation
eligibility restrictions are unchanged by this setting.

The existing authenticated `GET /business/settings` response now includes
`menuSourceLanguages`, copied directly from backend `MENU_SOURCE_LANGUAGES`.
The dashboard displays readable English labels using `Intl.DisplayNames`.
There is no duplicate frontend language allowlist, additional settings endpoint,
new model, collection or per-item source-language system. The language table above
lists the 15 current options.

An unset field shows **Select a language**. No English default is inferred or
silently saved. The existing `PATCH /business/settings` sends the selected code or
the existing null value, normalizes/validates against the backend allowlist and
updates only the authenticated session's business. The normal response contains
the saved value; a fresh settings GET reloads it from MongoDB. General
`Business.language` remains separate. If language metadata is unavailable, the
dropdown is disabled and the dashboard omits this field from saves rather than
inventing options or overwriting it. Saving disables the new control and uses the
existing loading/success/error presentation; an error retains the edited selection.

Translation already reads `menuSourceLanguage` from canonical Business records.
Changing it changes cache scope and fingerprints, so old source-language results
cannot be presented as current translations. Both queued-job entry and post-model
source rereads reject obsolete assumptions. Existing records are retained, and
matching source/guest language still returns original content without inference.
No new cache invalidation mechanism or destructive migration is needed.

Dashboard implementation files:

- `chillow-app/app/owner/settings/page.tsx`
- `chillow-app/app/owner/settings/menu-language.component.test.tsx`
- `chillow-app/docs/implementation/menu-translation-phase3.md`
- `chillow-api/src/controllers/businessController.js`
- `chillow-api/test/menuTranslation.test.js`
- `chillow-api/test/menuTranslation.integration.test.js`

Current verification for this dashboard task:

- 32 focused backend tests passed, including a real isolated local MongoDB + HTTP
  settings-to-guest test: null load, canonical options, save English, refresh,
  database persistence, unchanged general language, tenant spoofing, unauthorized
  writes, mocked Cloudflare request source/target, worker processor, durable
  translations, cache hits, unchanged names/prices/categories and language changes.
- Source-language changes while inference is in flight cannot publish stale output.
- 39 frontend component tests passed, including five new full settings-page
  interactions, saved reload, errors, loading, missing metadata and manager scope.
- 74 guest regressions and the relevant backend cache, restaurant ordering, visit,
  BullMQ and AI Analyst regressions passed.
- Standalone TypeScript passed; focused lint has no errors. The settings page's
  two warnings (effect dependency and existing image) also occur in its unchanged
  Git baseline. Focused backend test lint passed.
- Isolated production build and both repositories' `git diff --check` passed.
- AI Analyst provider hash remains unchanged from the value recorded above.
- Browser/mobile visual QA is **BLOCKED**: browser inventory reported
  `The browser access host is unavailable`; native browser access approval timed
  out. No real business settings were changed through the browser.

### Current local environment and exact English-to-Italian test steps

Read-only checks found frontend `NEXT_PUBLIC_API_BASE_URL=http://localhost:5000`
and an API process launched from the current `chillow-api` working tree.
`/healthz` returned alive and `/ready` returned ready. Queue Redis returned `PONG`;
worker entry processes were present. These checks establish connectivity/process
presence, not live inference success or proof of every worker's loaded options.

Existing local configuration was preserved:

```dotenv
MENU_TRANSLATION_ENABLED=true
MENU_TRANSLATION_MODEL=@cf/meta/m2m100-1.2b
MENU_TRANSLATION_EXPERIMENTAL_LANGUAGES=it
BULLMQ_ENABLED=true
# REDIS_URL and existing Cloudflare account/token: configured, not displayed.
# Frontend .env.local:
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
NEXT_PUBLIC_GUEST_I18N_EXPERIMENTAL=true
```

The latest brief reports a successful provider connectivity test. This task made
**no additional inference calls**, changed no environment flags/credentials and
did not restart existing servers/workers. Automated tests set generation disabled
in the test process and inject isolated enabled service configuration, a captured
queue and mocked Cloudflare responses. MongoDB test writes/cleanup are confined
to random `chillow_translation_test_*` databases on explicitly local MongoDB.

To reproduce the automated path without paid calls, from `chillow-api`:

```powershell
$env:CHILLOW_TRANSLATION_TEST_MONGODB_URI='mongodb://127.0.0.1:27017'
$env:MENU_TRANSLATION_ENABLED='false'
npm run test:menu-translation
```

Those environment changes affect that shell's test processes only; they do not
edit `.env` or stop the owner's existing runtime. Frontend checks run from
`chillow-app`:

```powershell
npm run test:components -- app/owner/settings/menu-language.component.test.tsx components/table-menu-view.component.test.tsx components/menu-content.component.test.tsx lib/guest-i18n/menu-content.component.test.tsx
```

For a **separately approved live end-to-end test**:

1. Use a dedicated development restaurant containing exactly one fixture item,
   **Jollof Rice**, description **Rice cooked in a rich tomato sauce with spices.**,
   and one custom category **Chef specials**. Keep both texts below 512 UTF-8 bytes.
2. Sign into its owner dashboard, open Settings → Preferences → Menu Language,
   choose **English**, click **Save Changes**, then reload and confirm English is
   selected. Verify that business's `menuSourceLanguage` is `en` with a read-only
   database check. Do not use or modify shared/production business data.
3. Confirm the development API and existing `npm run worker` runtime have the
   configuration above and read the same database/Redis configuration. Preserve
   the Analyst's model and credentials.
4. **Only after explicit paid-test approval**, open that fixture's QR menu and
   select **Italiano** from the existing quick-access Language option. Confirm
   menu requests contain `lang=it`. The pending menu must retain original text.
5. Allow one translation attempt for the fixture (expected two distinct model
   requests: description + category). Confirm the worker completes and MongoDB has
   ready Cloudflare records scoped to that business and language pair. Stop on
   failure; do not repeatedly reload/retry or expand the fixture.
6. After completion, re-open the menu and verify cache reuse without more inference.
   **Jollof Rice**, price, IDs and canonical category must stay unchanged; only
   description/category display labels change. Check category filtering, existing
   basket/guest presence and English switching. Actual payment is unnecessary.
7. On desktop and mobile, verify the owner dropdown scrolls/opens without clipping,
   the helper text wraps, the selected value is visible and save/error states work.

The proposed live check is limited to one fixture and one attempt, expected two
short synchronous requests, for a nominal expected cost well below US$0.01.
[Current model pricing](https://developers.cloudflare.com/workers-ai/models/m2m100-1.2b/)
is US$0.342 per million input tokens and US$0.342 per million output tokens; actual
billing depends on provider accounting and the shared account allowance. This is
an estimate, not a spending guarantee. No paid-test approval is inferred from the
existing local enabled flag. Remaining blockers are interactive browser access
and explicit approval for an additional live model test; automated integration
has passed and no code/configuration blocker was found.

## Guest menu request-throttling recovery

After the reported menu-load/Axios/SSE errors during language testing, current
development logs showed canonical menu and realtime connection failures together.
The API was healthy when inspected, and the historical browser log did not retain
HTTP statuses. An isolated HTTP reproduction identified a concrete defect:
`server.js` applied its shared 50 requests/minute/IP limiter before CORS. Once
throttled, a trusted browser received no CORS headers on the 429 response, so Axios
could only report a generic `Network Error`. OPTIONS preflights also consumed that
same quota. Repeated settings saves, menu reloads and translation polling can
reach it. This reproduces the failure mode; it does not prove every historical
mobile connection error had that cause.

The fix applies the existing exact-origin CORS middleware before the limiter and
exposes `Retry-After`. The existing 50-request limit, route limits, credentialed
origin allowlist, CSRF checks and authorization remain in place. Successful
preflights terminate in CORS middleware without using application request quota.

The guest menu recognizes a canonical-read 429, displays a localized temporary
busy state, disables the retry button during the cooldown, and retries once after
the server's window (maximum 60 seconds plus a small boundary allowance). It
accepts Retry-After seconds or HTTP-date values, defaults safely when missing and
cancels its timer on unmount. A second failure returns the existing manual retry
state; there is no infinite retry loop. Neither the basket nor guest proof is reset.

Translation reads still fall back to source content. Their five pending checks
are now spaced at 2, 5, 10, 15 and 20 seconds after successive responses, spanning
roughly 52 seconds instead of a burst within 19 seconds. This keeps the check count
bounded while allowing more time for the existing worker deadline. Changing guest
language still cancels obsolete requests and timers and does not reload the
canonical menu/configuration or affect cart/order/session state.

Recoverable EventSource transport interruptions and known transient notification
or optional popular-menu read failures use warnings rather than Next's development
error overlay. Native SSE reconnection and canonical order recovery are unchanged.
SSE warnings no longer print the stream URL containing the guest token. Unexpected
application and event-parse failures retain error logging.

Files changed for this fix: backend `server.js`, `src/config/frontendUrl.js`,
`test/originMiddleware.test.js` and the precise test exception in `.gitignore`;
frontend `components/table-menu-view.tsx`, its component test, both guest
dictionaries, `hooks/use-event-source.ts`, `hooks/use-customer-notifications.ts`
and this guide. The existing origin test's non-async callback containing `await`
was corrected so its CORS regression tests can run.

Verification passed: 65 backend tests including an isolated real HTTP quota/CORS
test, 42 frontend component tests including repeated switches, source fallback,
single delayed retry, retry exhaustion and unmount cleanup, and 74 guest
regressions. Focused lint and diff checks passed. All inference was mocked; no
live model requests, deployments, commits or real business mutations were made.
Device-specific Safari/BrowserStack reproduction remains unverified because the
browser access limitation recorded above remains unresolved. Further connection
errors should be diagnosed using their current HTTP status/origin rather than
assuming the provider or source language is at fault.
