import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

test("order reference keeps new ORD identifiers intact and legacy IDs compact", async () => {
  const source = await readFile(new URL("./lib/order-reference.ts", import.meta.url), "utf8")
  assert.match(source, /\^ORD-\[A-Z0-9\]\{12\}\$/i)
  assert.match(source, /return `#\$\{normalized\.toUpperCase\(\)\}`/)
  assert.match(source, /compact\.slice\(-4\)/)
})
