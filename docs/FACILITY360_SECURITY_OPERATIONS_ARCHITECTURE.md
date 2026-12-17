# FACILITY360 Security Operations Architecture

**Product:** FACILITY360  
**Company:** Facility360 Technologies Private Limited  
**Scope:** Master Prompt 08 — Physical Security, Gate Control, Guard Operations, Patrols, Access Hardware, Incidents & Emergency Response

---

## 1. Architectural Overview

FACILITY360 implements security operations as a modular domain inside `apps/api/src/modules/security-operations/` backed by tenant-isolated PostgreSQL tables under `packages/database/prisma/schema.prisma`, strict server-side Zod schemas in `packages/validation/src/security-operations.ts`, RBAC + scope enforcement via `@facility360/permissions`, real-time socket fan-out via `RealtimePublisher`, background expiration sweeps in `services/background-workers`, responsive Next.js consoles (`apps/web`), and Expo mobile guard/occupant workflows (`apps/mobile`).

### Domain Separation Across Backend Services

1. **`VisitorPassService` (`apps/api/src/modules/security-operations/visitor-pass.service.ts`)**
   - Pre-registered signed visitor passes (`VisitorPass`) with multi-entry tracking (`entryCount`, `maxEntries`) and atomic anti-replay validation.
   - Gate walk-in requests (`WalkInVisitor`) requiring explicit host or supervisor exception approval prior to check-in.
   - Package and parcel deliveries (`Delivery`) with six-digit handover OTP generation, OTP redaction on guard listings, hold-at-reception, refusal, and return transitions.
   - Service/contractor visits (`ServiceVisit`) validated against active `Vendor` status, authorized time windows, and linked `WorkOrder` records.

2. **`GuardPatrolService` (`apps/api/src/modules/security-operations/guard-patrol.service.ts`)**
   - Physical gates (`Gate`), security posts/stations (`SecurityStation`), and vehicles / ANPR movement logs (`Vehicle`, `VehicleAccessLog`).
   - Guard eligibility profiles (`GuardProfile`), non-overlapping shift schedules (`GuardShift`), and shift handovers (`ShiftHandover`) with live snapshots of unresolved items.
   - Patrol routes (`Patrol`), ordered route checkpoints (`PatrolRouteCheckpoint`), execution runs (`PatrolExecution`), and checkpoint scan verification (`PatrolCheckpointEvent`) with offline `idempotencyKey` replay protection.

3. **`IncidentEmergencyService` (`apps/api/src/modules/security-operations/incident-emergency.service.ts`)**
   - Configurable organisation defaults and property overrides (`PropertySecurityPolicy`).
   - Hardware device registry (`AccessDevice`) starting in `DISCONNECTED` state and transitioning to `CONNECTED` only on verified HMAC-SHA256 webhook callbacks (`AccessEvent`).
   - Restricted zones (`RestrictedArea`), security incidents (`SecurityIncident`) with enforced state transitions, append-only timelines (`IncidentTimelineEvent`), and classified evidence (`IncidentEvidence`).
   - Emergency SOS / panic alerts (`EmergencyAlert`), live control room KPI aggregation (`getControlRoomDashboard`), and scoped analytics (`getSecurityReports`).

4. **`SecurityAuditHelper` (`apps/api/src/modules/security-operations/security-audit.helper.ts`)**
   - Cryptographic visitor pass token minting & constant-time HMAC signature validation (`F360P-<NONCE>.<HMAC16>`).
   - AES-256-GCM encryption/decryption for device webhook secrets stored inside `credentialsEncrypted` (`enc:iv:tag:cipher`) with SHA-256 hash stored in `webhookSecretHash`.
   - Append-only `SecurityAuditEvent` logging and in-app / realtime alert dispatch.

---

## 2. Multi-Tenant & Database Isolation Controls

All 25 Prompt 08 tables enforce:
- `tenant_id` mandatory foreign keys tied to `organisations(id)`.
- PostgreSQL `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` scoped by `f360_current_tenant_id()`, executed under non-superuser runtime role `facility360_app`.
- Immutability guarantees: `UPDATE` and `DELETE` privileges revoked from `facility360_app` on `security_audit_events` and `incident_timeline`.
- Six `SECURITY INVOKER` (`SET search_path = pg_catalog, public`) database triggers preventing cross-tenant references across property, gate, vehicle, vendor, and incident entities (`trg_f360_visitor_pass_tenant`, `trg_f360_walk_in_visitor_tenant`, `trg_f360_delivery_tenant`, `trg_f360_service_visit_tenant`, `trg_f360_security_incident_tenant`, `trg_f360_emergency_alert_tenant`).

---

## 3. Configurable Policy Hierarchy (`PropertySecurityPolicy`)

Policies resolve dynamically in precedence order:
1. Property-specific override (`tenantId` + `propertyId`).
2. Organisation-wide default (`tenantId` + `propertyId = null`).
3. Hardened baseline defaults (`DEFAULT`), such as `requireWalkInHostApproval: true`, `allowManualGateQrFallback: true`, and `maxPatrolOfflineMinutes: 60`.

This supports residential societies, gated townships, commercial offices, industrial plants, warehouses, hotels, hospitals, and independent homes without duplicating codebases.
