# Legacy inventory development-data assessment

This document is a cleanup plan, not authorization to modify data. Legacy
menu-level stock execution and migration routes have been removed from the
working backend; old development records have not been inspected or changed.

## Read-only inventory

Run `scripts/inspect-legacy-inventory.mongosh.js` using a read-only account
against an independently verified local development MongoDB instance. The script
requires `CHILLOW_DEV_MONGO_URI` with `directConnection=true` and an explicitly
named `CHILLOW_DEV_DATABASE` beginning with `chillow_dev_`, `chillow_test_`,
`quickserve_dev_`, or `quickserve_test_`. A localhost tunnel can point to a
remote database; verify the endpoint separately before connecting. The script
prints counts, not records, and makes no writes.

## Scope to review before any approved reset

- `menuitems`: menu items whose direct `trackStock` flag is set but which have
  no active Simple Stock mapping. A menu item may instead be linked to an
  ingredient recipe; preserve that relationship when deciding what to recreate.
- `inventoryreservations`: reservations with nonempty `legacyComponents`.
  Mixed reservations may also contain canonical stock and ingredient allocations.
- `orders`: orders with legacy or mixed stock deduction authority, including
  older deducted orders without an explicit semantics version.
- `pendingcheckouts`: pending checkout records linked to affected reservations.
  Check provider state and the order lifecycle before proposing any cleanup.
- `menuinventoryrecipes`: migration metadata or a `legacy_rollback` reason can
  identify affected records; neither alone proves that a record should be deleted.
- `inventoryitems` and `inventorymovements`: preserve canonical balances,
  reservations and ledger history unless a separately reviewed test-data reset
  identifies specific disposable records and all their dependencies.

Deleting and recreating menu items alone is insufficient if affected orders,
reservations or pending checkouts still refer to them. Never bulk-delete mixed
reservations without first resolving their canonical allocations. Preserve
businesses, users, hotel data, payments, billing and unrelated inventory.

## Recommendation

Do not reset anything yet. The diagnostic has not been run against the user's
database, so the presence and number of incompatible records are unknown.
Review the counts and record-level dependencies in the designated development
environment, then obtain explicit approval for any exact destructive targets.
