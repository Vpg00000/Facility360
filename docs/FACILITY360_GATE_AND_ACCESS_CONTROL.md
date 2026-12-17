# FACILITY360 Gate Operations, Vehicles & Access Control Architecture

**Modules:** `GuardPatrolService`, `IncidentEmergencyService`  
**Schema Models:** `Gate`, `SecurityStation`, `Vehicle`, `VehicleAccessLog`, `AccessDevice`, `AccessEvent`, `RestrictedArea`

---

## 1. Multi-Gate & Security Station Architecture

### Property Gates (`Gate`)
Properties (housing societies, warehouses, corporate campuses, mixed-use developments) can configure multiple operational gates classified by `GateType` (`MAIN`, `RESIDENT`, `VISITOR`, `STAFF`, `DELIVERY`, `SERVICE`, `VEHICLE`, `PEDESTRIAN`, `RESTRICTED`, `LOADING_DOCK`, `EMERGENCY_EXIT`).

- Operational statuses: `OPEN`, `CLOSED`, `RESTRICTED`, `MAINTENANCE`, `EMERGENCY_LOCKDOWN`.
- Emergency status transitions emit audit records (`SecurityAuditEvent`) and publish real-time property alerts (`RealtimePublisher`).

### Security Stations (`SecurityStation`)
Security stations represent guard booths, reception desks, and command posts bound to a property (`propertyId`) and linked gate sets (`assignedGateIds`).

---

## 2. Vehicle & ANPR Access Logging

- Persistent tenant vehicle registry (`Vehicle`) supports category classification (`RESIDENT`, `OWNER`, `TENANT`, `EMPLOYEE`, `VISITOR`, `DELIVERY`, `CONTRACTOR`, `SERVICE`, `EMERGENCY`, `COMMERCIAL_TRANSPORT`) with unique `(tenantId, registrationNumber)` constraint.
- Gate movement events (`VehicleAccessLog`) normalize registration numbers (stripping whitespace/uppercase) and track `ENTRY` and `EXIT` access decisions.
- When automated ANPR hardware is absent or misreads a plate, manual plate override explicitly flags `anprVerified: false`, records `manualOverrideBy` + `manualOverrideReason`, and writes an immutable `SecurityAuditEvent` (`ENTRY_EXIT`).

---

## 3. Access Control Hardware & Webhook Integration Boundary

### Honest Connectivity Status
- Newly registered `AccessDevice` entries (`RFID_READER`, `NFC_READER`, `SMART_CARD`, `QR_READER`, `ELECTRONIC_LOCK`, `TURNSTILE`, `BOOM_BARRIER`, `DOOR_CONTROLLER`, `GATE_CONTROLLER`, `CCTV_CAMERA`, `ANPR_CAMERA`) **always** initialize in `status = DISCONNECTED`.
- Provisioning secrets (`webhookSecret`) are SHA-256 hashed (`webhookSecretHash`) and AES-256-GCM encrypted in `credentialsEncrypted` (`webhookHmacEnc`). Plaintext webhook secrets are returned at creation once (`provisioningSecretOnce`) and never stored unencrypted.

### Authenticated Hardware Callback (`POST /api/v1/security/devices/:deviceId/webhook`)
1. Validates `X-Device-Signature` (`HMAC-SHA256(secret, "${timestamp}:${deviceId}:${eventType}")`) using constant-time comparison.
2. Enforces a strict 5-minute timestamp window (`WEBHOOK_TIMESTAMP_STALE` rejected with `401`).
3. On valid signature verification only: transitions `AccessDevice.status` to `CONNECTED`, updates `lastHeartbeatAt` & `verifiedAt`, and persists an immutable `AccessEvent`.

---

## 4. Restricted Areas (`RestrictedArea`)

Defines sensitive rooms/zones (server rooms, transformer yards, cold-storage bays, pharmaceutical stores) tied to property/building/floor/zone hierarchy, recording restriction level and access instructions for patrol and incident scoping.
