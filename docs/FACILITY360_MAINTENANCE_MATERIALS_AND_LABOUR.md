# FACILITY360 — Maintenance Materials, Labour & Cost Tracking

## Models

- **`WorkOrderMaterial`** — workOrderId, itemName/sku reference, `quantityRequested`, `quantityApproved`, `quantityIssued`, `quantityConsumed`, `quantityReturned`, unitCostInr?, status (`MaterialRequestStatus`: REQUESTED/APPROVED/RESERVED/ISSUED/PARTIALLY_ISSUED/RETURNED/CANCELLED), storeReference?, requestedById, approvedById, issuedById, receivedById, timestamps, notes.
- **`WorkOrderLabour`** — workOrderId, technicianId (user), minutes, hourlyRateInr?, category (regular/overtime), notes, timestamps.
- **`MaintenanceCostReference`** — workOrderId, costType (MATERIAL/LABOUR/VENDOR_SERVICE/OTHER), amountInr, reference (invoice/PO/doc), approvedById, status.

## Workflow

- `POST /work-orders/:id/materials` — request (status REQUESTED).
- `PATCH /work-orders/materials/:id/approve {quantityApproved}` — approver records approved qty.
- Issue/consume/return recorded via status transitions on the same record (quantities tracked separately — no stock mutation).
- `POST /work-orders/:id/labour` — labour entry with minutes + rate → `labourMinutes` rolled up on WO.
- `POST /work-orders/cost-references` — external/vendor cost reference with approval fields.
- WO totals surface via `materialCostInr`, `vendorCostInr`, `labourMinutes` on the WorkOrder row.

## Boundaries (later phases own the engines)

- **Inventory (Phase 13):** no direct stock mutation — quantities are operational records; `storeReference` is a free-text/UUID reference. Stock check/reserve/issue against a warehouse is NOT implemented here.
- **Procurement:** shortage path = WO → `WAITING_FOR_PARTS` status (enforced by state machine); no automatic PO creation.
- **Finance (Phase 14):** cost references are operational estimates with approval metadata — no invoices, payments, or ledger entries are created.

## Rules

- Material approval permission-gated; cross-tenant WO access rejected before any write.
- Costs are never fabricated — fields stay null until real values are recorded.
