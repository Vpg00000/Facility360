# FACILITY360 Visitor Management Architecture

**Module:** `apps/api/src/modules/security-operations/visitor-pass.service.ts`  
**Controller Prefix:** `/api/v1/security`  
**Schema Models:** `VisitorPass`, `VisitorPassEntry`, `WalkInVisitor`, `PropertySecurityPolicy` (preserving legacy `VisitorInvitation`)

---

## 1. Pre-Registered Visitor Passes (`VisitorPass`)

### Token Generation & Cryptographic Integrity
Each pass generates:
- `passCode`: human-readable pass code (`VP-<HEX>`).
- `qrToken`: CSPRNG nonce paired with a 16-char uppercase HMAC-SHA256 tag bound to `(tenantId, propertyId, nonce)`: `F360P-<NONCE>.<HMAC16>`.
- Validation uses constant-time `crypto.timingSafeEqual`. Forged, modified, or cross-property QR strings fail immediately with `403 INVALID_OR_FORGED_QR_SIGNATURE`.

### Pass States & Lifecycle
- `DRAFT` (when `saveAsDraft: true`, cannot be used at gates).
- `PENDING_APPROVAL` (when policy requires supervisor approval or resident has `requireApproval`).
- `APPROVED` (eligible for entry within `[validFrom, validTo]`).
- `CHECKED_IN` / `CHECKED_OUT` (atomic transitions recording `VisitorPassEntry` gate events).
- `EXPIRED` (updated on expired scan attempt or by the periodic background sweep in `services/background-workers`).
- `REJECTED` / `CANCELLED` (blocked immediately with `403 PASS_REVOKED_OR_NOT_APPROVED`).

### Anti-Replay & Multi-Entry Enforcement
- Single-entry (`maxEntries = 1`) and configured multi-entry passes track `entryCount`.
- Attempting a second `CHECK_IN` once `entryCount >= maxEntries` fails with `400 PASS_ENTRY_LIMIT_REACHED`.
- Passes bound to Property A are rejected (`403 WRONG_PROPERTY_PASS`) if presented at Property B within the same organisation.

---

## 2. Walk-In Visitor Management (`WalkInVisitor`)

### Mandatory Approval Before Entry
1. Security personnel register a walk-in visitor via `POST /api/v1/security/walk-ins`.
2. Initial states are `approvalStatus = PENDING` and `visitStatus = PENDING_APPROVAL`.
3. Calling `POST /api/v1/security/walk-ins/:id/check-in` while `approvalStatus !== APPROVED` is rejected (`400 WALKIN_NOT_APPROVED`).
4. Host unit occupants or authorized property hosts decide via `POST /api/v1/security/walk-ins/:id/decision`.
5. Guards without host authority or cross-unit residents attempting to approve for another unit receive `403 HOST_OR_SUPERVISOR_REQUIRED`.

### Supervisor Exception Override
When a security supervisor approves a walk-in without direct host consent:
- Payload requires `overrideConfirmed: true` and a non-empty `reason` (`400 SUPERVISOR_OVERRIDE_REASON_REQUIRED` if omitted).
- Writes an immutable `SecurityAuditEvent` record with `eventType = SECURITY_EXCEPTION` capturing actor, target, and justification.

---

## 3. Web & Mobile Flows

- **Web Resident / Workplace Portal (`/portal`):** Issues signed QR passes (`POST /security/passes`), cancels unused passes (`POST /security/passes/:id/cancel`), and approves/rejects pending gate walk-ins (`POST /security/walk-ins`).
- **Web Security Control Room (`/property-admin` -> `Security Control Room`) & Guard Console (`/workforce` -> `Guard Gate & Patrols`):** Verifies QR passes, executes gate `CHECK_IN` / `CHECK_OUT`, logs walk-ins, and records supervisor exceptions.
- **Mobile Expo App (`apps/mobile`):** Supports `CameraView` (`expo-camera`) barcode QR scanning alongside policy-permitted manual fallback for guards and quick QR generation / walk-in decisions for occupants.
