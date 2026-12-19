# FACILITY360 — Database, Security, Finance & Infrastructure Evidence Audit

**Audit Date:** 2026-12-19  
**Branch:** `main` (`63d86128adec60ad075a278bced34d755f633a8b`)  
**Sources Verified:** `packages/database/prisma/schema.prisma`, `packages/database/scripts/verify-rls-coverage.ts`, `packages/database/scripts/rls-role.sql`, `services/realtime-gateway/src/main.ts`, `infra/terraform/main.tf`, `infra/cloud/terraform/main.tf`, `infra/k8s/*.yaml`.

---

## 1. PostgreSQL RLS & Role Separation (Explaining 360 vs 358 Tables)

- **Schema Size:** `packages/database/prisma/schema.prisma` defines **359 models** and **153 enums**. Together with Prisma's implicit many-to-many join table `_TicketAgentMessages`, the `public` schema contains **360 tables** (excluding `_prisma_migrations`).
- **358 of 360 Protected Explanation:**
  - `packages/database/scripts/verify-rls-coverage.ts` defines `INTENTIONALLY_GLOBAL_OR_USER_SCOPED_TABLES` containing 3 tables: `users`, `user_profiles`, and `_TicketAgentMessages`.
  - `user_profiles` has `ENABLE ROW LEVEL SECURITY` (applied in `20261225000000_prompt10_maintenance_cmms/migration.sql`).
  - `users` (global identity anchor) and `_TicketAgentMessages` (implicit join table) are the **2** intentional exceptions without tenant RLS, leaving **358 tables** protected with `ENABLE` + `FORCE ROW LEVEL SECURITY` and policies.
- **Runtime vs Migration Roles (`packages/database/scripts/rls-role.sql`):**
  - Migration owner: `facility360` (used for `prisma migrate deploy` and `db:seed`).
  - Runtime roles: `facility360_app` and `facility360_worker` created with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`.
  - `REVOKE CREATE ON SCHEMA public` is enforced for `PUBLIC`, `facility360_app`, and `facility360_worker`.
  - `REVOKE UPDATE, DELETE` is enforced on immutable audit tables: `audit_logs`, `login_audit_logs`, `organisation_lifecycle_events`, `occupancy_audit_events`, `security_audit_events`, and `incident_timeline`.
- **Function Hardening:** `verify-rls-coverage.ts` inspects all `public` schema functions (`12` functions reported in Phase 21) to ensure no unapproved `SECURITY DEFINER` functions exist and every function pins `search_path=`.

---

## 2. Application, Realtime, Storage & Finance Security Boundaries

| Domain | Implemented Boundary | Verification / Configuration Status |
|---|---|---|
| **Multi-Tenant Context** | `Organisation` is canonical tenant; `withTenantContext` / `withPlatformContext` set PostgreSQL session GUCs | Verified in `prompt02` & `prompt05` E2E |
| **Auth & Sessions** | `JwtAuthGuard` checks `sid` revocation in Redis, `User.status === ACTIVE`, CSRF double-submit on cookies | Verified in `prompt03` E2E |
| **RBAC / ABAC / SoD** | 38 system roles, 105 permissions (`packages/permissions`), delegation & approval authority checks | Verified in `prompt04` E2E |
| **Realtime Gateway** | `services/realtime-gateway/src/main.ts` verifies JWT + checks `rt:revoked:sid:*` / `rt:revoked:user:*` in Redis | Build passes; **no automated WebSocket test suite** |
| **Document Storage** | S3 presigned URLs + `POST /storage/confirm` magic-byte validation (`StorageService`) | Verified against S3Mock locally; **prod S3/R2 `CONFIGURATION REQUIRED`** |
| **Finance & Payments** | Double-entry journals, effective-dated GST/tax rules, server-side Razorpay signature & raw webhook verification rule (**never mark PAID from client reference/screenshot alone**) | Unit/E2E tested with mocks; **live Razorpay keys `CONFIGURATION REQUIRED`** |
| **Platform Support Access** | Controlled, time-bound, tenant-consented support impersonation & audit trail | Verified in `prompt19` E2E |

---

## 3. Cloud Infrastructure, IaC & Disaster Recovery Reality Check

| Asset | What Actually Exists in Repo | Operational / Provisioning Status |
|---|---|---|
| `infra/terraform/main.tf` | 41-line Terraform config provisioning a single private, versioned, AES256-encrypted AWS S3 bucket (`aws_s3_bucket.private_documents`) | **Code exists — NOT provisioned; S3-only** (not full cloud infra) |
| `infra/cloud/terraform/main.tf` | 246-line Terraform blueprint (KMS, 3-tier VPC, subnets, S3, etc.) | **Blueprint exists — NOT applied / NOT provisioned** |
| `infra/docker/*.Dockerfile` | 4 multi-stage non-root Dockerfiles (`api`, `web`, `realtime`, `workers`) | **Code exists — container runtime smoke in staging NOT executed** |
| `infra/k8s/*.yaml` | Kubernetes deployment & HA manifests | **Manifests exist — NOT deployed to cluster** |
| Backup & DR (`docs/operations/BACKUP-AND-DISASTER-RECOVERY.md`) | Documented RPO/RTO & restore procedures | **UNTESTED — no live PostgreSQL/S3 restore drill executed** |

> **Audit Rule Preserved:** Backups are **NOT** claimed recoverable until an actual restore drill is executed and logged in staging.
