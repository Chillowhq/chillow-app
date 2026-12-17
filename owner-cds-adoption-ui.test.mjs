import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const migratedPages = [
  "app/owner/dashboard/page.tsx",
  "app/owner/orders/page.tsx",
  "app/owner/transactions/page.tsx",
  "app/owner/feedback/page.tsx",
  "app/owner/menu/page.tsx",
  "app/owner/inventory/page.tsx",
  "app/owner/staff/page.tsx",
  "components/owner/crm/CrmCustomersView.tsx",
  "components/owner/crm/CrmMetricGrid.tsx",
]

test("migrated owner surfaces use CDS typography or shared owner primitives", async () => {
  const contents = await Promise.all(migratedPages.map((path) => readFile(path, "utf8")))
  for (const content of contents) {
    assert.match(content, /cds-(page-title|section-heading|card-heading|kpi-value|supporting-text)|DashboardMetricCard|OwnerMetricCard|PageHeader/)
  }
})

test("Analytics remains outside owner CDS adoption", async () => {
  const analyticsSelector = await readFile("components/analytics/shared/AnalyticsRangeSelector.tsx", "utf8")
  const analyticsMetric = await readFile("components/analytics/shared/AnalyticsMetricCard.tsx", "utf8")
  assert.doesNotMatch(analyticsSelector, /components\/shared\/DateRangeSelector/)
  assert.match(analyticsMetric, /AnalyticsMetricCard/)
})
