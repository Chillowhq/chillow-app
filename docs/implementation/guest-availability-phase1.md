# Phase 1 guest availability and visit isolation

Implemented locally on 30 November 2026. Production deployment requires the checks below.

## Root causes and implementation

The former global Express limiter combined every normal API request into 50 requests per minute per IP, in process memory. A guest's reads could prevent another diner on the same network from checking out. Process-local counters also differed between replicas.

The ETA widget restored active orders from business/service-point storage and accepted persistent device identity as evidence of ownership. That identity survives visits. It could show an earlier visit before the current authorized snapshot arrived.

The API now classifies reads separately from writes before route dispatch. Canonical current-visit authorization precedes visit quota assignment. The middleware reuses `consumeSecurityRateLimit` and the existing session Redis client. Existing route-specific controls retain their limits and use the shared counter mechanism. Authentication and onboarding keep their existing shared utility. Webhook signature handling remains ahead of admission middleware.

The widget instance is keyed by business, service point, local visit generation, token and device identity. It requires a successful `/orders/current` response before showing orders. Active payloads from browser storage are never used to establish authorization. Persistence and collapsed state keys include the visit generation. Requests abort on unmount, stale generations and token changes are ignored, and stale SSE callbacks cannot mutate a replacement widget. Unknown event order IDs cause an authorized snapshot refresh. Current tab navigation retains the component. Visit-change events and a one-second validity check remove invalid instances. Legacy active payloads and legitimate device history remain stored separately.

## Thresholds and configuration

All values are provisional safeguards, not load-tested capacity figures. Each `API_RATE_` setting accepts a positive integer and otherwise uses its default. No environment files were changed.

| Policy | Default | Configuration suffix after API_RATE_ |
|---|---|---|
| Public reads, including menu/config and coarse public ingress | 2400/min/IP | PUBLIC_READ |
| Popular menu aggregation | 240/min/IP | POPULAR_READ |
| Language overlay reads | 600/min/IP | TRANSLATION_READ |
| Device history | 240/min/IP | HISTORY_READ, also DEVICE_HISTORY |
| Coarse current-order/waitstaff/SSE ingress | 1200/min/IP | VISIT_INGRESS |
| Other reads | 600/min/IP | OTHER_READ |
| Write ingress | 50/min/IP | WRITE_INGRESS |
| Validated visit reads | 120/min/visit | VISIT_READ |
| Validated visit SSE establishments | 30/min/visit | VISIT_STREAM |
| Concurrent SSE streams | 8/visit | VISIT_STREAM_CONCURRENT |

Public read headroom uses the observed 52-request journey across 20 diners, with additional burst allowance. Popular reads use the observed repeated ranking reads across that group. Overlay reads allow bounded translation polling across those guests. The expensive paths retain lower independent ceilings. Visit reads accommodate several existing independent consumers. Eight streams allows the measured three subscribers and transient development duplication. Thirty establishments bounds repeated reconnects.

The coarse write policy retains the previous 50/min ceiling, independently of reads. Existing more restrictive policies still apply. QR issuance remains 30/min/IP, checkout 10/5min/IP, feedback 20/15min/IP, receipt sending 5/min/IP, Discovery 180/15min/IP, reservation submissions 5/15min/IP, availability 120/15min/IP, arrival 20/15min/IP, address search 60/min/IP. Their settings use QR_SESSION, CHECKOUT, FEEDBACK, RECEIPT, DISCOVERY, RESERVATION, AVAILABILITY, ARRIVAL and ADDRESS respectively. Windows remain unchanged. These tighter endpoint policies may still constrain large shared-IP bursts and require staging traffic review.

Unverified tenant IDs, device IDs and tokens do not create independent ingress quotas. The visit key comes from canonical authorization and includes the database visit and business. History retains its existing device-history authorization contract and its IP budget. Staff callers retain downstream permission checks. IP policies use Express's resolved IP with IPv6 /56 normalization.

## Distributed behavior and failure handling

Shared Redis counters are atomic and use hashed, policy-scoped identities and fixed expiry. The API imposes a 500ms admission deadline without retrying counter operations. Late Redis completion can conservatively consume a counter. Public reads fall back to the existing Express memory limiter at the same threshold during Redis failure. That fallback is per process and intentionally has weaker cross-replica consistency. Sensitive writes and validated private visit admission return 503 when shared admission is unavailable.

Guest SSE uses renewable sorted-set leases on the existing Redis connection. Each visit can hold eight streams across replicas. Leases renew every 30 seconds, expire after 90 seconds without renewal, and release on connection close. Renewal failure ends the stream. This adds admission protection without consolidating subscriptions.

Blocked requests return 429 with Retry-After and safe error metadata. Successful shared counter checks expose RateLimit-Limit, RateLimit-Reset and RateLimit-Policy. CORS exposes those headers. Bounded logs identify policy, event, threshold and window without tokens, raw IPs or internal quota keys. Existing security utilities retain their error behavior. Public cache availability still depends on underlying session, cache and database infrastructure.

## Files changed in this phase

Backend additions are `src/middleware/apiRateLimit.js` and `test/guestAvailabilityPhase1.test.js`. Backend edits are `server.js`, `src/config/frontendUrl.js`, `src/middleware/addressSearchRateLimit.js`, the guest-session, order, payment, public and feedback route files, `test/originMiddleware.test.js`, and its test visibility exception in `.gitignore`.

Frontend edits are `components/order-eta-widget.tsx` and `lib/guest-session.ts`. New widget behavior tests are in `components/order-eta-widget.component.test.tsx`. This report records the implementation and limitations. Earlier translation, settings, image and UI changes were preserved.

## Verification

Focused tests exercise shared-IP browsing, independent sensitive budgets, abusive reads, arbitrary tenant/session identifiers, authorized visit partitioning, IPv6 grouping, direct-connection forwarding-header spoofing, shared counters across middleware instances, Redis failure, CORS, Retry-After, and SSE admission/release. Widget tests cover successful current snapshots, navigation, legacy storage, new visits, delayed responses/events, abort, expiry, business changes and network errors. Existing history and current-visit authorization tests cover legitimate history and SSE ownership.

The controlled browser replay uses the audit's isolated loopback fixture and actual admission middleware with mocked counters and authorization. It does not write GuestSession records, orders, payments, live Redis counters or translation records. It is a functional availability check and does not establish production throughput.

The repeated browser journey received 78 successful API responses and zero 429 responses. The first QR/Menu/Saved/Basket/Orders/Menu circuit remained 47 requests. The Italian switch added three and repeated navigation added 28. Seven SSE connections opened and all seven closed, with three concurrent connections at peak. A separate HTTP fixture sent 20 times 52 public menu requests from one IP without blocking, then confirmed write-budget exhaustion independently.

The focused backend runs passed 129 tests across admission/CORS, QR capability, session touch, current-visit authorization/SSE ownership, authentication hardening, payment idempotency and translation. Frontend component runs passed 15 tests across ETA, history and menu. The guest source regressions passed 71 tests. Standalone TypeScript passed. Focused ESLint passed with three existing image-element warnings in the widget. The isolated webpack production build compiled and generated all 41 static pages. Git whitespace checks passed in both working trees. No tests were skipped in those focused runs. The additional reservation-privacy suite retains the unrelated failure described below.

The existing `reservationPrivacy.test.js` source assertion for `const baseQuery = { businessId, archivedAt: null }` fails against the unchanged controller, which now has multiline mode-aware tenant filtering. No reservation code or test was changed for this Phase 1 task. A menu component test initially exceeded its five-second timeout under concurrent build load and was rerun serially with a 15-second ceiling.

## Release checks and remaining risks

- Verify Render/Cloudflare ingress paths, header rewriting and direct-origin access. Express retains `trust proxy = 1`. The direct-connection spoofing test uses untrusted proxy headers. It does not certify deployed proxy identity. Confirm the one-hop assumption before release, or configure trusted ingress boundaries as a separate infrastructure decision.
- Verify shared Redis connectivity from every replica and the atomic counter/lease commands against disposable staging Redis. Current focused distributed tests use isolated mock counters. Redis outage public fallback is process-local.
- Measure 429s by policy, admission latency, database/cache load and diner arrival bursts. Tune provisional values from staging and production evidence. Preserve stricter payment/authentication/reservation policies.
- Repeat real mobile reconnection, sleep/wake, expiration, order readiness/cancellation and same-device revisit journeys in staging. Check multiple tabs under the eight-stream visit cap.
- Review the pre-existing reservation source assertion separately. A successful compile alone does not establish production readiness.

## Phase 2 boundary

Remaining work includes sharing public configuration and canonical menu reads, avoiding popular reads on Saved, avoiding language-driven current-order refetches, and consolidating compatible current-order snapshots and SSE subscriptions. This phase leaves those request duplication paths in place.
