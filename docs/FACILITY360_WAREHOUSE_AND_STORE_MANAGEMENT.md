# FACILITY360 — Warehouse & Store Management

```mermaid
flowchart LR
  Warehouse --> InventoryStore --> Zone --> Aisle --> Rack --> Shelf --> Bin
```

- **Models:** `Warehouse` (`warehouses`), `InventoryStore` (`inventory_stores`), `StorageLocation` (`storage_locations` with self-referential `parentId`).
- **Validation:** `WarehouseInventoryService.createLocation` enforces that `parentId` belongs to the same `tenantId` and `storeId`.
