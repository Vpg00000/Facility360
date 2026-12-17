# FACILITY360 Security Operations API Reference

**Base Controller Prefix:** `/api/v1/security`  
**Validation:** Zod schemas (`packages/validation/src/security-operations.ts`) enforced via `ZodValidationPipe`.

---

## 1. Control Room, Reports & Security Policy

| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/security/control-room/dashboard` | `PROPERTY_READ` | Live property KPI counts |
| `GET` | `/security/reports` | `SECURITY_REPORTS_READ` | Scoped incident & visitor analytics |
| `GET` | `/security/policies` | `PROPERTY_READ` | Effective property/org/default policy |
| `PUT` | `/security/policies` | `SECURITY_POLICY_MANAGE` | Upsert org default or property policy |

## 2. Visitor Passes, Walk-Ins, Deliveries & Service Visits

| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/security/passes` | `VISITOR_READ` | List scoped visitor passes |
| `POST` | `/security/passes` | `VISITOR_CREATE` | Issue signed `F360P-...` visitor pass |
| `POST` | `/security/passes/:id/decision` | `VISITOR_READ` | Approve/reject pass (unit host or supervisor) |
| `POST` | `/security/passes/:id/cancel` | `VISITOR_CREATE` | Cancel unused visitor pass |
| `POST` | `/security/passes/scan` | `VISITOR_CHECKIN` | Verify HMAC QR + atomic `CHECK_IN`/`CHECK_OUT` |
| `GET` | `/security/walk-ins` | `VISITOR_READ` | List scoped walk-in requests |
| `POST` | `/security/walk-ins` | `VISITOR_CHECKIN` | Log gate walk-in (`PENDING` approval) |
| `POST` | `/security/walk-ins/:id/decision` | `VISITOR_READ` | Host approval or audited supervisor override |
| `POST` | `/security/walk-ins/:id/check-in` | `VISITOR_CHECKIN` | Check in approved walk-in |
| `GET` | `/security/deliveries` | `VISITOR_READ` | List deliveries (`OTP_PROTECTED` for non-recipients) |
| `POST` | `/security/deliveries` | `VISITOR_CHECKIN` | Register parcel arrival & optional OTP |
| `POST` | `/security/deliveries/:id/action` | `VISITOR_READ` | `NOTIFY`, `HOLD_AT_RECEPTION`, `HANDOVER`, `REFUSE`, `RETURN` |
| `GET` | `/security/service-visits` | `VISITOR_READ` | List contractor & service visits |
| `POST` | `/security/service-visits` | `VISITOR_CREATE` | Schedule visit validated against active vendor & WO |
| `POST` | `/security/service-visits/:id/transition` | `VISITOR_CHECKIN` | `APPROVE`, `REJECT`, `CHECK_IN`, `CHECK_OUT`, `CANCEL` |

## 3. Gates, Stations, Vehicles, Hardware Devices & Restricted Areas

| Method | Path | Permission | Purpose |
|---|---|---|---|
| `GET` | `/security/gates` | `PROPERTY_READ` | List property gates |
| `POST` | `/security/gates` | `SECURITY_GATE_MANAGE` | Create gate |
| `PATCH` | `/security/gates/:id/status` | `SECURITY_GATE_MANAGE` | Update status (`OPEN`..`EMERGENCY_LOCKDOWN`) |
| `GET` | `/security/stations` | `PROPERTY_READ` | List guard booths/stations |
| `POST` | `/security/stations` | `SECURITY_GATE_MANAGE` | Create security station |
| `POST` | `/security/vehicles` | `VISITOR_CREATE` | Register tenant vehicle |
| `GET` | `/security/vehicles/movements` | `VISITOR_READ` | List vehicle entry/exit logs |
| `POST` | `/security/vehicles/movements` | `VISITOR_CHECKIN` | Log movement & ANPR manual overrides |
| `GET` | `/security/devices` | `PROPERTY_READ` | List registered devices |
| `POST` | `/security/devices` | `SECURITY_ACCESS_MANAGE` | Register controller (`DISCONNECTED`) |
| `POST` | `/security/devices/:deviceId/webhook` | `@Public()` + HMAC | Hardware callback verifying `x-device-signature` |
| `GET` | `/security/restricted-areas` | `PROPERTY_READ` | List restricted areas |
| `POST` | `/security/restricted-areas` | `SECURITY_ACCESS_MANAGE` | Define restricted zone |

## 4. Guard Profiles, Shifts, Handovers, Patrols, Incidents & Emergencies

| Method | Path | Permission | Purpose |
|---|---|---|---|
| `POST` | `/security/guards/profiles` | `SECURITY_ROSTER_MANAGE` | Configure guard property/gate eligibility |
| `GET` | `/security/shifts` | `PROPERTY_READ` | List guard shifts |
| `POST` | `/security/shifts` | `SECURITY_ROSTER_MANAGE` | Schedule non-overlapping shift |
| `POST` | `/security/shifts/:id/start` | `ATTENDANCE_CHECKIN` | Start shift |
| `POST` | `/security/shifts/:id/end` | `ATTENDANCE_CHECKIN` | End shift |
| `GET` | `/security/handovers` | `PROPERTY_READ` | List shift handovers |
| `POST` | `/security/handovers` | `SECURITY_PATROL` | Submit handover snapshot |
| `POST` | `/security/handovers/:id/acknowledge` | `SECURITY_PATROL` | Acknowledge incoming handover |
| `GET` | `/security/patrols` | `PROPERTY_READ` | List patrol routes & checkpoints |
| `POST` | `/security/patrols` | `SECURITY_ROSTER_MANAGE` | Create patrol route & QR stops |
| `POST` | `/security/patrols/:id/start` | `SECURITY_PATROL` | Start patrol execution run |
| `POST` | `/security/patrols/checkpoints/scan` | `SECURITY_PATROL` | Record checkpoint scan (`idempotencyKey` replay guard) |
| `POST` | `/security/patrols/executions/:executionId/complete` | `SECURITY_PATROL` | Complete execution & compute missed checkpoints |
| `GET` | `/security/incidents` | `PROPERTY_READ` | List scoped incidents (own-only for residents) |
| `POST` | `/security/incidents` | `INCIDENT_CREATE` | Report security incident |
| `GET` | `/security/incidents/:id` | `PROPERTY_READ` | View incident timeline & evidence |
| `POST` | `/security/incidents/:id/transition` | `INCIDENT_INVESTIGATE` | Advance incident state machine |
| `POST` | `/security/incidents/:id/evidence` | `INCIDENT_CREATE` | Attach evidence item |
| `GET` | `/security/emergencies` | `PROPERTY_READ` | List SOS emergency alerts |
| `POST` | `/security/emergencies/sos` | `PROPERTY_READ` | Trigger SOS emergency alert |
| `POST` | `/security/emergencies/:id/transition` | `SOS_MANAGE` | Acknowledge/escalate/resolve emergency |
