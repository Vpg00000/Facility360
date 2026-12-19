# FACILITY360 — Tax Configuration

- **Model:** `TaxRule` (`tax_rules`) supporting HSN/SAC codes, effective date ranges (`effectiveFrom`, `effectiveTo`), and server-side CGST/SGST vs IGST calculation via `calculateGstLine` and `resolveEffectiveTaxRate` in `@facility360/billing`.
- **Immutability:** `InvoiceItem` freezes `frozenTaxRate`, `supplyType`, `cgstInr`, `sgstInr`, and `igstInr` at issue time.
