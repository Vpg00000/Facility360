# STEP 9: API Architecture & Third-Party Integration Plan

## 1. Versioned REST API Standards (`/api/v1/*`)

- **Base URL:** `/api/v1` (configured globally in [apps/api/src/main.ts](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/main.ts)).
- **OpenAPI / Swagger:** Auto-generated at `/api/v1/docs` (disabled or auth-protected in production).
- **Server-Derived Tenant Context:** Clients pass `X-Tenant-Id` / `X-Property-Id` only as a *context selector*; the server validates `organisation_members` and `access_scopes` for the authenticated `req.user.id` and **never** trusts arbitrary tenant IDs from request bodies or query strings.
- **Standard Response Envelope:**
  ```json
  {
    "success": true,
    "data": {},
    "meta": { "page": 1, "limit": 20, "total": 142, "requestId": "uuid" }
  }
  ```
- **Standard Error Envelope:**
  ```json
  {
    "success": false,
    "error": { "code": "SLOT_CONFLICT", "message": "Requested slot overlaps an existing booking", "details": [] },
    "meta": { "requestId": "uuid", "timestamp": "2026-12-14T16:30:00Z" }
  }
  ```
- **Pagination, Filtering & Sorting:** Cursor or offset pagination (`?page=1&limit=25&sort=-createdAt&search=...&status=OPEN`).
- **Idempotency:** Mandatory `Idempotency-Key` header on all payment, refund, invoice issuance, and booking creation `POST` endpoints, stored in Redis/Postgres for 24h.
- **Rate Limiting:** Tiered Redis rate limiter (strict on `/auth/login`, `/auth/otp`, `/webhooks/*`, and public endpoints).

---

## 2. Primary API Resource Groups

| Endpoint Prefix | Domain Ownership | Key Operations |
|---|---|---|
| `/api/v1/health` | Platform | Liveness & readiness (DB + Redis checks) |
| `/api/v1/auth` | Identity | Register, login, MFA verify, refresh rotation, logout/revoke sessions, switch property/org |
| `/api/v1/platform/*` | Super Admin | Orgs, approvals, plans, entitlements, support tickets, system health, audit logs |
| `/api/v1/users` | Identity | Profile, devices, notification prefs, DPDP export/erasure request |
| `/api/v1/organisations` | Tenancy | Org profile, branches, business units, members, invitations, custom roles |
| `/api/v1/subscriptions` | SaaS Billing | Current sub, plan change, Razorpay checkout, usage meters, SaaS invoices |
| `/api/v1/properties`, `/buildings`, `/units` | Property | Configurable hierarchy CRUD, parking, ownership & tenancy records |
| `/api/v1/residents`, `/occupants` | Community | Household members, delegated permissions, move-in/move-out, directories |
| `/api/v1/workplace` | Office | Workstations, hot-desk bookings, meeting rooms, office requests |
| `/api/v1/visitors` | Security | Invites, QR passes, gate check-in/out, deliveries, restricted list |
| `/api/v1/complaints`, `/work-orders`, `/maintenance` | Operations | Complaints, WOs, assignments, checklists, evidence, PM schedules, SLAs |
| `/api/v1/housekeeping` | Operations | Cleaning zones, schedules, checklists, QA inspections |
| `/api/v1/employees`, `/attendance` | Workforce | Employees, shifts, rosters, geo/QR attendance, leave, overtime, payroll export |
| `/api/v1/assets`, `/inventory` | Asset/Stock | Asset registry/QR, warranties/AMC, stores, stock movements, material issues |
| `/api/v1/vendors`, `/procurement`, `/contracts` | Supply/SLA | Vendors, RFQs, PR/PO, GRN, vendor bills, client/AMC contracts |
| `/api/v1/invoices`, `/payments`, `/finance` | Finance/GST | POS, quotations, GST tax preview, invoices, credit/debit notes, receipts, ledger |
| `/api/v1/events`, `/amenities`, `/bookings` | Community | Events, approvals, tickets/QR check-in, amenities, slot locking, refunds |
| `/api/v1/security`, `/utilities` | Site Ops | Patrol routes/logs, incidents, SOS broadcasts, utility meter readings |
| `/api/v1/documents` | Docs | Pre-signed S3 upload/download URLs, versioning, expiry alerts |
| `/api/v1/notifications`, `/announcements` | Comms | Notification feed, templates, broadcasts, polls/surveys |
| `/api/v1/reports`, `/ai` | BI & AI | Async export jobs, dashboards, permission-scoped Ask FACILITY360 |
| `/api/v1/integrations`, `/webhooks` | Integrations | Tenant integration configs, Razorpay/WhatsApp webhook receivers |

---

## 3. Pluggable Integration Framework

Every external provider implements a typed adapter interface with encrypted per-tenant (or platform) credentials, health check, retry policy, and `integration_logs`:

| Integration Category | Initial Provider | Abstraction Interface | Notes |
|---|---|---|---|
| **Payments** | Razorpay | `PaymentGatewayPort` | Orders, Subscriptions, Refunds, HMAC Webhook verification |
| **Object Storage** | AWS S3 / MinIO | `ObjectStoragePort` | Private bucket + short-lived signed URLs |
| **Push Notifications** | Firebase Cloud Messaging | `PushNotificationPort` | Customer & Workforce mobile push |
| **Email** | AWS SES / SMTP | `EmailTransportPort` | Transactional & bulk notices |
| **SMS** | DLT-compliant Indian SMS (MSG91 / Twilio) | `SmsGatewayPort` | DLT template IDs required in India |
| **WhatsApp** | Meta WhatsApp Business Cloud API | `WhatsAppPort` | Opt-in consent + approved templates only |
| **Maps & Geofencing** | Google Maps / OpenStreetMap | `GeocodingPort` | Property coords & attendance geofencing |
| **Accounting Export** | Tally XML / Zoho Books CSV | `AccountingExportPort` | GST registers, vouchers, ledger sync |
| **Hardware / IoT / CCTV** | Vendor-specific adapters | `HardwareConnectorPort` | Marked experimental until certified per device model |
| **AI Provider** | Configurable LLM Gateway | `AiAssistantPort` | Strict tenant/RBAC context filtering before prompt assembly |
