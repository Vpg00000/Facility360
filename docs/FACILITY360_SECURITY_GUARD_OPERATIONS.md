# FACILITY360 Security Guard Operations Architecture

**Modules:** `GuardPatrolService`, `WorkforceScreen` (Mobile), `WorkforcePage` (Web Guard Console)  
**Schema Models:** `GuardProfile`, `GuardShift`, `ShiftHandover`, `Gate`, `SecurityStation`

---

## 1. Guard Role & Operational Boundary

Security personnel operate under strict property and gate boundaries:
- **`SECURITY_GUARD`:** Performs visitor QR scans, walk-in registration (cannot bypass host/supervisor approval unless policy allows), parcel/delivery logging & verified handover, contractor gate check-in/out, patrol route checkpoint scanning, shift start/end/handover submission, and security incident reporting + SOS alerts.
- **`SECURITY_SUPERVISOR`:** Manages gates, stations, hardware device provisioning, restricted areas, guard eligibility profiles, shift rosters, handover reviews, exception approvals (requiring audit reason), incident triage/closure, and emergency escalation.

Guards cannot approve unannounced walk-ins lacking host consent (`403 HOST_OR_SUPERVISOR_REQUIRED`), cannot bypass OTP verification (`403 INVALID_HANDOVER_OTP`), and cannot investigate/close incidents unless assigned `INCIDENT_INVESTIGATE` / `INCIDENT_CLOSE`.

---

## 2. Guard Profile & Deployment Eligibility (`GuardProfile`)

- Linked 1:1 per user inside a tenant (`@@unique([tenantId, userId])`), tracking `securityRole`, optional `employeeId`, `assignedPropertyId`, `assignedSiteId`, `eligibleGateIds`, `supervisorId`, `employmentType` (`DIRECT_EMPLOYEE` | `CONTRACT_OUTSOURCED`), and `deploymentStatus` (`ACTIVE` | inactive states).
- Shift creation rejects inactive profiles (`403 GUARD_INACTIVE`), foreign org users (`403 INACTIVE_OR_FOREIGN_GUARD`), and property mismatches (`403 GUARD_WRONG_PROPERTY`).

---

## 3. Web & Mobile Guard Workflows

- **Web Guard Console (`/workforce` -> `Guard Gate & Patrols`):** Verifies signed `F360P-...` QR passes (`CHECK_IN` / `CHECK_OUT`), logs walk-in visitors, scans patrol route checkpoints, reports incidents, and triggers Emergency SOS.
- **Mobile Guard Application (`apps/mobile/src/screens/WorkforceScreen.tsx`):** Integrates `expo-camera` (`CameraView`) with live `qr` barcode capture for visitor passes (`/security/passes/scan`) and patrol checkpoints (`/security/patrols/checkpoints/scan`), plus explicit labeled policy fallback, walk-in logging, delivery logging, shift handover submission, incident reporting, and SOS triggering.
