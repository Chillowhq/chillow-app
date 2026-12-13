import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"

const kitchen = fs.readFileSync(new URL("./app/kitchen/page.tsx", import.meta.url), "utf8")
const bar = fs.readFileSync(new URL("./app/bar/page.tsx", import.meta.url), "utf8")
const waitstaff = fs.readFileSync(new URL("./app/waitstaff/page.tsx", import.meta.url), "utf8")

test("kitchen and bar refresh their existing order endpoints after SSE reconnect", () => {
  assert.match(kitchen, /useEventSource\(sseUrl,[\s\S]*?\{\s*onReconnect:\s*fetchOrders\s*\}\)/)
  assert.match(bar, /useEventSource\(sseUrl,[\s\S]*?\{\s*onReconnect:\s*fetchOrders\s*\}\)/)
  assert.match(kitchen, /apiClient\.get\("\/kitchen"/)
  assert.match(bar, /apiClient\.get\("\/bar\/orders"/)
})

test("waitstaff reconnect refreshes orders and preserves waiter-call reconciliation", () => {
  assert.match(waitstaff, /onReconnect:\s*\(\)\s*=>\s*Promise\.all\(\[reconcileCalls\(\),\s*reconcileOrders\(\)\]\)/)
  assert.match(waitstaff, /apiClient\.get\("\/waitstaff"/)
  assert.match(waitstaff, /apiClient\.get\("\/waitstaff\/calls"/)
})

test("reconciliation avoids overlapping snapshots and discards stale order responses", () => {
  for (const [name, source] of [["kitchen", kitchen], ["bar", bar]]) {
    assert.match(source, /ordersFetchInFlightRef\.current/ , `${name} should coalesce order fetches`)
    assert.match(source, /ordersFetchPendingRef\.current/ , `${name} should queue a refresh after an in-flight fetch`)
    assert.match(source, /ordersRevisionRef\.current !== revisionAtStart/ , `${name} should reject stale snapshots`)
  }
  assert.match(waitstaff, /ordersReconciliationInFlightRef\.current/)
  assert.match(waitstaff, /ordersReconciliationPendingRef\.current/)
  assert.match(waitstaff, /ordersRevisionRef\.current !== revisionAtStart/)
  assert.match(waitstaff, /requestId !== ordersFetchSequenceRef\.current/)
})
