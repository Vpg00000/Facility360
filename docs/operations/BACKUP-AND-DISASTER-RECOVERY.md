# FACILITY360 — Backup, Retention & Disaster Recovery Plan

**Owner:** Facility360 Technologies Private Limited  
**Recovery Objectives:** **RPO <= 5 minutes** (RDS PITR WAL archiving) • **RTO <= 30 minutes**  

---

## 1. Automated Backup Architecture
- **PostgreSQL 17 (AWS RDS Multi-AZ):**
  - Continuous Write-Ahead Log (WAL) streaming enabling Point-in-Time Recovery (PITR) to any second within a 35-day retention window.
  - Automated daily full snapshots copied cross-region (`ap-south-1` Mumbai → `ap-southeast-1` Singapore or secondary Indian DR region per compliance policy).
  - Pre-migration mandatory snapshot before applying any Prisma schema release (`prisma migrate deploy`).
- **Object Storage (S3 / MinIO):**
  - Bucket versioning enabled + server-side KMS encryption (`SSE-KMS`) for maintenance photos, KYC contracts, and GST invoice PDFs.
- **Redis 7 (Cache / Queues):**
  - AOF (`appendonly yes`) persistence for BullMQ job queues; ephemeral rate-limit/session caches gracefully rebuild on failover.

## 2. Statutory & DPDP Data Retention Policy
- **Financial & Tax Records (`invoices`, `invoice_items`, `credit_debit_notes`, `journal_entries`, `expenses`, `subscription_payment_transactions`):** Retained **8+ years** (immutable after issuance per Indian GST/Companies Act compliance).
- **Employment, Contracts & Audit Logs (`service_contracts`, `audit_logs`, `login_audit_logs`):** Retained per statutory retention schedule (`audit_logs` immutable append-only).
- **Personal Identifiable Data (`users`, `user_profiles`):** On DPDP Right-to-Erasure requests (`POST /api/v1/enterprise/dpdp/anonymise-user/:userId`), PII (`email`, `phone`, `fullName`, `avatarKey`) is scrubbed, sessions revoked, and status set to `DEACTIVATED` while linked financial & audit records preserve referential integrity.

## 3. Database Restoration & Verification Drill
Run quarterly in an isolated staging environment:
1. Restore latest encrypted RDS snapshot to staging cluster (`facility360-dr-test`).
2. Verify Row-Level Security enforcement on restored DB (`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relkind = 'r'`).
3. Verify double-entry accounting invariant (`SUM(total_debit_inr) == SUM(total_credit_inr)` across `journal_entries`).
4. Run `pnpm --filter @facility360/api test` (security & cross-tenant isolation suites) against restored snapshot.
5. Sign off DR drill timestamp in `platform` audit logs.
