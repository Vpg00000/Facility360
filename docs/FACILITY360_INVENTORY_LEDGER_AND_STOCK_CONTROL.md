# FACILITY360 — Inventory Ledger & Stock Control

| Movement Type | Source Stock | Destination Stock | Available | Reserved | In-Transit | Ledger |
|---|---:|---:|---:|---:|---:|---|
| `GRN_IN` | — | +qty | +qty | 0 | 0 | Immutable |
| `ISSUE_OUT` | -qty | — | -qty | -if reserved | 0 | Immutable |
| `RESERVATION` | 0 | 0 | -qty | +qty | 0 | Immutable |
| `RESERVATION_RELEASE` | 0 | 0 | +qty | -qty | 0 | Immutable |
| `STOCK_TRANSFER_OUT` | -qty | 0 | -qty | 0 | +qty | Immutable |
| `STOCK_TRANSFER_IN` | 0 | +qty | +qty | 0 | -qty | Immutable |
| `STOCK_FOUND` / `STOCK_LOST` | ±qty | — | ±qty | 0 | 0 | Immutable |
| `SUPPLIER_RETURN` | -qty | — | -qty | 0 | 0 | Immutable |
