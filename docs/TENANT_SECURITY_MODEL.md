# FACILITY360 — Tenant Security Model & Multi-Org Access Control

## 1. Defence-in-Depth Layers

| Layer | Mechanism | Code Location |
|---|---|---|
| **Edge / Host** | Host normalisation, reserved slug/domain checks, unknown/unverified host rejection, `Host` vs `X-Tenant-Id` consistency check | `packages/tenancy/src/index.ts`, `apps/api/src/modules/organisations/tenant-domain.service.ts` |
| **Session & JWT** | JWT signature + `sid` session lookup verifying `revokedAt IS NULL` and `expiresAt > now()`; organisation switch rotates `sid` and revokes old realtime socket + access token | `apps/api/src/common/guards/jwt-auth.guard.ts`, `apps/api/src/modules/auth/auth.service.ts` |
| **Lifecycle Guard** | Blocks operational access (`PROPERTIES`, `WORKORDERS`, `FINANCE`, etc.) when tenant is `SUSPENDED`, `PENDING_VERIFICATION`, `UNDER_REVIEW`, `ACTION_REQUIRED`, `EXPIRED`, `CLOSURE_REQUESTED`, `CLOSED`, `CANCELLED`, or `REJECTED` even when `X-Tenant-Id` header is omitted; permits only `@AllowRestrictedTenant()` onboarding/billing recovery endpoints | `apps/api/src/common/guards/jwt-auth.guard.ts`, `apps/api/src/common/decorators.ts` |
| **RBAC & Scopes** | `TenantPermissionGuard` + `ServerAuthContext` scopes (`ORGANISATION`, `BUSINESS_UNIT`, `PROPERTY`, `DEPARTMENT`, `UNIT`, `SELF`) | `apps/api/src/common/guards/tenant-permission.guard.ts` |
| **PostgreSQL RLS** | `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` across all tenant tables inside `withTenant(tenantId)`; `withPlatform()` isolated strictly to platform/auth flows | `packages/database/src/index.ts`, `packages/database/prisma/migrations/*/migration.sql` |
| **Non-Superuser DB Role** | `facility360_app` created with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS` so PostgreSQL RLS policies cannot be bypassed by runtime queries | `packages/database/scripts/rls-role.sql` |

---

## 2. Invitation Scope & Multi-Organisation Defect Fix

### Defect Identified & Fixed
In `AuthService.acceptInvitation()` (`apps/api/src/modules/auth/auth.service.ts`), previously when an invited user already held a `UserRoleAssignment` for `(tenantId, userId, roleId)` (for example, `PROPERTY_MANAGER` on Property A), accepting a second invitation for the same role on Property B skipped creating the second `AccessScope`.

**Fix Implemented:**
1. Rejected revoked invitations (`revokedAt !== null`).
2. When `existingAssignment` already exists, explicitly check `tx.accessScope.findFirst({ where: { assignmentId: existingAssignment.id, scopeType, scopeEntityId } })` and insert the missing `AccessScope` with explicit `tenantId: invitation.tenantId`.
3. Added support for `UNIT`, `DEPARTMENT`, `BUSINESS_UNIT`, `PROPERTY`, and `ORGANISATION` scopes on `OrganisationInvitation`, plus resend (`POST /organisations/invitations/:id/resend`), revoke (`DELETE /organisations/invitations/:id`), member status toggles (`PATCH /organisations/members/:memberId/status`), and last-owner protection (`LAST_ORG_OWNER` prevents suspending/deactivating the sole active `ORG_OWNER`).

---

## 3. Platform Super Admin / Support Access Boundaries

- Platform staff routes require `@RequirePlatformUser()` and explicit `PLATFORM_*` permissions (`PLATFORM_ORGS_READ`, `PLATFORM_ORGS_APPROVE`, `PLATFORM_KYC_REVIEW`, `PLATFORM_DOMAINS_MANAGE`).
- Platform reviewers do not get automatic access to resident/workforce PII inside tenant operational endpoints; KYC inspection uses `GET /platform/kyc-documents/:docId/download` which issues 5-minute signed S3 URLs and records `PLATFORM_KYC_DOCUMENT_VIEWED` in `audit_logs`.
- Audit logs (`AuditService.record`) run inside `withPlatform` so `audit_logs` RLS stays enforced (`FORCE ROW LEVEL SECURITY`) even under `facility360_app`.
