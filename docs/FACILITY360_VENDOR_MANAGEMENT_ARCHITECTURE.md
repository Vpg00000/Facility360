# FACILITY360 — Vendor Management Architecture

- **Canonical Model:** `Vendor` (`vendors`), `VendorDocument` (`vendor_documents`), `VendorBankAccount` (`vendor_bank_accounts`), `VendorEvaluation` (`vendor_evaluations`).
- **Service & Controller:** `VendorOperationsService`, `VendorOperationsController` under `apps/api/src/modules/procurement/`.
- **Sensitive Data Protection:** Bank account numbers are AES-256-GCM encrypted at rest (`accountNumberEncrypted`), stored with masked representation (`accountNumberMasked`), and gated by `proc:vendors:bank:read` and `proc:vendors:bank:manage`.
- **Self-Service Portal:** `/procurement/vendor-portal/me`, `/purchase-orders`, and `/purchase-orders/:id/acknowledge` strictly scoped to `portalUserId = ctx.userId` and blocked when `verificationStatus === "SUSPENDED"`.
