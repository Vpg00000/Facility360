# FACILITY360 — Master Documentation and Release Risk Register

**Audit Date:** 2026-12-19  
**Branch:** `main` (`63d86128adec60ad075a278bced34d755f633a8b`)  
**Rule:** Risks remain **OPEN** until verified closure evidence is observed in code, tests, or staging drills.

---

## 1. Application, Security & QA Risks

| Risk ID | Category | Severity | Description & Evidence | Affected Area | Required Remediation & Verification | Status |
|---|---|---|---|---|---|---|
| **RSK-001** | QA / CI | **CRITICAL** | GitHub Actions CI run on `63d86128` failed during `adobe/s3mock:5.2.3` container health check (`curl -fsS http://localhost:9090/favicon.ico`), skipping all builds and tests. | `.github/workflows/ci.yml` | Fix S3Mock readiness check and achieve a clean green CI run on `main`. | **OPEN** |
| **RSK-002** | QA / API | **HIGH** | Two API E2E suites failed in the full 39-suite run (`prompt07-occupancy-lifecycle.e2e-spec.ts` and `phaseA-hardening.e2e-spec.ts`). | `apps/api/test/` | Fix both suites and re-run full `pnpm --filter @facility360/api test` with 39/39 passing. | **OPEN** |
| **RSK-003** | Database | **HIGH** | Migration ordering anomaly: synthetic `20261220`–`20261228` migrations sort after `20261219*` (Phases 14–21), plus duplicate prefixes (`20261218000000`, `20261227000000`) and out-of-order `20261214224919_department_head`. | `packages/database/prisma/migrations/` | Run `prisma migrate deploy` against an empty PostgreSQL 17 DB in CI; resolve any replay errors. | **OPEN** |
| **RSK-004** | QA / E2E | **HIGH** | Zero Playwright browser E2E tests and zero automated test suites for `apps/mobile`, `services/background-workers`, and `services/realtime-gateway`. | Web, Mobile, Services | Add Playwright critical-path E2E + worker/realtime integration tests + mobile device/simulator verification. | **OPEN** |
| **RSK-005** | Infra / DR | **HIGH** | Cloud Terraform (`infra/terraform/main.tf` is S3-only; `infra/cloud/terraform/main.tf` is unapplied), Kubernetes manifests, and backup/DR restore procedures have never been provisioned or restore-tested. | `infra/`, `docs/operations/` | Provision staging environment and execute a documented PostgreSQL PITR + S3 restore drill. | **OPEN** |
| **RSK-006** | Mobile | **MEDIUM** | Mobile app has only 2 screen files (`CustomerScreen.tsx`, `WorkforceScreen.tsx`) and `tsc --noEmit` only; Phases 06, 13, 17 lack dedicated mobile UI. | `apps/mobile/` | Complete native EAS/simulator builds and physical device QA. | **OPEN** |
| **RSK-007** | Database / RLS | **LOW** | 358/360 tables have `ENABLE` + `FORCE ROW LEVEL SECURITY`; 2 intentional exceptions (`users`, `_TicketAgentMessages`). | `packages/database/` | Re-run `db:verify-rls` in CI on every PR (`verify-rls-coverage.ts`). | **MITIGATED (VERIFIED)** |

---

## 2. External Provider Configuration Dependencies (`CONFIGURATION REQUIRED`)

| Dep ID | Provider / Service | Affected Modules | Current State | Verification Required | Status |
|---|---|---|---|---|---|
| **CFG-001** | Razorpay (Keys + Webhook Secret) | `finance`, `society-billing`, `saas`, `community`, `amenities` | Sandbox/env boundary only; no live keys | End-to-end checkout + webhook signature test in staging | **CONFIGURATION REQUIRED** |
| **CFG-002** | Production S3 / R2 Bucket & KMS | `storage`, `documents`, `organisations` (KYC) | Tested locally via S3Mock | Staging bucket upload/download + presigned URL test | **CONFIGURATION REQUIRED** |
| **CFG-003** | SMTP / SES, DLT SMS, WhatsApp, FCM Push | `auth`, `notifications`, `tickets`, `background-workers` | Adapters/boundaries implemented | Live credential delivery test per channel | **CONFIGURATION REQUIRED** |
| **CFG-004** | eSign, OCR, Biometric Hardware, Sentry | `contracts`, `documents`, `workforce`, observability | Boundary/UNCONFIGURED defaults | Staging sandbox integration test | **CONFIGURATION REQUIRED** |

---

## 3. Documentation Gaps (Post-Audit Remaining)

| Gap ID | Description | Evidence | Required Action | Status |
|---|---|---|---|---|
| **DOC-001** | Original `Master_Product_Blueprint.md`, `MASTER_PROJECT_CONTEXT.md`, and `MASTER_PROMPT_01`–`12.md` are 0-byte files in Git; `MASTER_PROMPT_13`–`21.md` are absent. | `docs/audit/FACILITY360_MISSING_SOURCE_REQUIREMENTS_REGISTER.md` | Project owner to supply original prompt/blueprint files if verbatim archival in Git is desired. | **OPEN (EXTERNAL INPUT NEEDED)** |
| **DOC-002** | 161 legacy module/reference files in `docs/` are brief summary stubs (<600B or <=10 lines). | `docs/audit/FACILITY360_DOCUMENTATION_INVENTORY.md` | Preserved for history; developers should rely on canonical docs indexed in `docs/README.md`. | **KNOWN LIMITATION** |
