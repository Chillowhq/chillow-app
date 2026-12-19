import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const ordersPageUrl = new URL("./app/owner/orders/page.tsx", import.meta.url)

test("filter refreshes preserve the Orders interface after the initial load", async () => {
  const page = await readFile(ordersPageUrl, "utf8")

  assert.match(page, /const hasLoadedOrdersRef = useRef\(false\)/)
  assert.match(page, /void fetchOrders\(FIRST_PAGE_REQUEST, \{ preserveRows: hasLoadedOrdersRef\.current \}\)/)
  assert.match(page, /if \(preserveRows\) \{\s*setIsPageLoading\(true\)/)
  assert.match(page, /<main className="space-y-5 p-4 sm:p-6" aria-busy=\{isPageLoading\}>/)
  assert.match(page, /role="status">Updating orders…/) 
  assert.match(page, /setStatusFilter\(option\.value\)/)
  assert.match(page, /setOrderTypeFilter\(/)
  assert.match(page, /setPaymentFilter\(/)
  assert.match(page, /setServicePointFilter\(/)
})
