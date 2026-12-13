/*
 * Read-only development diagnostic. Run only against an explicitly designated
 * local development database with a read-only MongoDB account:
 *
 *   $env:CHILLOW_DEV_MONGO_URI = 'mongodb://127.0.0.1:27017/?directConnection=true'
 *   $env:CHILLOW_DEV_DATABASE = 'chillow_dev_example'
 *   mongosh --nodb --file scripts/inspect-legacy-inventory.mongosh.js
 *
 * Reports counts only. No documents are modified or removed. Local port
 * forwarding can point at a remote server: verify the target independently.
 */
const uri = process.env.CHILLOW_DEV_MONGO_URI
const databaseName = process.env.CHILLOW_DEV_DATABASE
if (!uri || !databaseName || !/^(?:chillow|quickserve)_(?:dev|test)_[a-z0-9_]+$/i.test(databaseName)) {
  throw new Error("Set CHILLOW_DEV_MONGO_URI and an explicit chillow_dev_*, chillow_test_*, quickserve_dev_* or quickserve_test_* database name.")
}
const parsedUri = new URL(uri)
if (parsedUri.protocol !== "mongodb:" || !["127.0.0.1", "localhost", "[::1]"].includes(parsedUri.hostname) ||
    parsedUri.searchParams.get("directConnection") !== "true" || parsedUri.searchParams.has("replicaSet")) {
  throw new Error("Only a direct connection to an explicitly selected local MongoDB instance is permitted.")
}
const database = new Mongo(uri).getDB(databaseName)
const legacyMenuPipeline = [
  { $match: { trackStock: true, archivedAt: null } },
  { $lookup: {
    from: "menuinventoryrecipes",
    let: { menuItemId: "$_id", businessId: "$businessId" },
    pipeline: [{ $match: { $expr: { $and: [
      { $eq: ["$menuItemId", "$$menuItemId"] },
      { $eq: ["$businessId", "$$businessId"] },
      { $eq: ["$mode", "simple"] },
      { $eq: ["$status", "active"] },
    ] } } }],
    as: "activeSimpleMapping",
  } },
  { $match: { "activeSimpleMapping.0": { $exists: false } } },
  { $count: "count" },
]
const countAggregate = (collection, pipeline) => collection.aggregate(pipeline).toArray()[0]?.count || 0
const legacyReservationFilter = { "legacyComponents.0": { $exists: true } }
const legacyOrderFilter = { $or: [
  { "inventoryDeductionLines.authority": "legacy_menu_item" },
  { inventorySemanticsVersion: { $in: ["legacy_menu_stock_v1", "mixed_bridge_v1", "mixed_reservation_v1"] }, inventoryDeducted: true },
  { inventorySemanticsVersion: { $exists: false }, inventoryDeducted: true },
] }
const legacyReservationIds = database.inventoryreservations.distinct("reservationId", legacyReservationFilter)
printjson({
  database: databaseName,
  directStockMenuItemsWithoutActiveSimpleMapping: countAggregate(database.menuitems, legacyMenuPipeline),
  legacyInventoryReservations: database.inventoryreservations.countDocuments(legacyReservationFilter),
  legacyOrders: database.orders.countDocuments(legacyOrderFilter),
  pendingCheckoutsLinkedToLegacyReservations: database.pendingcheckouts.countDocuments({
    inventoryReservationId: { $in: legacyReservationIds },
  }),
  mappingsWithMigrationMetadata: database.menuinventoryrecipes.countDocuments({ migration: { $ne: null, $exists: true } }),
  mappingsRolledBackToLegacy: database.menuinventoryrecipes.countDocuments({ disabledReason: "legacy_rollback" }),
})
