# FACILITY360 Security Hardware & Realtime Integration Architecture

**Services:** `IncidentEmergencyService`, `SecurityAuditHelper`, `RealtimePublisher`, `services/background-workers`

---

## 1. Access Hardware Webhook Boundary

FACILITY360 integrates external physical access devices (boom barriers, RFID/NFC/QR readers, turnstiles, ANPR cameras, CCTV alert bridges) through a zero-trust, webhook-authenticated integration boundary rather than polling insecure local hardware sockets.

### Provisioning Flow
1. Authenticated administrator/supervisor registers hardware via `POST /api/v1/security/devices` specifying `deviceType`, `deviceIdentifier`, `provider`, and optional `webhookSecret`.
2. Backend hashes `webhookSecret` with SHA-256 (`webhookSecretHash`), encrypts the signing key via AES-256-GCM inside `credentialsEncrypted.webhookHmacEnc`, and initializes `status = "DISCONNECTED"`.
3. Devices remain `DISCONNECTED` until the vendor adapter delivers a valid signed webhook event.

### Verification Protocol (`POST /api/v1/security/devices/:deviceId/webhook`)
1. Requires HTTP header `X-Device-Signature` (`sha256=<hex>` or `<hex>`).
2. Computes `HMAC-SHA256(key, "${timestamp}:${deviceId}:${eventType}")` using constant-time comparison (`crypto.timingSafeEqual`).
3. Rejects missing headers, unknown devices, stale timestamps (`|now - timestamp| > 5 minutes`), or signature mismatches with `401`.
4. Transitions device to `CONNECTED`, stamps `lastHeartbeatAt` & `verifiedAt`, and logs `AccessEvent`.

---

## 2. Real-Time Control Room & Background Expiry Integration

- **Realtime Pub/Sub (`RealtimePublisher`):** Emits property-scoped and user-targeted socket events on visitor check-in (`security:visitor_checkin`), visitor decisions (`security:visitor_decision`), walk-in arrival (`security:walkin_arrival`), delivery arrival (`security:delivery_arrived`), patrol checkpoints (`security:patrol_checkpoint`), incidents (`security:incident_created`), and SOS alerts (`security:emergency_triggered`).
- **Background Expiration Worker (`services/background-workers/src/main.ts`):** Executes `runSecurityExpirySweep()` every 30 seconds by discovering candidate tenants under `withPlatformContext` and expiring stale `VisitorPass` and `WalkInVisitor` records strictly inside per-tenant `withTenantContext(tenantId, ...)` transactions under `facility360_app`.
- **Fallback Honesty:** Mobile camera scanning uses `expo-camera` `CameraView`; manual token entry is labeled explicitly as a policy-permitted fallback. Automated ANPR OCR is never fabricated (`anprVerified: false` on manual overrides).
