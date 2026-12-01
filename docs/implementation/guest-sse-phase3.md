# Phase 3 guest SSE connection consolidation

Implemented locally on 1 December 2026.

## 1. Exact source changes

| File in chillow-app | Purpose |
|---|---|
| `lib/guest-event-source.ts` | A visit-owned physical EventSource and independent subscriber lifecycle state |
| `components/providers/guest-event-source-provider.tsx` | Bind the transport to the current business, service point, visit generation, device binding and token |
| `components/providers/customer-guest-realtime-provider.tsx` | Place that owner outside the existing keyed runtime so normal navigation retains the stream |
| `hooks/use-event-source.ts` | Route compatible guest subscriptions to the shared owner and retain standalone behavior for other channels |
| `hooks/use-event-source.component.test.tsx` | Deterministic transport, lifecycle, isolation and cleanup regressions |
| `docs/implementation/guest-sse-phase3.md` | Implementation and verification report |

Ignored local test artifacts under `.tmp` contain the loopback replay, isolated build helper, build log and result JSON. Existing uncommitted changes were retained. No backend source changes were required for this phase.

## 2. Shared connection ownership

One mounted guest provider owns one physical stream for the current visit. `useEventSource` consumers keep their existing handler objects and options. Compatible guest URLs subscribe to that stream. The provider verifies the expected API origin/path, business, device binding and token before accepting a subscription. The identity also includes service point and local visit generation. Legacy token entries retain existing backend validation.

The first subscriber starts the stream once the provider activates. Removing an individual subscriber removes its callbacks. The provider retains the physical stream through route transitions and closes it on provider unmount, scope replacement or expiry. Local scope-change events, storage/foreground events and a one-second check detect scope changes. Every dispatch also checks that the original scope is still current, so queued events from a closed or obsolete stream are ignored.

Existing server token validation, event schema, visit routing, expiry enforcement, rate counters and distributed SSE leases remain authoritative. Client-side scope matching does not grant authorization. Non-guest channels and consumers outside this provider retain the previous standalone hook behavior.

The transport supports multiple callbacks for one event and event names introduced by a late subscriber. It parses each message once and invokes each currently registered callback with the same payload. Errors and rejected promises from one consumer are contained so sibling callbacks still run. Diagnostic messages omit stream URLs and tokens.

## 3. Handler and recovery compatibility

The notification, ETA, waitstaff, history and status handler bodies were not rewritten. Their current-order reads, snapshot coordination, event deduplication, notification persistence, translations, toasts, state transitions and calculations remain with the existing consumers.

| Consumer | Event subscriptions retained | Lifecycle behavior retained |
|---|---|---|
| Notifications | `order_created`, `order_updated`, `waiter_call_updated` | Initial post-connection synchronization, reconnect and foreground recovery |
| ETA widget | `order_created`, `order_updated` | Existing initial current-order read, reconnect and foreground recovery |
| Waitstaff request hook | `waiter_call_created`, `waiter_call_updated` | Existing activation read, reconnect and foreground recovery |
| Order history | `order_updated` | Existing initial read and cursor pagination; no new recovery callback |
| Current order status | `order_updated` | Existing detail read, reconnect and foreground recovery; historical status keeps its existing live-subscription gate |

Initial-open state is tracked per subscriber. A late subscriber joining an already open stream receives its own `onOpen` callback once. It does not cause existing subscribers to run recovery again. A subscriber joining during an interruption receives its initial-open callback on the next successful open, while previously opened subscribers receive `onReconnect`. Foreground recovery respects each subscriber's existing `recoverOnVisibility` option. Native EventSource reconnection remains responsible for network retries.

The hook's explicit `close` detaches that caller when sharing a transport. Current guest consumers do not call it. One consumer cannot close another consumer's connection.

## 4. Before and after measurements

The baseline is the accepted Phase 2 fixture replay. The same guest journey and server-arrival counting boundary are used after this change, with synthetic business/session responses, simulated translation completion, actual frontend UI and Phase 1 admission middleware backed by isolated mock counters. The production run uses a fresh isolated build. Telemetry transport is mocked and the external-provider guard remains enabled.

| Metric, extended journey | Phase 2 development | Phase 3 development | Phase 2 production | Phase 3 production |
|---|---:|---:|---:|---:|
| Accepted SSE openings | 7 | 1 | 7 | 1 |
| Peak simultaneous streams | 3 | 1 | 3 | 1 |
| Server-observed closures after tab exit | 7 | 1 | 7 | 1 |
| Current-order reads | 3 | 3 | 3 | 3 |
| Waitstaff recovery reads | 3 | 3 | 3 | 3 |
| History reads | 2 | 2 | 2 | 2 |
| Total API requests | 21 | 15 | 19 | 13 |

The six removed requests are SSE establishments. Configuration, canonical/popular menu, localization and order reads are retained. The normal replay has zero reconnection events and zero API failures. The shared stream remains open through Menu, Saved, Basket, Orders, Menu and the repeated circuit. The development language switch still causes zero current-order reads.

Development-only Strict Mode setup is tested separately. The deterministic test starts with active subscriptions and asserts at least one discarded setup connection, exactly one settled active connection, and full cleanup. Both normal browser replays recorded one JavaScript EventSource construction, one successful native open, zero native reconnects and zero errors. They deferred actual stream creation until after initial setup. Each server observed one accepted stream and one closure on tab exit. The fake Strict Mode test separately covers a discarded setup attempt.

### Reconnect and foreground fixture

A separate development run deliberately ended the server response once and then simulated foreground visibility. One JavaScript EventSource was constructed. It observed one error, one native reconnect and two successful opens. The server accepted two connections, peaked at one, and observed both close. There were no API failures.

The reconnect caused exactly two existing current-order reads and one waitstaff recovery read. Foreground return caused the same three reads and no new stream. These are the existing consumer callbacks, not a new snapshot strategy. The extended fault-injection journey therefore received 22 API requests, including seven requests added by the explicit reconnect/foreground test.

### Event delivery and callback counts

Deterministic tests verify three deliveries of one update with notifications, ETA and late-mounted history subscribed. A failing notification callback does not stop ETA receiving the ordered placed/preparing/ready sequence. Twenty rapid history mount/unmount cycles produce exactly three callbacks with history present and two after removal, without opening another physical stream or accumulating listeners.

The lifecycle test records three initial-open callbacks across three subscribers, two reconnect callbacks for established subscribers on one simulated native reopen, and two foreground callbacks when one subscriber opts out. Late listeners retain their own initial-open semantics. Queued old-source events after expiry, token change or local visit-generation change produce zero deliveries.

## 5. Tests and build verification

Before implementation, 11 existing component tests and 53 notification, order, waitstaff and visit source regressions passed. After implementation, the focused component run passed 31 tests across the new transport tests and existing notification, ETA, history and shared-data tests. The guest source regression run passed 68 tests. The backend read-only regression run passed 21 authorization/admission tests, including current-visit history separation, SSE ownership and lease admission/release. No tests were skipped in these focused runs.

Focused ESLint and standalone TypeScript passed. A fresh isolated webpack production build completed with exit code zero and generated all 41 static pages. The first interrupted temporary build had a corrupt generated JSON artifact and was replaced by that fresh verified build. No application source fix was needed for that test-environment issue.

Whitespace checks pass for Phase 3 source edits. A full working-tree check also reports unrelated trailing whitespace in `components/feedback-modal.tsx` at line 152. That existing working-tree content was preserved.

## 6. Behavior and scope review

The normal replay retains the same current-order, waitstaff and history read counts as Phase 2. Existing component and source regressions pass. No business-behavior regression was observed in the controlled checks. Callback exception isolation and late event-name registration are transport protections required for sharing. Non-guest streams remain independent.

No order snapshot cache, reconciliation change, query optimization, backend protocol change, backend admission change, new dependency or UI redesign was introduced. Phase 1 visit isolation and Phase 2 public data/localization ownership remain in place. Changes remain local and uncommitted.

## 7. Remaining staging checks

- Repeat actual mobile network loss, sleep/wake and proxy idle-timeout behavior in staging, including Safari.
- Verify revocation and expiry against real backend sessions and the existing server heartbeat/lease behavior. Local fixtures do not establish production revocation latency.
- Exercise real order preparation/readiness and waitstaff acknowledgement using approved staging records. Local tests use deterministic event payloads and mocked reads, with no customer orders, payments or communications.
- Confirm independent tabs each retain one authorized transport and close on leaving the guest app.
- Monitor connection churn, reconnects and admission responses after an authorized release. The fixture establishes functionality and request counts, not production capacity.
