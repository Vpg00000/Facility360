# STEP 12: Development Roadmap, Risks, Unresolved Decisions & Progress Register

## 1. Phased Development Roadmap & Dependencies

| Phase | Scope & Deliverables | Hard Prerequisites | Exit Criteria (Test Gate) |
|---|---|---|---|
| **Phase 1: Foundation** | Monorepo packages (`database`, `shared-types`, `validation`, `permissions`), Docker (PG+Redis+MinIO), Prisma schema & RLS baseline, Auth + MFA + Sessions, Org registration, Tenant isolation, RBAC engine, Super Admin & Org Admin shells, Configurable Property Hierarchy, UVG seed tenant, Audit logs | Infrastructure & DB schema approval | Auth, RBAC, and cross-tenant isolation integration tests pass 100% |
| **Phase 2: Property & Community** | Properties/Buildings/Units CRUD, Residents/Tenants/Household delegation, Visitor Mgmt & QR passes, Notices/Polls, Helpdesk Complaints, Maintenance Billing & Society Accounting, Events & Ticketing, Amenities & Slot Locking, Customer/Resident Portal | Phase 1 | E2E tests for Complaint, Visitor QR, Event registration, and Zero-double-booking Amenity slot pass |
| **Phase 3: Facility Operations** | Work Orders & Technical Maint., Preventive Maint. (PM schedules + BullMQ auto-gen), Housekeeping zones/checklists/QA, Workforce HR/Shifts/Geo-QR Attendance, Asset Registry & QR, Inspections, SLA Policies & Escalations | Phase 1 + Phase 2 | PM auto-generation, SLA escalation, and WO completion workflow integration tests pass |
| **Phase 4: Office & Workplace** | Office Employee Dashboard, Directory, Hot-Desk & Meeting Room Booking, Office Visitor invites, Parking reservations, Office Pantry/IT/HK requests, Occupancy & Utilisation Analytics | Phase 1 + Phase 2 | Conflict-free room/desk booking and adaptive Employee Portal tests pass |
| **Phase 5: Business Operations ERP** | Clients & Contracts, Vendors & RFQs, Procurement (PR/PO/GRN/3-way match), Inventory & Stores, Quotations/Sales Orders/POS, Effective-dated Indian GST Tax Engine, Immutable Invoices, Credit/Debit Notes, Expenses, Cost Centres, P&L | Phase 1 + Phase 3 | Balanced ledger, immutable invoice, credit note, and GST calculation unit/integration tests pass |
| **Phase 6: SaaS Commercialisation** | Super Admin Console completion, Plans & Add-ons, Feature Entitlement Engine, Usage Metering, Trials, Razorpay Subscriptions & Webhooks, Expiry Read-only enforcement, Support Tickets, White-label Branding | Phase 1 + Phase 5 | Webhook signature/idempotency tests & entitlement gating E2E tests pass |
| **Phase 7: Mobile Applications** | Expo `customer-app` & `workforce-app`, Biometric login, Push notifications (FCM), Camera upload, QR/Barcode scanner, Geo-attendance, Offline SQLite sync queue | Phase 2 + Phase 3 + Phase 4 | iOS/Android build verification + offline sync conflict resolution tests pass |
| **Phase 8: Intelligence & Enterprise** | Permission-scoped AI Assistant ("Ask FACILITY360"), Predictive Maintenance & Anomaly Detection, Utilities & Smart Meter IoT adapters, Enterprise BI exports, Multi-language expansion, AWS Terraform/CI-CD production hardening | Phases 1–7 | Security pen-test checklist, load testing, AI tenant-boundary red-team tests, DR restore drill pass |

---

## 2. Unresolved Decisions, Risks & Technical Dependencies

### Unresolved Decisions Requiring Stakeholder Alignment
1. **Payment Routing for Property Collections (B2B2C):** Will Facility360 use **Razorpay Route** (split/marketplace settlements under Facility360's master merchant account) or **per-organisation Bring-Your-Own Razorpay Keys**? *(Impacts KYC onboarding & reconciliation flow in Phase 2/6).*
2. **Domain & Tenant Routing Strategy:** Single app domain (`app.facility360.in` with org switcher) vs. tenant subdomains (`uvg.facility360.in`) + custom white-label CNAMEs in Phase 6.
3. **WhatsApp Business BSP & DLT Registration:** Selection of approved Indian SMS DLT Principal Entity / WhatsApp Business API BSP (e.g., Meta Cloud API direct vs. Gupshup/MSG91) before messaging go-live.
4. **GST & Statutory Accounting Sign-Off:** Final confirmation with a Chartered Accountant on society maintenance SAC codes, reverse-charge scenarios, and TDS on vendor bills before Phase 5 production release.
5. **AI LLM Hosting & Data Residency:** Whether AI features route through AWS Bedrock (Mumbai `ap-south-1` for India data residency) or another enterprise LLM endpoint.

### Key Technical Risks & Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| **Cross-tenant data leakage** | Critical | Mandatory `tenant_id`, PostgreSQL RLS (`SET LOCAL app.current_tenant_id`), automated CI cross-tenant test matrix |
| **Amenity / Meeting Room double booking under concurrency** | High | PostgreSQL `SELECT FOR UPDATE` / `EXCLUDE USING gist` constraint + Redis short-lived hold |
| **Offline mobile sync conflicts (Technician / Guard)** | Medium | Idempotent client mutation UUIDs, server-authoritative timestamps, explicit conflict queue |
| **Scope bloat delaying UVG go-live** | High | Strict phase gates: Phases 1–3 deliver operational UVG FM + Society core before ERP/AI layers |
| **Webhook duplication or out-of-order delivery** | High | Idempotency table keyed by `gateway_event_id` + state-machine transition guards |

---

## 3. Development Progress Register

*Updated at Phase 1 Foundation Completion.*

| Module / Workstream | Dev Status | Frontend | Backend | Database | API | Testing | Dependencies | Known Bugs | % | Next Action |
|---|---|---|---|---|---|---|---|---|---|---|
| **Foundation Workspace & Infra** | Completed | Completed | Completed | Docker PG17 + Redis7 | Health + Swagger | Passed | None | None | 100% | Ready for Phase 2; add MinIO/S3 & BullMQ workers in Phase 2/3 |
| **M01 / IAM: Auth, MFA, Tenancy & RBAC** | Completed | Completed (`/login`, `/register`) | Completed (Argon2id, TOTP, RLS Guards) | Migrated + RLS Forced | `/api/v1/auth/*`, `/organisations/*` | Passed (Unit + Cross-Tenant E2E) | Foundation | None | 100% | Proceed to Phase 2 occupant/resident onboarding |
| **Platform Super Admin Core** | Completed | Completed (`/super-admin`) | Completed | Migrated + Seeded | `/api/v1/platform/*` | Passed (E2E) | IAM & Tenancy | None | 100% | Phase 6 adds Razorpay webhook & support ticketing |
| **M02: Property Hierarchy & UVG Seed** | Completed | Completed (`/org-admin`, `/property-admin`) | Completed (RLS + Scope) | Migrated + UVG/Horizon Seeded | `/api/v1/properties/*` | Passed (Unit + E2E) | IAM & Tenancy | None | 100% | Proceed to Phase 2 Units/Occupancies & Move-In/Out |
| **M03: Residents, Tenants & Occupants** | Not Started | Shell Only (`/portal`) | Not Started | Schema Designed | Spec Ready | Not Started | M02 | None | 5% | Next: Phase 2 implementation |
| **M04: Visitor Management & QR Gate** | Not Started | Not Started | Not Started | Schema Designed | Spec Ready | Not Started | M02, M03 | None | 0% | Next: Phase 2 implementation |
| **M05: Helpdesk & Complaints** | Not Started | Not Started | Not Started | Schema Designed | Spec Ready | Not Started | M02, M03 | None | 0% | Next: Phase 2 implementation |
| **M06–M08: Maint., PM & Housekeeping** | Not Started | Not Started | Not Started | Schema Designed | Spec Ready | Not Started | M05, M10 | None | 0% | Scheduled Phase 3 |
| **M09–M11: Workforce, Assets & SLAs** | Not Started | Not Started | Not Started | Schema Designed | Spec Ready | Not Started | M02, M06 | None | 0% | Scheduled Phase 3 |
| **M12–M15: Vendors, Proc., Finance & GST** | Not Started | Not Started | Not Started | Schema Designed | Spec Ready | Not Started | M01, M02 | None | 0% | Phase 2 (Society Billing) / Phase 5 (Full ERP) |
| **M16: Office & Workplace Mgmt** | Not Started | Adaptive Shell (`/portal`) | Not Started | Schema Designed | Spec Ready | Not Started | M02, M03 | None | 0% | Scheduled Phase 4 |
| **M17–M18: Events & Amenities** | Not Started | Not Started | Not Started | Schema Designed | Spec Ready | Not Started | M02, M03 | None | 0% | Next: Phase 2 implementation |
| **M19–M23: Security, Utilities, Docs, Comms, Support** | Not Started | Not Started | Not Started | Schema Designed | Spec Ready | Not Started | Phase 1–2 | None | 0% | Phased rollout across Phases 2–3 |
| **SaaS Billing & Entitlements** | In Development | Plans View (`/super-admin`) | Plans Seeded | Migrated (`subscription_plans`, `plan_features`, `feature_entitlements`) | `/api/v1/platform/plans` | Seeded | IAM & Finance | None | 25% | Full Entitlement Guard & Razorpay checkout in Phase 6 |
| **Mobile Apps (Customer & Workforce)** | Not Started | Not Started | N/A (Shared API) | N/A | Spec Ready | Not Started | Phase 2–4 APIs | None | 0% | Scheduled Phase 7 |
| **M24: AI & Business Intelligence** | Not Started | Not Started | Not Started | Spec Ready | Spec Ready | Not Started | Phase 1–6 | None | 0% | Scheduled Phase 8 |
