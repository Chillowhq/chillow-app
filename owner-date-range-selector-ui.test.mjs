import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const selectorUrl = new URL("./components/shared/DateRangeSelector.tsx", import.meta.url)
const analyticsSelectorUrl = new URL("./components/analytics/shared/AnalyticsRangeSelector.tsx", import.meta.url)
const pages = {
  orders: new URL("./app/owner/orders/page.tsx", import.meta.url),
  transactions: new URL("./app/owner/transactions/page.tsx", import.meta.url),
  feedback: new URL("./app/owner/feedback/page.tsx", import.meta.url),
  guests: new URL("./components/owner/crm/CrmCustomersView.tsx", import.meta.url),
}

test("shared owner date-range selector provides the standard presets and explicit custom validation", async () => {
  const selector = await readFile(selectorUrl, "utf8")

  for (const preset of ["today", "yesterday", "7days", "thisMonth", "custom"]) {
    assert.match(selector, new RegExp(`value: "${preset}"`))
  }
  assert.match(selector, /Popover/)
  assert.match(selector, /customRangeHasInvalidOrder/)
  assert.match(selector, /The end date must be on or after the start date\./)
  assert.match(selector, /max=\{draftRange\.to \|\| undefined\}/)
  assert.match(selector, /min=\{draftRange\.from \|\| undefined\}/)
  assert.match(selector, /onCustomRangeApply\(draftRange\)/)
  assert.match(selector, /overflow-x-auto/)
  assert.match(selector, /aria-pressed/)
})

test("Orders, Transactions, Feedback, and Guests use the shared selector", async () => {
  const source = await Promise.all(
    Object.values(pages).map((pageUrl) => readFile(pageUrl, "utf8")),
  )

  for (const page of source) {
    assert.match(page, /DateRangeSelector/)
    assert.match(page, /onCustomRangeApply/)
  }
})

test("each owner page preserves its date-range API contract and default", async () => {
  const [orders, transactions, feedback, guests] = await Promise.all(
    Object.values(pages).map((pageUrl) => readFile(pageUrl, "utf8")),
  )

  assert.match(orders, /useState<TimeRange>\("today"\)/)
  assert.match(orders, /params\.set\("from", customRange\.from\)/)
  assert.match(orders, /params\.set\("to", customRange\.to\)/)

  assert.match(transactions, /useState<TransactionTimeRange>\("today"\)/)
  assert.match(transactions, /queryParams\.set\("from", customRange\.from\)/)
  assert.match(transactions, /queryParams\.set\("to", customRange\.to\)/)

  assert.match(feedback, /useState<FeedbackRange>\("thisMonth"\)/)
  assert.match(feedback, /range === "custom" \? customRange\.from : undefined/)
  assert.match(feedback, /range === "custom" \? customRange\.to : undefined/)

  assert.match(guests, /useState<CrmDateRange>\("all"\)/)
  assert.match(guests, /value: "last7", label: "Last 7 days"/)
  assert.match(guests, /queryParams\.append\("startDate", customRange\.from\)/)
  assert.match(guests, /queryParams\.append\("endDate", customRange\.to\)/)
})

test("Analytics retains its independent date-range selector", async () => {
  const analyticsSelector = await readFile(analyticsSelectorUrl, "utf8")

  assert.match(analyticsSelector, /export function AnalyticsRangeSelector/)
  assert.doesNotMatch(analyticsSelector, /components\/shared\/DateRangeSelector/)
})
