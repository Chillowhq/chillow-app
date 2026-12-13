import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const [
  bottomNavigation,
  customerLayout,
  menuView,
  savedRoute,
  savedStorage,
  savedHook,
  cartBar,
] = await Promise.all([
  readFile(new URL("./components/guest-bottom-navigation.tsx", import.meta.url), "utf8"),
  readFile(new URL("./app/s/[servicePointId]/layout.tsx", import.meta.url), "utf8"),
  readFile(new URL("./components/table-menu-view.tsx", import.meta.url), "utf8"),
  readFile(new URL("./app/s/[servicePointId]/saved/page.tsx", import.meta.url), "utf8"),
  readFile(new URL("./lib/saved-menu-items.ts", import.meta.url), "utf8"),
  readFile(new URL("./hooks/use-saved-menu-items.ts", import.meta.url), "utf8"),
  readFile(new URL("./components/cart-bar.tsx", import.meta.url), "utf8"),
])

test("mobile QR navigation provides enabled routes and active states", () => {
  assert.match(customerLayout, /<GuestBottomNavigation>\{children\}<\/GuestBottomNavigation>/)
  assert.match(customerLayout, /<GuestLanguageProvider>/)
  assert.match(bottomNavigation, /label: t\("navigation\.menu"\), href: `\$\{basePath\}\/menu`/)
  assert.match(bottomNavigation, /label: t\("navigation\.saved"\), href: `\$\{basePath\}\/saved`/)
  assert.match(bottomNavigation, /label: t\("navigation\.basket"\), href: `\$\{basePath\}\/order`/)
  assert.match(bottomNavigation, /label: t\("navigation\.orders"\), href: `\$\{basePath\}\/orders`/)
  assert.match(bottomNavigation, /label: t\("navigation\.help"\), href: `\$\{basePath\}\/waitstaff-request`/)
  assert.match(bottomNavigation, /id: "help", label: t\("navigation\.help"\)/)
  assert.doesNotMatch(bottomNavigation, /callWaiterEnabled/)
  assert.match(bottomNavigation, /repeat\(\$\{tabs\.length\}, minmax\(0, 1fr\)\)/)
  assert.match(bottomNavigation, /aria-current=\{isActive \? "page" : undefined\}/)
  assert.match(bottomNavigation, /itemCount > 0/)
  assert.match(bottomNavigation, /md:hidden/)
  assert.match(bottomNavigation, /env\(safe-area-inset-bottom\)/)
  assert.match(bottomNavigation, /var\(--brand-secondary, #2B304C\)/)
  assert.match(bottomNavigation, /linear-gradient\(to bottom right, var\(--brand-gradient-from, #EA601A\), var\(--brand-gradient-to, #ff8c42\)\)/)
})

test("navigation stays available through the in-app basket while preserving confirmation focus", () => {
  assert.match(bottomNavigation, /HIDDEN_NAVIGATION_SEGMENTS = new Set\(\["confirmation"\]\)/)
  assert.match(bottomNavigation, /if \(section === "order"\) return "basket"/)
  assert.match(bottomNavigation, /useCartStore/)
  assert.match(cartBar, /isWaiterMode \? "" : "hidden md:block"/)
  assert.doesNotMatch(bottomNavigation, /payments\/checkout|apiClient\.post|calculateCheckoutEstimate/)
})

test("Saved uses current canonical menu data and existing menu detail/cart components", () => {
  assert.match(savedRoute, /<TableMenuView businessId=\{businessId\} servicePointId=\{servicePointId\} view="saved"/)
  assert.match(savedRoute, /getStoredBusinessId\(\)/)
  assert.match(menuView, /view\?: "menu" \| "saved"/)
  assert.match(menuView, /menuItems\.filter\(\(item\) => Boolean\(item\.id\) && savedItemIds\.includes\(item\.id!\)\)/)
  assert.match(menuView, /<ItemDetailSheet/)
  assert.match(menuView, /<MenuCard/)
  assert.match(menuView, /isBusinessOpen=\{isOpen\}/)
  assert.match(menuView, /t\("saved\.emptyTitle"\)/)
  assert.match(menuView, /isQrOrderingDisabled \|\| isSavedView/)
  assert.match(menuView, /useGuestMenu\(\)/)
  assert.doesNotMatch(menuView, /favorites|favourites/i)
})

test("saved meals persist only canonical business and item identifiers and fail safely", () => {
  assert.match(savedStorage, /type SavedMenuItemRef = \{[\s\S]*businessId: string[\s\S]*itemId: string/)
  assert.match(savedStorage, /SAVED_MENU_ITEMS_STORAGE_KEY = "chillow-saved-menu-items"/)
  assert.match(savedStorage, /JSON\.parse\(raw\)/)
  assert.match(savedStorage, /catch \{[\s\S]*return \[\]/)
  assert.match(savedStorage, /localStorage\.setItem\(SAVED_MENU_ITEMS_STORAGE_KEY, JSON\.stringify\(next\)\)/)
  assert.match(savedHook, /item\.businessId === businessId/)
  assert.match(savedHook, /window\.addEventListener\("storage", handleStorageChange\)/)
  assert.match(savedHook, /SAVED_MENU_ITEMS_CHANGE_EVENT/)
  assert.doesNotMatch(savedStorage, /price|description|payment|session/i)
})
