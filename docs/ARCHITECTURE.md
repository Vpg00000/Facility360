# Facility360 architecture decisions

## Product ownership and tenancy
Facility360 Technologies Private Limited owns the software and operates the SaaS platform. UVG is the first customer organisation. UVG data must be isolated from other customer organisations.

## Initial application shape
Use a modular monolith with clear domain boundaries and versioned REST APIs. Do not begin with microservices. Keep the web client independent of backend implementation details.

## Core domains
- Platform: tenants, plans, feature entitlements, audit events.
- Identity: users, memberships, roles and permissions.
- Property: sites, buildings, units and assets.
- Operations: complaints, work orders, preventive maintenance and inspections.
- Workforce: employees, shifts, attendance and assignments.
- Commerce: customers, service catalogue, quotations, sales orders and POS.
- Finance: invoices, tax snapshots, payments, receipts, credit/debit notes, purchases and ledger.
- Integrations: payment providers, messaging, maps and accounting exports.

## Data isolation
Every tenant-owned record must carry an organisation/tenant identifier. Enforce tenant scope in server-side authorization and database access. Never trust a tenant ID supplied by the browser without checking the authenticated user's membership. Add automated cross-tenant access tests before production.

## Tax and financial integrity
Tax rules must be configurable and effective-dated. Invoice lines store the tax classification and calculated tax snapshot used at issue time. Issued invoices are immutable; use credit/debit notes for corrections. Keep accounting entries balanced and auditable. Validate GST treatment with a qualified Indian tax professional before production use.

## Portability
Use PostgreSQL, Docker, environment-based configuration, object-storage adapters and payment-provider interfaces. AWS is the planned production cloud, not a requirement for local development.
