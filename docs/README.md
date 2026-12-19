# FACILITY360 Documentation Hub

**Product:** FACILITY360 — *One Platform. Every Property. Complete Facility Management.*  
**Company:** Facility360 Technologies Private Limited  
**Audit Baseline:** `main` (`63d86128adec60ad075a278bced34d755f633a8b`)

Use this index to navigate the authoritative technical, operational, security, and audit documentation for FACILITY360.

---

## 1. Master Governance & Canonical Sources (Start Here)

| Document | Audience | Purpose |
|---|---|---|
| [Master Product & Implementation Roadmap](./FACILITY360_MASTER_PRODUCT_AND_IMPLEMENTATION_ROADMAP.md) | All stakeholders | **Canonical** 21-phase roadmap reconciled with actual code, migrations & reports |
| [Master Capability & Readiness Matrix](./FACILITY360_MASTER_CAPABILITY_AND_READINESS_MATRIX.md) | Engineering, PM, QA | Module-by-module mapping (DB → API → Web → Mobile → Workers → Tests → Status) |
| [Master Documentation & Release Risk Register](./FACILITY360_MASTER_DOCUMENTATION_AND_RELEASE_RISK_REGISTER.md) | Engineering, Security, Leadership | Consolidated open technical risks, CI/test blockers & external config dependencies |
| [Root Project README](../README.md) | New developers | Monorepo structure, setup, commands, current status & production disclaimer |

---

## 2. Post-Phase-21 Audit & Evidence Reports (`docs/audit/`)

| Document | Purpose |
|---|---|
| [Documentation Correction Implementation Report](./audit/FACILITY360_DOCUMENTATION_CORRECTION_IMPLEMENTATION_REPORT.md) | Final summary of documentation audit, validation & release status |
| [Documentation Inventory](./audit/FACILITY360_DOCUMENTATION_INVENTORY.md) | Complete inventory of all 315 documentation files in the repository |
| [Missing Source Requirements Register](./audit/FACILITY360_MISSING_SOURCE_REQUIREMENTS_REGISTER.md) | Record of 14 empty `docs/Prompt/` source files & reconstructed requirement sources |
| [Phase 01–21 Reconciliation](./audit/FACILITY360_PHASE_01_21_RECONCILIATION.md) | Authoritative status reconciliation (resolving Phase 06, 07, 09, 12 contradictions) |
| [Test Evidence Reconciliation](./audit/FACILITY360_TEST_EVIDENCE_RECONCILIATION.md) | Exact API/Web/Mobile/Worker/CI test counts, failures & `s3mock` CI root cause |
| [Database & Security Evidence Audit](./audit/FACILITY360_DATABASE_AND_SECURITY_EVIDENCE_AUDIT.md) | 358/360 RLS explanation, runtime roles, finance rules & cloud/DR reality check |
| [Chronology & Migration Audit](./audit/FACILITY360_CHRONOLOGY_AND_MIGRATION_AUDIT.md) | All 42 Prisma migrations mapped to actual Git commit timestamps |
| [Documentation Link Validation](./audit/FACILITY360_DOCUMENTATION_LINK_VALIDATION.md) | Verification of repaired `file:///Users/` links & cross-references |

---

## 3. Architecture, Specifications & Security

- **Baseline Spec Series (`docs/spec/`):** [01 PRD & BRD](./spec/01-PRD-AND-BRD.md) · [02 Module Catalogue](./spec/02-MODULE-CATALOGUE.md) · [03 Application Architecture](./spec/03-APPLICATION-ARCHITECTURE.md) · [04 RBAC Matrix](./spec/04-RBAC-PERMISSION-MATRIX.md) · [05 Database Architecture](./spec/05-DATABASE-ARCHITECTURE.md) · [06 Screen Inventory](./spec/06-SCREEN-INVENTORY-AND-DESIGN-SYSTEM.md) · [07 Dashboards](./spec/07-DASHBOARDS-AND-REPORTING.md) · [08 Workflows](./spec/08-WORKFLOWS-AND-BUSINESS-LOGIC.md) · [09 API & Integrations](./spec/09-API-AND-INTEGRATIONS.md) · [10 SaaS Billing](./spec/10-SAAS-BILLING-AND-ENTITLEMENTS.md) · [11 Security & Privacy](./spec/11-SECURITY-AND-PRIVACY.md) · [12 Roadmap & Risks](./spec/12-ROADMAP-RISKS-AND-REGISTER.md)
- **Tenancy & Auth:** [Tenant Security Model](./TENANT_SECURITY_MODEL.md) · [Tenant Domain Architecture](./TENANT_DOMAIN_ARCHITECTURE.md) · [Authentication Architecture](./FACILITY360_AUTHENTICATION_ARCHITECTURE.md) · [Master Permission Catalogue](./FACILITY360_MASTER_PERMISSION_CATALOGUE.md)
- **Database & RLS:** [Database Security Architecture](./FACILITY360_DATABASE_SECURITY_ARCHITECTURE.md) · [Database Security Test Results](./FACILITY360_DATABASE_SECURITY_TEST_RESULTS.md) · [Tenant Table Security Inventory](./FACILITY360_TENANT_TABLE_SECURITY_INVENTORY.md)
- **Finance & Payments:** [Finance Architecture](./FACILITY360_FINANCE_ARCHITECTURE.md) · [Security & Payment Risks](./FACILITY360_SECURITY_AND_PAYMENT_RISKS.md) · [Payment Production Readiness](./FACILITY360_PAYMENT_PRODUCTION_READINESS.md)

---

## 4. Operations, Infrastructure & Phase Reports

- **Operations (`docs/operations/`):** [Deployment & Operations Manual](./operations/DEPLOYMENT-AND-OPERATIONS-MANUAL.md) · [Backup & Disaster Recovery](./operations/BACKUP-AND-DISASTER-RECOVERY.md) · [User & Admin Manuals](./operations/USER-AND-ADMIN-MANUALS.md)
- **Phase Implementation Reports:** `docs/FACILITY360_PROMPT_01_IMPLEMENTATION_REPORT.md` through `docs/FACILITY360_PROMPT_21_IMPLEMENTATION_REPORT.md` (reconciled in [Phase 01–21 Reconciliation](./audit/FACILITY360_PHASE_01_21_RECONCILIATION.md))
- **Superseded Historical Roadmap:** [Master Implementation Roadmap (Historical)](./FACILITY360_MASTER_IMPLEMENTATION_ROADMAP.md)
