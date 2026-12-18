# FACILITY360 — Inventory Audit & Valuation

- **Physical Stocktake (`POST /procurement/stocktakes`, `/:id/counts`, `/:id/approve`):** Snapshots `StockBalance` into `StocktakeLine.bookQty`, computes `varianceQty = countedQty - bookQty`, and requires `inv:stock:adjust:approve` to post `STOCK_FOUND` / `STOCK_LOST` ledger movements.
- **Operational Valuation (`GET /procurement/dashboard`):** Reports `operationalValuationInr` with `operationalEstimateOnly: true`, explicitly distinguishing operational estimates from Phase 14 GL postings.
