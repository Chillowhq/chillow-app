import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const read = (path) => readFile(new URL(`./${path}`, import.meta.url), "utf8")

test("transactions use concise KPI labels with shared information tooltips", async () => {
  const page = await read("app/owner/transactions/page.tsx")
  assert.match(page, /MetricInfoTooltip/)
  assert.match(page, /Total revenue before Chillow fees\. Tips are excluded\./)
  assert.match(page, /Tips collected separately for staff and excluded from business revenue\./)
  assert.doesNotMatch(page, /card\.copy/)
})

test("feedback only adds a tooltip to the derived response metric", async () => {
  const inventory = await read("app/owner/inventory/page.tsx")
  const feedback = await read("app/owner/feedback/page.tsx")
  assert.match(feedback, /Feedback submissions divided by completed orders for this period\./)
  assert.doesNotMatch(feedback, /info=.*Total Reviews/)
  assert.match(inventory, /MetricInfoTooltip/)
  assert.match(inventory, /available quantity is above their low-stock threshold/)
  assert.match(inventory, /available quantity is zero or below after reservations/)
  assert.doesNotMatch(inventory, /<Link[^>]*>\s*<MetricInfoTooltip/)
})

test("food-service analytics keeps state visible and definitions on demand", async () => {
  const page = await read("components/analytics/food-service/FoodServiceAnalytics.tsx")
  assert.match(page, /title="Calls by Reason"/) 
  assert.doesNotMatch(page, /subtitle="Current request categories"/)
  assert.match(page, /No service calls in this period\./)
  assert.doesNotMatch(page, /subtitle="From request creation to staff action"/)
  assert.doesNotMatch(page, /subtitle="Operational service activity for the selected period"/)
  assert.match(page, /Ranked by number of orders placed/)
  assert.match(page, /Average time from service request creation to the first staff acknowledgement\./)
  assert.match(page, /Resolved service requests divided by all service requests in the selected period\./)
  assert.match(page, /Service requests that expired before resolution divided by all service requests in the selected period\./)
  assert.match(page, /Gross amount from paid orders in this service-point performance set\./)
  assert.match(page, /Paid orders attributed to staff through the offline payment channel\./)
  assert.match(page, /function MetricHeader/)
  assert.doesNotMatch(page, /description="From order creation to ready or completed"/)
  assert.doesNotMatch(page, /description="Across tipped paid orders"/)
  assert.doesNotMatch(page, /description="Tipped paid orders \/ all paid orders"/)
  assert.match(page, /flex flex-col items-center gap-2 text-center/)
})

test("shared and lodging analytics explain calculated metrics without changing values", async () => {
  const card = await read("components/analytics/shared/AnalyticsMetricCard.tsx")
  const summary = await read("components/analytics/shared/SharedAnalyticsSummary.tsx")
  const hotel = await read("components/analytics/hotel/HotelAnalytics.tsx")
  const lifecycle = await read("components/analytics/hotel/HotelLifecycleAnalytics.tsx")
  assert.match(card, /MetricInfoTooltip/)
  assert.match(card, /text-center text-2xl font-black/)
  assert.match(summary, /Paid revenue divided by the number of paid transactions/) 
  assert.match(hotel, /Paid booking revenue divided by the number of paid bookings/) 
  assert.match(hotel, /Occupied room nights divided by available room nights/) 
  assert.match(lifecycle, /Cancelled bookings divided by eligible bookings/) 
  assert.match(lifecycle, /Scheduled checkouts completed divided by scheduled checkouts/) 
})

test("CRM metric cards explain calculated customer metrics without changing card interactions", async () => {
  const card = await read("components/owner/OwnerMetricCard.tsx")
  const grid = await read("components/owner/crm/CrmMetricGrid.tsx")
  assert.match(card, /MetricInfoTooltip/)
  assert.match(grid, /Returning customers divided by active customers/)
  assert.match(grid, /Total visits divided by active customers/)
  assert.match(grid, /Customer revenue divided by total visits/)
  assert.match(grid, /current marketing consent divided by all lifetime customers/)
  assert.doesNotMatch(grid, /info=.*Total Customers/)
  assert.doesNotMatch(grid, /info=.*Total Visits/)
})
