# STEP 4: Complete User-Role & Permission Matrix

## 1. RBAC & Scope Architecture

Every permission check evaluates **three dimensions** on the backend:
1. **Action Permission:** `<domain>:<resource>:<action>` (e.g., `ops:work_order:assign`, `fin:invoice:approve`, `doc:contract:read`).
2. **Scope Level:** `PLATFORM` | `ORGANISATION` | `BUSINESS_UNIT` | `PROPERTY` | `DEPARTMENT` | `UNIT` | `SELF`.
3. **Entitlement Gate:** Whether the organisation's active subscription enables the module.

### Permission Action Verbs
`create` | `read` | `update` | `delete` | `approve` | `reject` | `assign` | `export` | `manage` | `view_financial` | `access_documents`

### Custom Roles
Organisations can clone any built-in role or compose custom roles at `ORGANISATION` or `PROPERTY` level using any subset of permissions allowed by their tier.

---

## 2. Standard Roles by Tier

### A. Platform Level (Facility360 Technologies Pvt. Ltd.)
| Role Code | Display Name | Scope & Purpose | MFA Required |
|---|---|---|---|
| `PLATFORM_SUPER_ADMIN` | Platform Super Admin | Full SaaS platform config, org lifecycle, plans, global settings (tenant data access requires audited support session) | Yes |
| `PLATFORM_ADMIN` | Platform Admin | Org onboarding, approvals, announcements, integration oversight | Yes |
| `BILLING_ADMIN` | Billing Admin | Subscription plans, invoices, Razorpay reconciliation, coupons, adjustments | Yes |
| `CUSTOMER_SUPPORT` | Customer Support | Platform support tickets, tenant health view, time-bound consented impersonation | Yes |
| `TECH_SUPPORT` | Technical Support | System health, BullMQ failure logs, integration debug logs (no financial/PII dumps) | Yes |
| `PLATFORM_AUDITOR` | Platform Auditor | Read-only access to audit logs, login events, compliance reports | Yes |

### B. Organisation Level (Customer Tenants, e.g., UVG)
| Role Code | Display Name | Scope & Purpose |
|---|---|---|
| `ORG_OWNER` | Organisation Owner | Complete control within own organisation, subscription, billing, legal entity, all properties |
| `ORG_DIRECTOR` | Director | Executive analytics, cross-property approvals, budgets, contracts |
| `ORG_GM` | General Manager | Operational oversight across portfolios, SLA, workforce, clients |
| `ORG_OPS_MANAGER` | Operations Manager | Work orders, PM, housekeeping, assets, SLA across assigned properties/business units |
| `ORG_FINANCE_MANAGER` | Finance Manager | Accounting, GST invoices, vendor bills, budgets, cost centres, P&L, bank reconciliation |
| `ORG_HR_MANAGER` | HR Manager | Employees, attendance, shifts, leave, disciplinary (restricted), payroll input exports |
| `ORG_PROCUREMENT_MANAGER` | Procurement Manager | Vendors, RFQs, POs, GRN, inventory stores, stock approvals |
| `ORG_CONTRACT_MANAGER` | Contract Manager | Clients, SLAs, AMCs, renewals, compliance docs |

### C. Property / Building / Society Level
| Role Code | Display Name | Scope & Purpose |
|---|---|---|
| `PROPERTY_MANAGER` | Property Manager | Full management of assigned property(ies), approvals, staff, vendors, residents |
| `FACILITY_MANAGER` | Facility Manager | Maintenance, PM, assets, housekeeping, utilities, technical vendors at assigned sites |
| `SOCIETY_ADMIN` | Society Administrator | Society directory, maintenance billing, notices, amenities, events, complaints |
| `COMMITTEE_MEMBER` | Committee Member | Society oversight, event/expense/waiver approvals, committee financial reports |
| `SITE_SUPERVISOR` | Site Supervisor | Daily work orders, complaint verification, housekeeping QA, attendance sign-off |
| `SECURITY_SUPERVISOR` | Security Supervisor | Guard rosters, patrol checkpoints, incident escalation, gate policy |
| `RECEPTIONIST` | Receptionist | Front-desk visitor check-in/out, meeting room coordination, deliveries, helpdesk intake |
| `PROPERTY_ACCOUNTANT` | Accountant | Property-level billing, receipts, expenses, reconciliation, GST registers |

### D. Workforce Level
| Role Code | Display Name | Scope & Purpose |
|---|---|---|
| `TECHNICIAN` | Technician (General/Electrical/Plumbing/HVAC) | Assigned work orders, PM checklists, material requests, completion photos, own attendance |
| `HOUSEKEEPING_STAFF` | Housekeeping Staff | Assigned zone cleaning schedules, daily checklists, consumable requests, own attendance |
| `SECURITY_GUARD` | Security Guard | Gate visitor/delivery/vehicle entry & exit, QR validation, patrol scan, SOS/incidents |
| `STOREKEEPER` | Storekeeper | Store stock balance, GRN intake, material issue/return, physical verification |
| `DRIVER` | Driver | Trip/vehicle logs, assigned tasks, attendance |
| `CONTRACTOR` | External Contractor | Strictly scoped assigned work orders / AMC jobs; no internal org or resident PII |

### E. Occupant & End-User Level
| Role Code | Display Name | Scope & Purpose |
|---|---|---|
| `PROPERTY_OWNER` | Property Owner | Full unit ownership access, financial dues, tenant/family management & permission delegation |
| `RESIDENT` | Resident / Co-Occupant | Unit complaints, visitor invites, events, amenities, notices, SOS (dues/docs per owner delegation) |
| `TENANT` | Tenant | Lease unit complaints, maintenance payments (if assigned), visitor invites, amenities, events |
| `FAMILY_MEMBER` | Family Member | Delegated subset (visitor invites, amenities, events, notices, SOS; **no ownership/billing by default**) |
| `OFFICE_EMPLOYEE` | Office Employee | Hot-desk/meeting bookings, visitor invites, office facility/pantry complaints, notices, parking |
| `DEPT_HEAD` | Department Head | Team office directory, department request approvals, workspace allocation |
| `OFFICE_ADMIN` | Office Administrator | Floor/office occupancy, employee onboarding, meeting rooms, office requests, announcements |
| `EVENT_ORGANISER` | Event Organiser | Create/manage authorised events, guest lists, QR check-in, event expenses/feedback |
| `AMENITY_USER` | Amenity User | Browse/book permitted amenities and pay booking fees |
| `VISITOR` | Visitor | Temporary QR pass view, self check-in status (scoped token only) |

---

## 3. Condensed Domain Permission Matrix

Legend: `F`=Full (`CRUD+Approve+Manage`), `C`=Create, `R`=Read, `U`=Update, `A`=Approve/Reject, `X`=Assign, `E`=Export, `$`=View Financial, `D`=Access Docs, `S`=Scoped/Own Only, `-`=Denied.

| Domain / Capability | Platform Super Admin | Org Owner / Director | Org Finance Mgr | Property / Facility Mgr | Site Supervisor | Technician / HK | Guard / Reception | Property Owner / Tenant | Family Member | Office Employee |
|---|---|---|---|---|---|---|---|---|---|---|
| **Platform & Subscriptions (M-SaaS)** | F | R / Manage Own Billing | R / $ Own | - | - | - | - | - | - | - |
| **Org, Clients & Contracts (M01, M11)** | R (Meta) | F | R / $ | R (Assigned) | - | - | - | - | - | - |
| **Properties, Buildings, Units (M02)** | - | F | R | F (Property) | R | R (Loc) | R (Gate) | R (Own Unit) | R (Own) | R (Office) |
| **Residents & Occupants (M03)** | - | F | R | F (Property) | R | - | R (Verify) | Manage Household | R (Self) | R (Dir) |
| **Visitors & Gate Security (M04, M19)** | - | F | - | F (Property) | R / A | - | C / R / U (Gate) | C / R / A (Own) | C / R (Own) | C / R (Own) |
| **Complaints & Work Orders (M05, M06)** | - | F | - | F / X / A | R / X / A (Verify) | R / U (Assigned) | C (Log) | C / R / Confirm | C / R (Own) | C / R (Own) |
| **Preventive Maint. & Assets (M07, M10)** | - | F | R ($) | F / A | R / U | R / U (Checklist) | - | - | - | - |
| **Housekeeping (M08)** | - | F | - | F | R / A (Inspect) | R / U (Assigned) | - | - | - | C (Request) |
| **Workforce, Attendance, HR (M09)** | - | F / E | R / E (Payroll) | R / A (Leave/Shift) | R / Verify | R / C (Own Att) | R / C (Own) | - | - | - |
| **Vendors, Procurement & Inv. (M12, M13)** | - | F / A | R / A ($) | C / R / A (PR) | C (Req) | C (Mat Req) | - | - | - | - |
| **Finance, GST, Society Billing (M14, M15)** | - | F / $ / E | F / A / $ / E | R / C (Prop) | - | - | - | R / Pay Own ($) | - (Unless Delegated) | - |
| **Workplace, Desks, Rooms (M16)** | - | F | - | F | R | - | R (Visitor) | - | - | C / R (Book) |
| **Events & Amenities (M17, M18)** | - | F / A | R ($) | F / A | R | - | R (QR Scan) | C / R (Register/Book) | C / R (Permitted) | C / R (Office) |
| **Documents (M21)** | Audit Only | F / D | F / D (Fin) | F / D (Prop) | R (SOPs) | R (Manuals) | R (SOP) | R (Own/Receipts) | R (Public) | R (Office) |
| **AI Assistant (M24)** | Platform Scope | Org Scope | Fin Scope | Property Scope | Ops Scope | - | - | Self-Service FAQ | - | Workplace FAQ |

### Critical Security Rules on Household & Delegated Access
1. **Family Member Guardrail:** By default, `FAMILY_MEMBER` cannot access `fin:*`, `ownership_records`, `tenancy_records`, or legal documents unless the `PROPERTY_OWNER` explicitly grants granular flags (`canViewDues`, `canPayMaintenance`, `canApproveVisitors`).
2. **Backend Enforcement:** Every NestJS controller uses `@RequirePermissions(...)` + `@TenantScoped()` guards. Hiding UI tabs is cosmetic only; APIs enforce permission + scope + RLS.
