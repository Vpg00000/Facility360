# FACILITY360 — Asset Management Architecture

```mermaid
flowchart LR
    CAT["AssetCategory"] --> REG["Asset (Canonical Register)"]
    REG --> ID["AssetIdentifier (QR / Barcode / RFID / NFC)"]
    REG --> OWN["AssetOwnership & AssetCustody"]
    REG --> MOV["AssetMovement (Single & Bulk)"]
    REG --> WAR["AssetWarranty & AssetAMC"]
    REG --> CAL["AssetCalibration & Inspections"]
    REG --> DEP["AssetDepreciation & Valuation"]
    REG --> AUD["AssetAudit & AssetDisposal"]
    REG --> CMMS["Phase 10 WorkOrders & Meters"]
```

- **Canonical Asset Identity**: All 20 Phase 11 tables link to `Asset` (`assets`), preserving Phase 06 property hierarchy and Phase 10 maintenance history without creating duplicate registers.
- **Security**: PostgreSQL RLS + `FORCE ROW LEVEL SECURITY` on all 20 tables; `FINANCE_VIEW` gates financial exports/valuation; `StorageService` enforces `ops:assets:read` / `ops:assets:manage` + property scope for asset documents.
