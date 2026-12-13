import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

const read = (path) => readFile(new URL(path, import.meta.url), "utf8")

test("menu inventory stock stays contextual and uses canonical operations", async () => {
  const [page, setupDialog, drawer] = await Promise.all([
    read("./app/owner/inventory/menu-items/page.tsx"),
    read("./components/owner/inventory/MenuItemStockDialog.tsx"),
    read("./components/owner/inventory/InventoryItemDrawer.tsx"),
  ])

  assert.match(page, /Set up stock/)
  assert.match(page, /Manage stock/)
  assert.match(page, /Manage ingredients/)
  assert.match(page, /MenuItemStockDialog/)
  assert.match(page, /InventoryItemDrawer/)
  assert.match(page, /hideLifecycleActions/)
  assert.match(page, /menuLinkedStockSettings/)
  assert.match(page, /MANAGER_PERMISSIONS\.INVENTORY_(VIEW|MANAGE)/)

  assert.match(setupDialog, /simple-stock\/menu-items\/\$\{encodeURIComponent\(menuItemId\)\}\/setup/)
  assert.match(setupDialog, /"Idempotency-Key"/)
  assert.match(setupDialog, /SIMPLE_STOCK_UNITS/)
  assert.match(setupDialog, /opening stock movement/)
  assert.match(setupDialog, /Use existing item/)
  assert.match(setupDialog, /Keep separate stock item/)

  assert.match(drawer, /contextTitle/)
  assert.match(drawer, /contextDescription/)
  assert.match(drawer, /hideLifecycleActions/)
  assert.match(drawer, /menuLinkedStockSettings/)
  assert.match(drawer, /Stock settings/)
  assert.match(drawer, /Measurement unit/)
  assert.match(drawer, /Save settings/)
  assert.match(drawer, /\{ lowStockThreshold \}/)
  assert.match(drawer, /!menuLinkedStockSettings \? \(/)
  assert.doesNotMatch(drawer, /\{contextTitle \? "Update stock settings" : "Edit item"\}/)
  assert.match(drawer, /Receive stock/)
  assert.match(drawer, /Record waste/)
  assert.match(drawer, /Correct stock count/)
  assert.match(drawer, /Stock history/)
})
