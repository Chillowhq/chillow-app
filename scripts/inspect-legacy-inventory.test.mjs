import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import vm from "node:vm"

const source = await readFile(new URL("./inspect-legacy-inventory.mongosh.js", import.meta.url), "utf8")

function runDiagnostic(uri, databaseName) {
  let connectionCount = 0
  let output
  const collection = {
    aggregate: () => ({ toArray: () => [{ count: 2 }] }),
    countDocuments: () => 3,
    distinct: () => ["reservation-1"],
  }
  function Mongo() {
    connectionCount += 1
    return { getDB: () => new Proxy({}, { get: () => collection }) }
  }
  const execute = () => vm.runInNewContext(source, {
    Mongo,
    URL,
    process: { env: { CHILLOW_DEV_MONGO_URI: uri, CHILLOW_DEV_DATABASE: databaseName } },
    printjson: (value) => { output = value },
  })
  return { execute, getConnectionCount: () => connectionCount, getOutput: () => output }
}

test("diagnostic refuses remote or undesignated databases before connecting", () => {
  for (const [uri, databaseName] of [
    ["mongodb://example.com:27017/?directConnection=true", "chillow_dev_test"],
    ["mongodb://127.0.0.1:27017/", "chillow_dev_test"],
    ["mongodb://127.0.0.1:27017/?directConnection=true&replicaSet=rs0", "chillow_dev_test"],
    ["mongodb://127.0.0.1:27017/?directConnection=true", "production"],
  ]) {
    const diagnostic = runDiagnostic(uri, databaseName)
    assert.throws(diagnostic.execute)
    assert.equal(diagnostic.getConnectionCount(), 0)
  }
})

test("diagnostic reports counts without issuing writes", () => {
  const diagnostic = runDiagnostic("mongodb://127.0.0.1:27017/?directConnection=true", "chillow_dev_test")
  diagnostic.execute()
  assert.equal(diagnostic.getConnectionCount(), 1)
  assert.equal(diagnostic.getOutput().directStockMenuItemsWithoutActiveSimpleMapping, 2)
  assert.equal(diagnostic.getOutput().legacyInventoryReservations, 3)
  assert.equal(diagnostic.getOutput().legacyOrders, 3)
  assert.equal(diagnostic.getOutput().pendingCheckoutsLinkedToLegacyReservations, 3)
})
