# FACILITY360 — Authorization, IAM, Delegation & Approval API Reference

**Base Path:** `/api/v1`  
**Guards:** Global `JwtAuthGuard` + `TenantPermissionGuard` (`@RequirePermissions`, `@RequirePlatformUser`)

---

## 1. Organisation Roles & Permission Catalogue (`/organisations/*`)

| Method | Path | Required Permission | Description |
|---|---|---|---|
| `GET` | `/organisations/permissions` | `org:roles:read` | Returns active tenant-assignable permission catalogue grouped by module (`sensitivity`, `requiresMfaForAction`, `delegatable`). |
| `GET` | `/organisations/roles` | `org:roles:read` | Lists active system roles + tenant custom roles with permission mappings and active user counts. |
| `POST` | `/organisations/roles` | `org:roles:manage` | Creates a tenant-owned custom role (`isSystem: false`); rejects `PLATFORM_` prefix and blocks granting permissions caller lacks (unless `ORG_OWNER`). |
| `GET` | `/organisations/roles/:roleId` | `org:roles:read` | Returns full role detail, assigned active members, and audit history. |
| `PATCH` | `/organisations/roles/:roleId` | `org:roles:manage` | Updates custom tenant role metadata/permissions and invalidates Redis permission cache; rejects system roles (`403 SYSTEM_ROLE_IMMUTABLE`). |
| `POST` | `/organisations/roles/:roleId/clone` | `org:roles:manage` | Clones an existing visible role into a new custom tenant role within caller delegation limits. |
| `DELETE` | `/organisations/roles/:roleId` | `org:roles:manage` | Deactivates a custom role, revokes its assignments, and invalidates tenant cache (`403 SYSTEM_ROLE_IMMUTABLE` on system roles). |

---

## 2. Member Role Assignments, Scopes & Access Overview

| Method | Path | Required Permission | Description |
|---|---|---|---|
| `POST` | `/organisations/members/:memberId/roles` | `org:members:manage` | Assigns a role + `AccessScope` (`ORGANISATION`, `BUSINESS_UNIT`, `BRANCH`, `PORTFOLIO`, `PROPERTY`, `BUILDING`, `FLOOR`, `UNIT`, `DEPARTMENT`, `SELF`, `ASSIGNED_RESOURCE`), optional expiry, and `approvalLimitInr`. |
| `GET` | `/organisations/members/:memberId/access-overview` | `org:members:read` | Returns user's identity status, resolved effective scopes/permissions, active/expired/revoked assignments, delegations, and IAM audit history. |
| `PATCH` | `/organisations/members/:memberId/roles/:assignmentId/scopes` | `org:members:manage` | Replaces assignment `AccessScope` entries, validity window, and approval cap; invalidates user cache immediately. |
| `DELETE` | `/organisations/members/:memberId/roles/:assignmentId` | `org:members:manage` | Revokes a role assignment (protects last `ORG_OWNER`); invalidates user cache immediately. |

---

## 3. Temporary Permission Delegations

| Method | Path | Required Permission | Description |
|---|---|---|---|
| `GET` | `/organisations/delegations` | Authenticated member | Lists delegations managed by admins or involving the caller (`delegator` / `delegate`). |
| `POST` | `/organisations/delegations` | `org:delegations:manage` | Grants time-bound permission delegation (`startsAt < endsAt`), blocks self-delegation (`403 SELF_DELEGATION_FORBIDDEN`), blocks privilege/scope escalation, invalidates delegate cache. |
| `DELETE` | `/organisations/delegations/:delegationId` | Delegator or admin | Revokes an active delegation immediately and invalidates delegate cache. |

---

## 4. Approval Authority Rules & Diagnostics

| Method | Path | Required Permission | Description |
|---|---|---|---|
| `GET` | `/organisations/approval-rules` | `org:roles:read` | Lists active tenant approval rules (module, action, INR range, SoD flag, required role/permission). |
| `PUT` | `/organisations/approval-rules` | `org:approvals:manage` | Creates a configurable approval authority / Segregation of Duties policy rule. |
| `DELETE` | `/organisations/approval-rules/:ruleId` | `org:approvals:manage` | Disables an approval rule. |
| `POST` | `/organisations/rbac/evaluate` | `org:roles:read` | Diagnostic endpoint evaluating current session RBAC, scope, and configured ABAC limits (`ALLOW` / `DENY` + `reasons`). |

---

## 5. Platform IAM Reference

| Method | Path | Required Permission | Description |
|---|---|---|---|
| `GET` | `/platform/roles` | `platform:organisations:read` | Lists all 6 platform roles with active assignments and permissions (`PLATFORM_SUPER_ADMIN` through `PLATFORM_AUDITOR`). |
