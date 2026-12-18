# FACILITY360 — Inventory Item Master & Unit Conversions

- **Model:** `InventoryItem` (`inventory_items`) with unique `(tenantId, sku)` and indexed `(tenantId, barcode)`, plus `UnitConversion` (`unit_conversions`).
- **Lookup:** `GET /procurement/items/lookup?code=...` resolves by SKU or barcode with store-level stock balances.
- **Conversions:** `POST /procurement/items/:id/conversions` configures positive decimal conversion factors between `fromUnit` and `toUnit` (e.g., `BOX -> UNIT` factor `10`).
