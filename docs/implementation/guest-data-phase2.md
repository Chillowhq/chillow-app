# Phase 2 shared guest data and API optimization

Implemented locally on 1 December 2026.

## A. Executive summary

The persistent guest layout now shares public configuration, canonical menu items, popular items and localized display overlays. Public data stays separate from visit-authorized order state. Existing SSE consumers and Phase 1 admission/isolation logic remain in place.

The development fixture replay fell from 78 to 21 API requests, a 73.1% reduction. The production English replay fell from 52 to 19, a 63.5% reduction. Both received one configuration request, one canonical menu request and one popular request. Saved navigation required no additional API requests while data was fresh. The development language switch requested two pending/ready overlays and zero order snapshots.

## B. Root causes

The theme provider discarded most of the public configuration response, so six other guest surfaces fetched it separately. Its search-parameter dependency also caused reads on navigation. Menu and Saved owned disposable component state and repeated the canonical, popular and localized downloads. Basket fetched an unused copy of the menu. Popular retrieval ran on Saved despite having no visible ranking section there.

The notification insertion callback depended on the translation function. Changing language changed recovery dependencies and triggered a current-order read. Its translation now uses a current ref inside a stable notification callback. Initial connection synchronization, reconnect, foreground recovery and event deduplication are retained.

## C. Architecture and freshness

`GuestPublicConfigProvider` owns one public response per business within the existing theme provider. It shares in-flight reads, keeps successful data across guest tabs, exposes loading/error/load/invalidate, and rejects obsolete responses. Business changes remount the resource boundary before old data can render. Unrelated query parameters do not change resource identity. Failed requests are retryable and are not stored as successful cache entries.

Configuration has a 60-second freshness window, rechecked on navigation, foreground/online events and a bounded visible-page timer after successful loading. Previously loaded configuration can remain available if a background refresh fails. Ordering, payment eligibility, amounts and fees remain enforced by the existing backend. Frontend reuse does not establish entitlement or price authority.

`GuestMenuProvider` is a separate resource owner under the language provider and outside the visit runtime that can remount during QR initialization. It shares canonical and popular reads, exposes loading/error and explicit invalidation, and checks tenant identity on incoming items. Menu freshness is 30 seconds; popular freshness is 60 seconds. Menu revalidation occurs on consumer entry, foreground/online events and a visible-page timer after a successful load. Popular data is requested only by Menu. Saved and Basket reuse canonical IDs and values.

Guest reads explicitly request `audience=guest` on existing menu endpoints. The API selects the requested public tenant and public DTO even when a staff cookie exists. Only GET/HEAD permit this tenant-selection path. Authenticated mutations retain their existing tenant selection. Staff-assisted ordering uses a separate provider audience and the existing authenticated response behavior. No credential-dependent response enters a module-global cache.

The public configuration includes only one additional field, `menuSourceLanguage`. Older Redis config entries lacking it are treated as misses and refreshed through the existing canonical controller. This field is separate from `Business.language`.

Localization remains display metadata. Overlay identity includes business, source language, target language, canonical ID/name/description/category content and explicit invalidation revision. Price and stock refreshes do not change text identity. Ready overlays are reused; the bounded pending delays remain 2, 5, 10, 15 and 20 seconds. Navigation does not restart polling because the owner persists. Context changes abort overlay work. A late response cannot replace the selected language. Only matching canonical items receive localized metadata; incoming translated names never replace canonical names. Unset or matching source language skips overlay reads. Unknown source metadata retains the compatibility read. No provider or translation model was changed.

## D. Files changed

| File in chillow-app | Purpose |
|---|---|
| `components/providers/guest-public-config-provider.tsx` | Business-scoped public configuration and request coordination |
| `components/providers/customer-theme-provider.tsx` | Derive branding from shared configuration and clear it across business changes |
| `components/providers/guest-menu-provider.tsx` | Canonical/popular resources and localized overlays |
| `app/s/[servicePointId]/layout.tsx` | Persistent menu resource placement |
| `components/table-menu-view.tsx` | Shared reads, Saved filtering, conditional popular loading and existing retry UI |
| `components/menu-button.tsx` | Shared settings and waitstaff availability |
| `app/s/[servicePointId]/order/page.tsx` | Shared settings and menu reads for Basket |
| `app/s/[servicePointId]/orders/page.tsx` | Shared currency/timezone and settings |
| `app/s/[servicePointId]/status/page.tsx` | Shared public display settings |
| `app/s/[servicePointId]/confirmation/page.tsx` | Shared business name |
| `hooks/use-customer-notifications.ts` | Stable recovery dependencies across language changes |
| `components/providers/guest-data.component.test.tsx` | Resource lifecycle, freshness, invalidation and localization tests |
| `hooks/use-customer-notifications.component.test.tsx` | Language-only zero-read and genuine reconnect recovery regression |
| `components/table-menu-view.component.test.tsx` | Provider integration and direct Saved zero-popular test |
| `components/menu-button.component.test.tsx` | Shared-config test fixture |
| `guest-menu-experience-ui.test.mjs`, `guest-bottom-navigation-ui.test.mjs` | Assert shared resource ownership while preserving UI contracts |

Backend changes are limited to `src/controllers/publicController.js`, `src/controllers/menuController.js`, `src/routes/menu-route.js` and `test/menuTranslationApi.test.js`. They add safe source metadata, enforce guest projection selection and cover cache/projection compatibility. Phase 1 rate limiting, Redis infrastructure, models, financial mutations and translation-provider implementations were not changed.

## E. Before and after measurements

The baseline numbers are from the preceding audit. New measurements use the actual UI, a synthetic QR response and isolated session, actual Phase 1 admission middleware with mocked counters/authority, and a loopback fixture holding SSE streams open. Only API requests received by the fixture server enter the tables. Browser attempts and Next page/asset requests are not mixed into that boundary. No real guest sessions, orders, payments, remote Redis counters or Cloudflare inference were used.

| Journey segment | Development baseline | Development after | Production baseline | Production after |
|---|---:|---:|---:|---:|
| QR entry and Menu | 19 | 11 | 14 | 11 |
| Saved | 8 | 0 | 5 | 0 |
| Basket | 5 | 0 | 3 | 0 |
| Orders | 5 | 2 | 4 | 2 |
| Return to Menu | 10 | 2 | 7 | 2 |
| First circuit | 47 | 15 | 33 | 15 |
| Italian pending/ready switch | 3 | 2 | Ineligible | Ineligible |
| Repeat Saved/Basket/Orders/Menu | 28 | 4 | 19 | 4 |
| Extended total | 78 | 21 | 52 | 19 |
| Reduction | | 73.1% | | 63.5% |

| Endpoint, extended journey | Dev before | Dev after | Production before | Production after |
|---|---:|---:|---:|---:|
| POST table-session/start | 1 | 1 | 1 | 1 |
| Public business config | 30 | 1 | 19 | 1 |
| Canonical menu | 14 | 1 | 7 | 1 |
| Popular menu | 10 | 1 | 5 | 1 |
| English overlay | 3 | 0 | 5 | 0 |
| Italian overlay | 4 | 2 | 0 | 0 |
| Current orders | 4 | 3 | 3 | 3 |
| Order history | 2 | 2 | 2 | 2 |
| Waitstaff recovery | 3 | 3 | 3 | 3 |
| SSE establishment | 7 | 7 | 7 | 7 |

The after runs returned zero API 429 responses. All seven accepted streams closed, with three simultaneous streams at peak. Saved initiated zero popular requests, including direct entry. A fresh Saved load received seven API requests versus the audit's 16, a 56.3% reduction. Direct Basket received seven and direct Orders received nine in development. Orders' initial history effect can generate two server-received reads under Strict Mode; the soft-navigation replay received one per Orders entry.

Mobile replay used a 390 by 844 Chromium viewport. Separate direct-entry desktop checks at 1280 by 900 rendered Menu, Saved, Basket and Orders with no document horizontal overflow. All fixture API responses succeeded and all accepted desktop streams closed. These checks cover local rendering and navigation; real Safari and live payment interactions remain staging checks.

The development run separately observed 71 frontend-origin browser requests and nine RSC requests. The production run observed 61 frontend-origin requests, 18 RSC requests and nine prefetch markers. These browser observations are informational and are not added to server-arrival API totals. Route/asset traffic and existing SSE churn remain. Baseline production used an older partially source-verifiable artifact; the new comparison uses a fresh build of the local source. Neither is a production capacity benchmark.

## F. Regression verification

Focused component tests cover shared in-flight reads under Strict Mode, tab reuse, independent config/menu invalidation, cache expiry, failed configuration/menu retry, old-business responses, late menu generations, conditional popular reads, disabled QR ordering, same/unset source language, pending overlays across navigation, language switching, canonical names/prices and notification synchronization. Existing menu search/category/basket/session tests and Phase 1 widget/history tests remain applicable.

Backend tests cover guest projection with same-business and different-business staff cookies, safe source metadata, refresh of old config cache entries, translation cache separation, response caching, QR authority, visit/SSE isolation, authentication hardening and Phase 1 admission. Source regressions assert shared ownership and preserve existing visibility, ordering and UI contracts.

The final focused component run passed 50 tests across eight files. The backend regression run passed 95 tests. Guest source regressions passed 75 tests. No tests were skipped in these runs. Focused frontend lint and the changed menu controller/route/backend test passed. The existing public-controller file has ten unused-symbol lint errors. Running the same lint configuration against its committed baseline produces the same ten errors. Phase 2 does not remove unrelated imports or helpers to clear that baseline. Existing confirmation/Basket hook and image warnings remain in the broader frontend lint output. The isolated webpack build compiled successfully and generated all 41 static pages. Standalone TypeScript passed separately because the repository build skips type validation. Git whitespace checks passed in both repositories.

The production bundle includes existing server telemetry. Initial production fixture attempts completed their API journeys but the external-provider guard blocked telemetry and set the harness exit status to one. The final rerun mocked telemetry transport locally, retained the provider guard, returned the same 19 successful API responses, and exited successfully. No outbound telemetry was allowed. The application telemetry configuration was not changed.

## G. Security and correctness

Public resources are scoped by business and audience in mounted provider instances. Guest menu projection is explicit and independent of a staff cookie. Current orders and history are not cached in these contexts. Phase 1 token/visit-keyed ETA state, validated snapshots, admission budgets and SSE leases remain intact. Late public responses are ignored after context changes, while private late-response handling remains with the existing visit infrastructure.

Canonical item IDs, categories, prices and availability remain separate from translated display text. Filtering continues to use canonical identities. Original names and basket/order snapshots retain canonical text. The backend remains authoritative for stock, ordering permissions, payments and financial totals. The existing public DTO gains source-language metadata without exposing owner or billing identifiers.

## H. Remaining risks and release checks

- Validate freshness windows against staging menu/stock edit patterns. Browser data can remain stale until bounded revalidation; Redis invalidation alone does not push a browser update.
- Release the backend guest-projection and metadata support before the corresponding frontend. Existing callers retain their response behavior; the new guest audience explicitly requests the public projection.
- Repeat real mobile sleep/reconnect, business changes and staff-cookie QR journeys in staging. Local tests use Chromium and mocked business responses.
- Review the existing public-controller lint baseline separately. The unrelated Phase 1 reservation source assertion remains outside this phase.
- Monitor requests by endpoint and policy after an authorized release. The simulated counters and API fixture do not measure MongoDB, Redis, provider latency or production capacity.
- Food/category translation generation was mocked. Real Cloudflare inference, live ordering and payments were not exercised.

## I. Next phase

The remaining three initial current-order reads, independent reconnect snapshots, seven stream establishments during repeated navigation and duplicate authorized SSE subscriptions remain candidates for the later real-time phase. Consolidating those consumers requires dedicated visit-authority, ordering, recovery and event-delivery tests. This phase only decouples language changes from notification recovery.
