# Facility360

**One Platform. Every Property. Complete Facility Management.**

Facility360 is being developed as a multi-tenant SaaS platform. The first operational customer is Universal Venguard Group (UVG). Facility360 Technologies Private Limited owns and operates the software; UVG is a customer organisation (tenant), not the owner of the platform.

## Initial architecture

- `apps/web`: Next.js web application (admin, customer and workforce portals will grow here).
- `apps/api`: NestJS API (business logic and versioned APIs).
- `packages/shared`: shared TypeScript contracts and utilities.
- `infra`: local development infrastructure.
- `docs`: architecture, security, tenancy and delivery decisions.

## Principles

1. API-first; web and future mobile apps use the same API.
2. Tenant isolation is enforced on the server and tested.
3. Financial documents are immutable after issue; corrections use credit/debit notes.
4. Tax rates and rules are configurable and effective-dated, never hardcoded into service screens.
5. Start as a modular monolith; split services only when scale or team boundaries justify it.
6. Keep deployments portable with Docker and standard PostgreSQL.

## Prerequisites

- Node.js 22 LTS
- pnpm 9+
- Docker Desktop
- Git

## First setup

```bash
pnpm install
cp .env.example .env
docker compose -f infra/docker-compose.yml up -d
pnpm dev
```

The initial scaffold is a starting point, not a production-ready system. Authentication, tenant authorization, GST compliance, backups and deployment hardening must be completed and tested before real customer data or payments are used.

## Suggested first milestones

1. Foundation: workspace, health endpoint, web shell and database connection.
2. Identity and tenancy: users, organisations, memberships and tenant-scoped authorization.
3. UVG operations: properties, customers, service catalogue, complaints and work orders.
4. Billing: quotations, POS, invoices, payments, GST tax engine and accounting ledger.
5. SaaS: plans, feature entitlements, subscriptions and onboarding for independent organisations.
