# FACILITY360 — Vendor Performance & Evaluation

- **Evaluations:** `POST /procurement/vendors/:id/evaluations` records quality, price, delivery, and service ratings (1–5) with computed `overallScore` and evaluator `AuditLog`.
- **Live Performance Metrics (`GET /procurement/vendors/:id/performance`):** Computes `fulfillmentRatePct`, `onTimeDeliveryRatePct`, `returnCount`, `rfqResponseRatePct`, and `averageEvaluationScore` from actual `PurchaseOrder`, `GoodsReceipt`, `SupplierReturn`, and `RfqVendor` records. Returns `insufficientEvidence: true` when no PO/evaluation history exists.
