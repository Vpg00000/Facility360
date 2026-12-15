# FACILITY360 — Organisation Registration, KYC & Lifecycle

## 1. Supported Organisation Types (`OrgType`)

Defined in `packages/database/prisma/schema.prisma` and `packages/shared-types/src/index.ts` (`ORGANISATION_TYPE_CATALOGUE`):
1. `FM_COMPANY` — Facility Management Company
2. `PROPERTY_MANAGEMENT` — Property Management Company
3. `RESIDENTIAL_SOCIETY` — Housing Society / RWA
4. `CONDO_ASSOCIATION` — Apartment / Condominium Association
5. `PROPERTY_DEVELOPER` — Real Estate Developer
6. `LANDLORD` — Property Owner / Landlord
7. `CORPORATE` — Corporate Organisation
8. `OFFICE_CAMPUS` — Office / Business Campus
9. `HOSPITALITY` — Hotel / Hospitality Operator
10. `HEALTHCARE` — Hospital / Healthcare Operator
11. `EDUCATION` — Educational Institution
12. `INDUSTRIAL_MANUFACTURING` — Industrial / Manufacturing Organisation
13. `WAREHOUSE_LOGISTICS` — Warehouse / Logistics Operator
14. `RETAIL_MALL` — Retail / Mall Operator
15. `GOVERNMENT_PUBLIC` — Government / Public Institution
16. `OTHER` — Other Organisation

An organisation type is independent of property categories (`PropertyCategory`): one organisation can manage any mix of residential, commercial, warehouse, hospitality, or IFM properties.

---

## 2. Multi-Step Onboarding & Draft Persistence

- **Save & Resume Drafts (`OrganisationRegistrationDraft`):**
  - `POST /api/v1/auth/registration-drafts`: Creates or updates a draft with a cryptographically random `draftToken` (only its SHA-256 hash `draftTokenHash` is persisted in PostgreSQL).
  - `GET /api/v1/auth/registration-drafts/current?token=...`: Restores step progress (`/register?draft=<token>`).
  - `POST /api/v1/auth/registration-drafts/send-verification` & `verify-email`: Generates a 15-minute 6-digit verification code (`SHA-256` hashed). When SMTP is not configured, `deliveryStatus` explicitly reports `"SMTP_UNCONFIGURED_DEV_PREVIEW"` (returning `devPreviewCode` only outside production).
- **Atomic Tenant Provisioning (`POST /api/v1/auth/register-organisation`):**
  - Runs inside `withPlatform` transaction: creates `User`, `Organisation`, `OrganisationMember` (`OWNER`), `UserRoleAssignment` (`ORG_OWNER`), `AccessScope` (`ORGANISATION`), `OrganisationSubscription` (`TRIAL`), default `TenantDomain` (`<slug>.360facility.com`), and initial `OrganisationLifecycleEvent`.
  - **Submission Mode:** When `submitForReview: true`, initial status is `PENDING_VERIFICATION` (`kycStatus = "PENDING_REVIEW"`). Otherwise preserves self-service 14-day `TRIAL` onboarding (`kycStatus = "NOT_SUBMITTED"`).
- **Additional Organisations (`POST /api/v1/organisations/create`):**
  - Authenticated users can create additional independent organisations under their existing account identity without creating duplicate users.

---

## 3. Organisation Lifecycle States (`OrgStatus`)

```
DRAFT / PENDING_VERIFICATION ──► UNDER_REVIEW ──► ACTION_REQUIRED (re-upload KYC)
         │                             │
         └──────────────┬──────────────┘
                        ▼
               APPROVED / TRIAL / ACTIVE
                 │            │
                 ▼            ▼
             SUSPENDED     CLOSURE_REQUESTED (retention period, e.g. 90d)
                 │            │
                 ▼            ▼
           (REACTIVATE)    CLOSED / CANCELLED / EXPIRED / REJECTED
```

### Runtime Access Enforcement
[`JwtAuthGuard`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/guards/jwt-auth.guard.ts) blocks restricted organisations (`SUSPENDED`, `PENDING_VERIFICATION`, `UNDER_REVIEW`, `ACTION_REQUIRED`, `EXPIRED`, `CLOSURE_REQUESTED`, `CANCELLED`, `REJECTED`, `CLOSED`) on all standard operational routes even when `X-Tenant-Id` is omitted.

Only explicitly decorated `@AllowRestrictedTenant()` routes remain accessible according to state:
- `/auth/me`, `/auth/logout`, `/auth/switch-organisation`, `/auth/mfa/*`
- `/organisations/current`, `/organisations/current/onboarding-status`, `/organisations/kyc-documents*`, `/organisations/current/export`, `/organisations/current/closure-request`
- `/storage/presign`, `/storage/confirm` (enabling KYC uploads before verification completes)
- `/subscriptions/current`, `/subscriptions/checkout`, `/subscriptions/verify-payment` (enabling overdue invoice resolution).

Every state transition writes a permanent [`OrganisationLifecycleEvent`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/schema.prisma) row (`fromStatus`, `toStatus`, `actorId`, `reason`, `referenceCode`) and `AuditLog`.

---

## 4. KYC Document Vault Security

1. Files are uploaded via S3 presigned PUT URLs (`ORG_KYC_DOCUMENT` category, max 25 MB; JPEG, PNG, WebP, PDF only — active SVG/HTML/JS/EXE blocked) and magic-byte verified on `POST /storage/confirm` in [`StorageService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/storage/storage.service.ts).
2. `POST /api/v1/organisations/kyc-documents` verifies `MediaAttachment` belongs to the caller's `tenantId` (`isConfirmed: true`).
3. No public URLs are stored. Both Organisation Admins (`GET /organisations/kyc-documents/:docId/download`) and Platform Reviewers (`GET /platform/kyc-documents/:docId/download`) receive 300-second short-lived signed URLs, and every view logs `KYC_DOCUMENT_VIEWED` / `PLATFORM_KYC_DOCUMENT_VIEWED` in `audit_logs`.
4. Platform reviewers record per-document decisions (`APPROVED`, `ACTION_REQUIRED`, `REJECTED`) with notes via `POST /api/v1/platform/kyc-documents/:docId/review`.
