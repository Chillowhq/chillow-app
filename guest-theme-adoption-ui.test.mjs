import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const root = new URL(".", import.meta.url)
const source = (path) => readFile(new URL(path, root), "utf8")

test("customer routes use the shared Guest Appearance scope", async () => {
  const routes = [
    "app/b/[countryCode]/[businessSlug]/page.tsx",
    "app/reserve/[countryCode]/[businessSlug]/page.tsx",
    "app/reservation/confirmation/[reservationId]/page.tsx",
    "app/reservation/pay/[secureToken]/page.tsx",
  ]
  for (const route of routes) {
    assert.match(await source(route), /GuestThemeScope/)
  }
})

test("guest theme foundation does not use deprecated structural background branding", async () => {
  const provider = await source("components/providers/customer-theme-provider.tsx")
  const scope = await source("components/providers/guest-theme-scope.tsx")
  const menu = await source("components/table-menu-view.tsx")
  assert.doesNotMatch(provider, /brand-background/)
  assert.doesNotMatch(scope, /brand-background/)
  assert.doesNotMatch(menu, /brand-background/)
})

test("CustomerThemeProvider resolves appearance independently of colour entitlement", async () => {
  const provider = await source("components/providers/customer-theme-provider.tsx")
  assert.match(provider, /data\?\.branding\?\.guestAppearance/)
  assert.match(provider, /const useBranding = Boolean\(data\?\.brandingAccess\?\.canUseBranding/)
})

test("guest portals and Feedback modal consume the shared semantic theme", async () => {
  const scope = await source("components/providers/guest-theme-scope.tsx")
  const feedback = await source("components/feedback-modal.tsx")
  assert.match(scope, /data-guest-appearance/)
  assert.match(scope, /document\.body/)
  assert.match(feedback, /bg-card text-card-foreground/)
  assert.match(feedback, /text-muted-foreground/)
  assert.doesNotMatch(feedback, /bg-white outline-none/)
})
