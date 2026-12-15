# FACILITY360 — Database Backup, Recovery & Infrastructure Controls

---

## 1. Local Docker vs Cloud IaC Honest Separation

| Control Area | Local Development State (`infra/docker-compose.yml`) | Production Cloud IaC Specification (`infra/cloud/terraform/main.tf`) | Live Verification Status |
|---|---|---|---|
| **PostgreSQL Version** | `postgres:17` (`PostgreSQL 17.12` running locally) | AWS RDS PostgreSQL 17 Multi-AZ (`db.r7g.large`, primary + read replica) | **Verified local** (`17.12`) |
| **Encryption at Rest** | Docker local volume (host disk) | `storage_encrypted = true` with customer-managed AWS KMS key (`facility360_data`, annual rotation enabled) | **Defined in Terraform** (requires cloud provisioning) |
| **Backup Retention & PITR** | Manual `pg_dump` verification | `backup_retention_period = 35`, `multi_az = true`, `deletion_protection = true`, `skip_final_snapshot = false` | **Defined in Terraform**; `pg_dump` schema+RLS verified locally |
| **Secret Rotation** | Local `.env` (dual `DATABASE_URL` + `MIGRATION_DATABASE_URL`) | AWS Secrets Manager (`aws_secretsmanager_secret.app_runtime`, `manage_master_user_password = true`) + K8s `facility360-api-secrets` | **Defined in Terraform/K8s** |
| **Network Isolation** | `localhost:5432` Docker port mapping | 3-Tier VPC (`private_data` subnets) + K8s `NetworkPolicy` (`default-deny-all`, `isolate-web-from-data-tier`) | **Defined in Terraform/K8s** |
| **Transport Encryption (TLS)** | Local loopback (`ssl` omitted locally) | AWS RDS enforces TLS; production `DATABASE_URL` must configure `sslmode=require` / `verify-full` | **IaC/runbook prerequisite** before external DB traffic |

---

## 2. Logical Dump & RLS Preservation Verification

Verified non-destructively in this session via `pg_dump -U facility360 -d facility360 --schema-only --no-owner` against PostgreSQL 17.12:

- **Dump Size:** `10,593` SQL lines captured cleanly.
- **RLS Preservation:** `124` `ENABLE ROW LEVEL SECURITY` statements + `124` `FORCE ROW LEVEL SECURITY` statements + `145` `CREATE POLICY` statements + `6` `CREATE TRIGGER` cross-tenant guards preserved verbatim in logical dump output.

---

## 3. Recovery Runbook (Preserving Least-Privilege & RLS)

When restoring a database snapshot to a fresh PostgreSQL instance or disaster-recovery cluster:
1. Restore full logical dump (`pg_restore` / `psql`) as database owner `facility360` (so `ENABLE/FORCE ROW LEVEL SECURITY`, policies, functions, and triggers restore intact).
2. Re-apply `packages/database/scripts/rls-role.sql` to ensure `facility360_app` and `facility360_worker` exist with `NOSUPERUSER NOBYPASSRLS NOINHERIT`, clean `public` schema `CREATE` revocation, and `REVOKE UPDATE, DELETE` on audit tables.
3. Run `DATABASE_URL=<runtime_url> pnpm --filter @facility360/database db:verify-rls` BEFORE routing live traffic to confirm 100% RLS coverage and non-superuser connection identity.
