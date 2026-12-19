import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const read = (path) => readFile(new URL(`./${path}`, import.meta.url), "utf8")

test("analytics header keeps identity and refresh controls above the range selector", async () => {
  const header = await read("components/analytics/shared/AnalyticsHeader.tsx")
  assert.match(header, /Historical reporting &amp; business insights/)
  assert.match(header, /AnalyticsRefreshControl/)
  assert.match(header, /className="mt-4 min-w-0 max-w-full"/)
  assert.match(header, /AnalyticsRangeSelector/)
})

test("analytics refresh control keeps its label width stable while loading", async () => {
  const refresh = await read("components/analytics/shared/AnalyticsRefreshControl.tsx")
  assert.match(refresh, /className="min-w-\[6\.25rem\] justify-center"/)
  assert.match(refresh, /aria-busy=\{refreshing\}/)
  assert.match(refresh, /\{refreshing \? "Refreshing analytics" : ""\}/)
  assert.match(refresh, /\n\s+Refresh\n/)
  assert.doesNotMatch(refresh, /\{refreshing \? "Refreshing" : "Refresh"\}/)
})

test("analytics keeps the real header mounted while initial report content loads", async () => {
  const page = await read("app/owner/analytics/page.tsx")
  assert.doesNotMatch(page, /if \(!isLocked && loading && !data\)/)
  assert.match(page, /<AnalyticsHeader/)
  assert.match(page, /<AnalyticsSkeleton showHeader=\{false\} \/>/)
})
