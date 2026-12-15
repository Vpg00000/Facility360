# FACILITY360 — Organisation, Domain, Lifecycle & Platform API Reference

All endpoints are prefixed with `/api/v1`.

## 1. Public Onboarding, Drafts & Tenant Context (`AuthController`)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/auth/tenant-context` | Public | Resolves request `Host` (or dev `?host=`) to active tenant branding & slug |
| `POST` | `/auth/registration-drafts` | Public | Save or update multi-step onboarding draft (returns one-time `draftToken`) |
| `GET` | `/auth/registration-drafts/current?token=` | Public | Restore saved onboarding draft |
| `POST` | `/auth/registration-drafts/send-verification` | Public | Issue 6-digit email verification challenge (`SMTP_UNCONFIGURED_DEV_PREVIEW` in dev) |
| `POST` | `/auth/registration-drafts/verify-email` | Public | Verify draft owner email code |
| `POST` | `/auth/register-organisation` | Public | Create organisation + primary `ORG_OWNER` + trial sub / `PENDING_VERIFICATION` + default subdomain |
| `POST` | `/auth/switch-organisation` | Bearer (`@AllowRestrictedTenant`) | Switch active organisation, rotate `UserSession`, revoke previous session |

---

## 2. Organisation Administration (`OrganisationsController`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` | `/organisations/current` | `org:profile:read` | Full organisation details, subscriptions, domains & counts |
| `GET` | `/organisations/current/onboarding-status` | `org:profile:read` (`@AllowRestrictedTenant`) | Onboarding status, recommended KYC doc types, uploaded docs, domains & lifecycle history |
| `POST` | `/organisations/create` | Bearer (`@AllowRestrictedTenant`) | Create an additional organisation under the signed-in user |
| `PATCH` | `/organisations/current` | `org:profile:update` | Update profile, legal/tax IDs, addresses, locale/currency/timezone & white-label branding |
| `GET` | `/organisations/settings` | `org:settings:manage` | List custom organisation key-value settings |
| `PUT` | `/organisations/settings` | `org:settings:manage` | Upsert an organisation setting |
| `GET` | `/organisations/kyc-documents` | `org:kyc:manage` (`@AllowRestrictedTenant`) | List submitted KYC documents |
| `POST` | `/organisations/kyc-documents` | `org:kyc:manage` (`@AllowRestrictedTenant`) | Attach confirmed S3 KYC upload |
| `GET` | `/organisations/kyc-documents/:docId/download` | `org:kyc:manage` (`@AllowRestrictedTenant`) | Generate 300s short-lived signed S3 URL (audited) |
| `DELETE` | `/organisations/kyc-documents/:docId` | `org:kyc:manage` (`@AllowRestrictedTenant`) | Soft-delete unapproved KYC doc |
| `POST` | `/organisations/current/closure-request` | `org:profile:update` (`@AllowRestrictedTenant`) | Transition to `CLOSURE_REQUESTED` with retention window |
| `GET` | `/organisations/current/export` | `org:profile:read` (`@AllowRestrictedTenant`) | Export tenant structure, members, domains & audit metadata JSON |
| `GET` | `/organisations/domains` | `org:domains:manage` | List organisation subdomains & custom domains |
| `POST` | `/organisations/domains` | `org:domains:manage` | Add custom domain & get one-time DNS TXT challenge |
| `POST` | `/organisations/domains/:domainId/regenerate-challenge` | `org:domains:manage` | Rotate DNS TXT challenge token |
| `POST` | `/organisations/domains/:domainId/verify` | `org:domains:manage` | Run live DNS TXT verification against `_facility360.<domain>` |
| `PATCH` | `/organisations/domains/:domainId/primary` | `org:domains:manage` | Set an `ACTIVE` domain as primary |
| `DELETE` | `/organisations/domains/:domainId` | `org:domains:manage` | Remove a custom domain |
| `GET` | `/organisations/hierarchy` | `org:hierarchy:manage` | Fetch full Business Units, Branches, Departments, Portfolios & Properties |
| `POST/PATCH/DELETE` | `/organisations/hierarchy/business-units(/:id)` | `org:hierarchy:manage` | Business Unit CRUD |
| `POST/PATCH/DELETE` | `/organisations/hierarchy/branches(/:id)` | `org:hierarchy:manage` | Branch / Regional Office CRUD |
| `POST/PATCH/DELETE` | `/organisations/hierarchy/departments(/:id)` | `org:hierarchy:manage` | Functional Organisation Department CRUD |
| `POST/DELETE` | `/organisations/hierarchy/portfolios(/:id)` | `org:hierarchy:manage` | Property Portfolio create / soft-delete |
| `GET` | `/organisations/invitations` | `org:members:read` | List invitations |
| `POST` | `/organisations/invitations/:id/resend` | `org:members:manage` | Rotate token & resend invitation |
| `DELETE` | `/organisations/invitations/:id` | `org:members:manage` | Revoke pending invitation |
| `PATCH` | `/organisations/members/:memberId/status` | `org:members:manage` | Activate, suspend, or deactivate member (protects last owner) |
| `POST` | `/organisations/members/:memberId/roles` | `org:members:manage` | Assign additional role & scope (`ORGANISATION`/`BUSINESS_UNIT`/`PROPERTY`/etc.) |

---

## 3. Platform Verification & Lifecycle Control (`PlatformController`)

| Method | Path | Permission | Description |
|---|---|---|---|
| `GET` | `/platform/applications` | `platform:organisations:read` | List pending verification, action-required & closure applications |
| `GET` | `/platform/organisations/:id` | `platform:organisations:read` | Detailed organisation inspector (KYC docs, domains, lifecycle trail, counts) |
| `POST` | `/platform/organisations/:id/lifecycle` | `platform:organisations:approve` | Execute `APPROVE`, `REQUEST_INFO`, `REJECT`, `SUSPEND`, `REACTIVATE`, or `CLOSE` with reason |
| `POST` | `/platform/kyc-documents/:docId/review` | `platform:kyc:review` | Approve, request re-upload, or reject a KYC document |
| `GET` | `/platform/kyc-documents/:docId/download` | `platform:kyc:review` | Audited 300s signed download URL for platform review |
| `PATCH` | `/platform/domains/:domainId/status` | `platform:domains:manage` | Activate/disable/block DNS-verified custom domains |
