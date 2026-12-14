# STEP 1: Master Product Requirements Document (PRD) & Business Requirements Document (BRD)

**Product:** FACILITY360  
**Owner:** Facility360 Technologies Private Limited  
**Tagline:** One Platform. Every Property. Complete Facility Management.  
**First Operational Customer Tenant:** Universal Venguard Group (UVG)  
**Primary Market & Default Locale:** India (INR `₹`, `Asia/Kolkata`, `DD-MM-YYYY`, Indian GST, English & Hindi)

---

## 1. Executive Summary & Product Vision

FACILITY360 is a multi-tenant SaaS platform combining Property Management, Residential Society Management, Integrated Facility Management (IFM), Building Operations, Workplace & Office Management, Workforce & HR, Asset & Preventive Maintenance, Vendor & Procurement, Events/Amenities/Community, Financial & GST-Ready ERP, and permission-aware AI Operational Intelligence.

### Core Ownership & Tenancy Principle
- **Facility360 Technologies Private Limited** owns, operates, and monetizes the SaaS platform centrally via the Super Admin Portal.
- **Universal Venguard Group (UVG)** is the flagship first customer organisation (`tenant`), **not** the software owner.
- Independent organisations can self-register or be onboarded by Platform Admins, with strict logical and database-level tenant isolation (PostgreSQL RLS + server-side tenant context verification).
- UVG never receives automatic access to any other organisation's data; Platform Super Admins cannot inspect private tenant records without policy-governed, time-bound, audited support justification.

---

## 2. Target Customer Segments & Configurable Property Hierarchy

FACILITY360 must **not** hardcode a residential society structure. Each organisation configures its structural hierarchy per property type:

| Segment | Configurable Structural Path |
|---|---|
| **Residential Society / Township** | `Organisation → Society → Tower/Block → Floor → Apartment/Villa → Resident / Family / Helper` |
| **Commercial / Corporate Office** | `Organisation → Client → Business Park → Building → Floor → Office Suite / Desk → Employee` |
| **Industrial / Manufacturing** | `Organisation → Client → Industrial Site → Plant → Production Block → Zone / Equipment` |
| **Hospitality / Hotel** | `Organisation → Brand/Hotel → Building → Wing/Floor → Room → Guest` |
| **Integrated Facility Management (IFM)** | `FM Organisation (e.g. UVG) → Client → Contract → Property → Site → Department → Workforce` |

### Master Hierarchy Model
`Platform → Organisation → Business Unit → Client → Property Portfolio → Property → Site → Building → Block/Tower/Wing → Floor → Unit/Room/Zone → Occupant/Employee/User`

Nodes between `Organisation` and `Unit` are optionally enabled/named per property template (`hierarchy_profile`).

---

## 3. Business Objectives & Success Criteria

1. **Multi-Tenant SaaS Readiness:** Support independent tenant onboarding, plan subscriptions, feature entitlements, and usage metering without cross-tenant leakage.
2. **Complete Operational Coverage for UVG:** Digitize UVG's multi-client, multi-property FM operations (housekeeping, electrical, plumbing, HVAC, civil, technical services, assets, workforce attendance, client contracts, procurement, and GST billing).
3. **End-User Engagement (B2B2C):** Deliver dedicated, simple interfaces for Residents, Office Employees, Visitors, and Event Participants so adoption reaches building occupants—not just back-office admins.
4. **Multi-Property Single Identity:** One user account can simultaneously be an Apartment Owner in Society A, an Office Employee in Tower B, and an Operations Manager for Organisation C, switching contexts securely without duplicate accounts.
5. **Financial & Regulatory Integrity:** Immutable issued invoices, credit/debit notes for adjustments, effective-dated Indian GST rules, double-entry-aligned ledger records, and DPDP Act privacy controls.
6. **API-First Modular Monolith:** Single NestJS backend serving Next.js web portals and React Native (Expo) mobile apps with shared business rules.

---

## 4. Competitor Feature-Gap Matrix (Strategic Positioning)

| Capability Area | Typical Society Apps (e.g. MyGate/NoBrokerHood) | Typical CMMS / CAFM (e.g. Facilio/eMaint) | Typical ERP (e.g. Zoho/Tally) | **FACILITY360** |
|---|---|---|---|---|
| Residential Society, Visitors & Maintenance Billing | Strong | Absent | Weak | **Full (Modules 2, 3, 4, 15, 17, 18)** |
| Corporate Workplace, Hot-Desking & Meeting Rooms | Absent | Partial | Absent | **Full (Module 16 + Office Dashboard)** |
| Hard & Soft FM (Work Orders, PM, Housekeeping, SLA) | Basic | Strong | Absent | **Full (Modules 5, 6, 7, 8, 10, 11)** |
| IFM Multi-Client Contracts & Workforce Rosters/Attendance | Weak | Partial | Partial | **Full (Modules 1, 9, 11)** |
| Procurement, Stores, Inventory & Vendor Comparison | Absent | Partial | Strong | **Full (Modules 12, 13)** |
| Effective-Dated Indian GST, POS, Accounting & Cost Centres | Basic | Absent | Strong | **Full (Modules 14, 15 + POS)** |
| Events Ticketing, QR Check-In, Amenities & Conflict Prevention | Basic | Absent | Absent | **Full (Modules 17, 18)** |
| Multi-Tenant SaaS + Entitlement Engine + AI Assistant | N/A (Single focus) | Enterprise-only | N/A | **Built-in Core (Parts 13, 17)** |

---

## 5. Non-Functional Requirements

- **Security:** Argon2id password hashing, TOTP/MFA for privileged roles, JWT short-lived access + rotating refresh tokens, PostgreSQL Row-Level Security (`app.current_org_id`), signed S3 URLs, rate limiting, audit trails.
- **Availability & Performance:** p95 API latency < 300ms for transactional endpoints; asynchronous BullMQ workers for notifications, reports, PM schedule generation, and webhooks; graceful offline sync in mobile workforce/guard apps.
- **Compliance (India):** GST-ready HSN/SAC tax snapshots, DPDP Act consent/export/anonymisation workflows with statutory retention locks (7–8 years for financial/tax/employment records).
- **Internationalization:** UTF-8, `en-IN` and `hi-IN` at launch with i18n key architecture ready for Bengali, Marathi, Tamil, Telugu, Kannada, Malayalam, Gujarati, and Punjabi; UTC storage with user/organisation timezone rendering (`Asia/Kolkata` default).
