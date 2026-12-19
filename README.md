# FACILITY360

**One Platform. Every Property. Complete Facility Management.**  
**Company:** Facility360 Technologies Private Limited  
**First Operational Customer Tenant:** Universal Venguard Group (UVG) *(independent customer organisation, never hardcoded as platform owner)*

> **Production-Readiness Disclaimer:** FACILITY360 has completed Phases 01–21 of core codebase development, but is **NOT** yet certified for unattended General Availability production launch. Open blockers include: a failing GitHub Actions CI run on `adobe/s3mock:5.2.3` health check (`.github/workflows/ci.yml`), 2 failing API E2E suites (`prompt07-occupancy-lifecycle.e2e-spec.ts` and `phaseA-hardening.e2e-spec.ts`), unverified clean empty-DB migration replay, unprovisioned cloud infrastructure, untested backup/DR restores, and unconfigured external provider credentials (`CONFIGURATION REQUIRED`).

---

## 1. Architecture & Monorepo Structure

```text
Facility360/
├── apps/
│   ├── api/            # NestJS 10 REST API (35 modules under src/modules/)
│   ├── web/            # Next.js 15 + React 19 Web App (26 page routes, 34 components)
│   └── mobile/         # Expo ~53 React Native App (CustomerScreen, WorkforceScreen)
├── services/
│   ├── background-workers/  # BullMQ workers (PM sweeps, billing/dunning, outbox)
│   └── realtime-gateway/    # Socket.IO + Redis pub/sub gateway (session revocation)
├── packages/
│   ├── billing/        # GST & SaaS billing calculations
│   ├── database/       # Prisma 6 schema (359 models, 153 enums), 42 migrations, RLS scripts
│   ├── mobile-sdk/     # Shared mobile API client & role experience routing
│   ├── permissions/    # 105-permission catalogue & 38 system roles
│   ├── shared-types/   # Shared TypeScript contracts & enums
│   ├── tenancy/        # Tenant context & scope utilities
│   └── validation/     # Shared Zod schemas
└── infra/
    ├── docker/         # Multi-stage non-root Dockerfiles (api, web, realtime, workers)
    ├── k8s/            # Kubernetes manifests (unapplied)
    ├── terraform/      # S3 private documents Terraform (unapplied)
    └── cloud/terraform/# 3-tier AWS VPC/KMS/S3 blueprint (unapplied)
```

---

## 2. Core Architecture & Security Principles

- **Multi-Tenant Isolation:** `Organisation` is the canonical tenant boundary. PostgreSQL 17 enforces `ENABLE` + `FORCE ROW LEVEL SECURITY` on **358 of 360** `public` tables (`users` and `_TicketAgentMessages` are the 2 intentional exceptions). Runtime services connect as non-superuser `facility360_app` / `facility360_worker` (`NOSUPERUSER NOBYPASSRLS`), separate from migration owner `facility360`.
- **Authentication & Authorization:** JWT + `HttpOnly` cookie sessions (`sid` revocation in Redis), CSRF double-submit, MFA/TOTP, RBAC/ABAC/SBAC (`105` permissions, `38` system roles), and Segregation of Duties (SoD) approval limits.
- **Finance & Payments:** Double-entry accounting with immutable posted journals, effective-dated tax rules, AR/AP, bank reconciliation, and strict server-side payment verification (**invoices, bookings, events, and subscriptions are never marked `PAID` from client references or screenshots alone**).

---

## 3. Prerequisites & Local Setup

- **Node.js:** `>= 22`
- **pnpm:** `9.15.0`
- **PostgreSQL:** `17`
- **Redis:** `7`
- **S3-compatible storage:** S3Mock or AWS S3/R2

### Environment & Database Setup

```bash
cp .env.example .env
pnpm install --frozen-lockfile
pnpm --filter @facility360/database db:generate
pnpm --filter @facility360/database db:migrate
pnpm --filter @facility360/database db:seed
# Apply non-superuser runtime roles & immutable audit table grants:
pnpm --filter @facility360/database exec prisma db execute --file scripts/rls-role.sql --schema prisma/schema.prisma
# Verify RLS coverage as facility360_app:
pnpm --filter @facility360/database db:verify-rls
```

### Running Locally

```bash
pnpm dev                                         # API + Web
pnpm --filter @facility360/realtime-gateway dev  # Socket.IO gateway (:4100)
pnpm --filter @facility360/background-workers dev # BullMQ workers
pnpm --filter @facility360/mobile start          # Expo mobile dev server
```

### Testing & Production Builds

```bash
pnpm typecheck                                   # Typecheck all 12 workspace packages
pnpm --filter @facility360/web test              # Vitest (5 files, 29 tests)
pnpm --filter @facility360/api test              # Jest API suites (39 files)
pnpm --filter @facility360/web build             # Next.js production build (29 static pages)
pnpm --filter @facility360/api build             # NestJS production build
pnpm --filter @facility360/realtime-gateway build
pnpm --filter @facility360/background-workers build
```

---

## 4. Current Status, Blockers & External Dependencies

- **Current Implementation Status:** Core modules across Phases 01–21 are implemented in database, API, and Web UI; see [Master Capability & Readiness Matrix](./docs/FACILITY360_MASTER_CAPABILITY_AND_READINESS_MATRIX.md).
- **Known Blockers:**
  1. `.github/workflows/ci.yml` fails at `adobe/s3mock:5.2.3` container health check.
  2. `prompt07-occupancy-lifecycle.e2e-spec.ts` and `phaseA-hardening.e2e-spec.ts` fail in the full 39-suite API run.
  3. Clean empty-database `prisma migrate deploy` replay is unverified against synthetic `20261220`–`20261228` vs `20261219*` ordering.
  4. Zero Playwright browser E2E, mobile EAS/simulator builds, staging load tests, or backup restore drills executed.
- **External Integrations (`CONFIGURATION REQUIRED`):** Live Razorpay keys, Production S3/R2 + KMS, SMTP/SES, DLT SMS, WhatsApp Business, FCM/APNs, eSign, OCR, Biometric devices, and Sentry.

---

## 5. Documentation Guide

Start at the **[Documentation Hub (`docs/README.md`)](./docs/README.md)** or jump directly to:
- [Master Product & Implementation Roadmap](./docs/FACILITY360_MASTER_PRODUCT_AND_IMPLEMENTATION_ROADMAP.md)
- [Master Capability & Readiness Matrix](./docs/FACILITY360_MASTER_CAPABILITY_AND_READINESS_MATRIX.md)
- [Master Documentation & Release Risk Register](./docs/FACILITY360_MASTER_DOCUMENTATION_AND_RELEASE_RISK_REGISTER.md)
- [Post-Phase-21 Documentation Correction Report](./docs/audit/FACILITY360_DOCUMENTATION_CORRECTION_IMPLEMENTATION_REPORT.md)
- [Test Evidence Reconciliation](./docs/audit/FACILITY360_TEST_EVIDENCE_RECONCILIATION.md)
- [Database & Security Evidence Audit](./docs/audit/FACILITY360_DATABASE_AND_SECURITY_EVIDENCE_AUDIT.md)
