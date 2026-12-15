# FACILITY360 — Platform Database Access Model & Background Worker Isolation

---

## 1. Controlling `withPlatform` / `app.rls_bypass = 'true'`

In multi-tenant SaaS databases with `FORCE ROW LEVEL SECURITY`, certain legitimate workflows cannot run inside a single `tenant_id` before tenant selection or across platform SaaS metadata (e.g., email/phone authentication lookup, platform super-admin SaaS billing overview, or enumerating active candidate orgs for scheduled jobs).

**Non-negotiable design rule:** `withPlatformContext()` sets `SET LOCAL app.rls_bypass = 'true'` ONLY inside a single bounded transaction, NEVER alters session-wide state, and resets `app.current_tenant_id = ''` and `app.current_user_id = ''` explicitly to avoid stale GUC ambiguity.

---

## 2. Legitimate `withPlatform` & `withUser` Call Sites (Verified Clean)

During Prompt 05, every `this.prisma.withPlatform` and raw `this.prisma.client` call across `apps/api/src/` and `services/background-workers/src/main.ts` was audited:

| Module / File | Previous State | Hardened State | Justification |
|---|---|---|---|
| `apps/api/src/modules/auth/auth.service.ts` (`verifyAndEnableMfa`, `disableMfa`, `regenerateRecoveryCodes`, `consumeRecoveryCode`) | Used unscoped `this.prisma.client` | Scoped to `this.prisma.withUser(userId, ...)` | MFA secrets & recovery codes now protected by `user_isolation_policy` |
| `apps/api/src/modules/auth/auth.service.ts` (`login` lines 521, 537, 558, 702) | Used unscoped `this.prisma.client.loginAuditLog.create` | Unknown user -> `withPlatform`; known user (`INVITED`, `LOCKED`, `INVALID_MFA`) -> `withUser(user.id, ...)` | Required for `INSERT ... RETURNING` compliance under `FORCE RLS` without opening global `SELECT` on `login_audit_logs` |
| `apps/api/src/modules/mobile/mobile.service.ts` (`registerDevice`, `listDevices`) | Used `withPlatform` | Converted to `withUser(ctx.userId, ...)` | Device tokens are user-owned (`user_devices`) |
| `apps/api/src/modules/realtime/realtime.controller.ts` | Used `withPlatform` to verify property/member | Converted to `withTenant(body.tenantId, ..., user.userId)` | Socket room join verification belongs strictly inside target tenant context |
| `apps/api/src/modules/workforce/workforce.service.ts` (`createEmployee`) | Used `withPlatform` for employee+role write | Converted to `withTenant(tenantId, ...)` | Tenant workforce & role assignments stay strictly tenant-scoped |
| `apps/api/src/modules/occupants/occupants.service.ts` (`createOccupant`) | Used `withPlatform` for occupancy write | Converted to `withTenant(tenantId, ...)` | Occupant leases/memberships stay strictly tenant-scoped |
| `services/background-workers/src/main.ts` (`runPmSweep`, `runBirthdaySweep`) | Executed full queries across tenants inside one `withPlatformContext` | Enumerates ONLY distinct active candidate `tenantId` rows in `withPlatformContext`, then processes each tenant independently via `withTenantContext(tenantId, ...)` | Prevents any cross-tenant bug inside sweep logic from mixing Tenant A & Tenant B schedules or notifications |

---

## 3. Platform-Internal Tables Blocked from Tenants

- **`organisation_registration_drafts`** and **`system_settings`** carry `platform_only_policy` (`USING (current_setting('app.rls_bypass', true) = 'true')`).
- Tenant contexts (`withTenant(tenantId, ...)`) and user contexts (`withUser(userId, ...)`) receive `0` rows on `SELECT` and PostgreSQL `42501` on write.

---

## 4. Audit Log Immutability Under Platform Access

Even inside `withPlatformContext`, runtime role **`facility360_app`** (and `facility360_worker`) cannot `UPDATE` or `DELETE` `audit_logs`, `login_audit_logs`, or `organisation_lifecycle_events` because PostgreSQL table privileges (`REVOKE UPDATE, DELETE`) reject mutation before RLS policies are even evaluated (`42501: permission denied for table ...`).
