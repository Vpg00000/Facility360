# FACILITY360 Security Incident & Emergency SOS Management

**Service:** `apps/api/src/modules/security-operations/incident-emergency.service.ts`  
**Schema Models:** `SecurityIncident`, `IncidentTimelineEvent`, `IncidentEvidence`, `EmergencyAlert` (preserving legacy `SosEvent`)

---

## 1. Security Incident Lifecycle (`SecurityIncident`)

### Strictly Enforced Transition Graph
- Initial state: `REPORTED` (auto-assigns tenant sequence code `INC-XXXXXXXX` and appends `REPORTED` timeline event).
- Permitted transitions (`INCIDENT_TRANSITIONS`):
  - `REPORTED` -> `ACKNOWLEDGED` | `TRIAGED` | `ASSIGNED` | `ESCALATED` | `CANCELLED`
  - `ACKNOWLEDGED` -> `TRIAGED` | `ASSIGNED` | `INVESTIGATION_IN_PROGRESS` | `ESCALATED` | `RESOLVED` | `CANCELLED`
  - `TRIAGED` / `ASSIGNED` / `INVESTIGATION_IN_PROGRESS` / `ACTION_REQUIRED` -> progressive investigation states or `RESOLVED`
  - `RESOLVED` -> `CLOSED` (requires `PERMISSIONS.INCIDENT_CLOSE`) | `REOPENED`
  - `CLOSED` -> `REOPENED` (requires non-empty `amendmentReason`)
- Direct jumps (e.g., `REPORTED` -> `CLOSED`) fail with `400 INVALID_INCIDENT_TRANSITION`.

### Privacy & Own-Report Isolation
- Occupants holding only `INCIDENT_CREATE` see only incidents they reported (`createdBy: ctx.userId`). Attempting `GET /security/incidents/:id` on another resident's report returns `403 INCIDENT_ACCESS_DENIED`.
- Supervisors/managers with `INCIDENT_READ` or `INCIDENT_INVESTIGATE` see scoped incidents for their assigned properties.

---

## 2. Emergency SOS & Control Room Response (`EmergencyAlert`)

1. Any authorised occupant, guard, or manager triggers an SOS alert via `POST /api/v1/security/emergencies/sos` (`FIRE`, `MEDICAL`, `SECURITY_THREAT`, `UNAUTHORISED_ENTRY`, `SUSPICIOUS_ACTIVITY`, `EQUIPMENT_FAILURE`, `UTILITY_EMERGENCY`, `ACCIDENT`, `NATURAL_DISASTER`, `SAFETY_HAZARD`, `OTHER`).
2. Creates an immediate `EmergencyAlert` (`status = TRIGGERED`), resolves property security responders (`SECURITY_GUARD`, `SECURITY_SUPERVISOR`, `PROPERTY_MANAGER`, `FACILITY_MANAGER`), dispatches in-app + realtime `security:emergency_triggered` broadcasts, and writes an audit record.
3. Responders update alerts through `ACKNOWLEDGED`, `RESPONDER_ASSIGNED`, `IN_PROGRESS`, `ESCALATED`, `RESOLVED`, or `FALSE_ALARM` (requiring `falseAlarmReason`).
