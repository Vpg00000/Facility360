# FACILITY360 — Batch, Serial & Expiry Tracking

- **Model:** `InventoryBatch` (`inventory_batches`) tracking `batchNumber`, `serialNumber`, `mfgDate`, `expiryDate`, `quantityOnHand`, `quantityReserved`, `unitCostInr`, and `status` (`AVAILABLE | QUARANTINE | EXPIRED | CONSUMED | RETURNED`).
- **Automated Expiry Sweep:** `facility360-procurement-alerts` BullMQ worker in `services/background-workers/src/main.ts` marks past-due `AVAILABLE` batches as `EXPIRED` per approved tenant context.
