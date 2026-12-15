# FACILITY360 — Role Assignment & Temporary Delegation

**Backend:** [`OrganisationsService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/organisations.service.ts), [`RbacService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/rbac.service.ts)  
**Frontend:** [`RbacManagementPanel.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/components/RbacManagementPanel.tsx)

---

## 1. Custom Role Lifecycle (`roles` Table)

```mermaid
stateDiagram-v2
  [*] --> ActiveCustomRole: Create or Clone System Role
  ActiveCustomRole --> ActiveCustomRole: PATCH Permissions / Metadata (Cache Invalidated)
  ActiveCustomRole --> Deactivated: DELETE Custom Role (Revokes Assignments & Cache)
  SystemRole: System Role (isSystem=true)
  SystemRole --> SystemRole: Immutable — Blocked (403) from Edit/Delete
  SystemRole --> ActiveCustomRole: Clone into Tenant Custom Role
```

- Tenant custom roles validate every permission against non-platform `isTenantAssignable = true` records and block `PLATFORM_` code prefixes.
- Cloning copies only tenant-assignable permissions, subject to caller's delegation rights.

---

## 2. Multi-Role & Scoped Assignments (`user_role_assignments` + `access_scopes`)

- A member in one organisation can hold multiple roles simultaneously (e.g., `ORG_FINANCE_MANAGER` at `ORGANISATION` scope + `COMMITTEE_MEMBER` at `PROPERTY` scope + `PROPERTY_OWNER` at `UNIT` 204).
- Assignments support optional `validFrom`, `validUntil` expiry timestamps, `approvalLimitInr`, soft revocation (`revokedAt`, `revokedBy`, `revocationReason`), and `PATCH /organisations/members/:memberId/roles/:assignmentId/scopes` scope editing.
- **Anti-Escalation:** Only `ORG_OWNER` can assign or revoke `ORG_OWNER`; the last active `ORG_OWNER` cannot be revoked or suspended (`LAST_ORG_OWNER`). Non-owners cannot assign roles containing permissions they do not directly hold.

---

## 3. Time-Bound Permission Delegations (`permission_delegations`)

- Authorised delegators (`org:delegations:manage`) grant temporary permissions (`POST /organisations/delegations`) to another active organisation member with:
  - Explicit `permissionCodes[]` (must belong to `directPermissions` of the delegator — delegated permissions cannot be re-delegated, and self-delegation returns `403 SELF_DELEGATION_FORBIDDEN`)
  - Bounded `scopeType` & `scopeEntityId` (cannot exceed delegator's own scope)
  - Mandatory `reason`, `startsAt`, and `endsAt` (`startsAt < endsAt`)
- Both the delegator and administrators can revoke at any time (`DELETE /organisations/delegations/:id`), incrementing Redis `permver:u:<delegateUserId>` immediately so the next request sees zero retained privilege.

---

## 4. Role Assignment Flow

```mermaid
sequenceDiagram
  actor Admin
  participant UI as RbacManagementPanel
  participant API as RbacController / OrganisationsController
  participant Authz as AuthorizationService
  participant DB as PostgreSQL

  Admin->>UI: Select Member + Role + Scope + Expiry + Approval Limit
  UI->>API: POST /organisations/members/:id/roles
  API->>Authz: assertCallerCanDelegateRoleOrPermissions(ctx, target)
  API->>DB: Verify target entity belongs to active tenantId
  API->>DB: Upsert UserRoleAssignment + Create AccessScope
  API->>Authz: invalidateUserAccess(targetUserId, tenantId)
  API->>DB: Record AuditLog (MEMBER_ROLE_ASSIGNED)
  API-->>UI: 201 Created
```
