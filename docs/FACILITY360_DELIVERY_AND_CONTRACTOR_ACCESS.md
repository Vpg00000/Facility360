# FACILITY360 Delivery & Contractor Access Management

**Service:** `apps/api/src/modules/security-operations/visitor-pass.service.ts`  
**Schema Models:** `Delivery`, `ServiceVisit`, `Vendor`, `WorkOrder`

---

## 1. Delivery & Parcel Lifecycle (`Delivery`)

### Arrival & Automated Recipient Resolution
- Security personnel record incoming deliveries (`FOOD`, `COURIER`, `ECOMMERCE`, `GROCERY`, `DOCUMENTS`, `COMMERCIAL`, `OTHER`).
- When a `unitId` is specified without `recipientUserId`, the service automatically resolves the active occupant via `PropertyOccupancy` so notifications route to the rightful resident/employee.
- Optional six-digit handover OTP (`requireOtp: true`) is generated with `crypto.randomInt(100000, 999999)` and sent to the recipient via `NotificationsService` (`IN_APP` + realtime event `security:delivery_arrived`).

### Strict OTP Privacy & Redaction
- When a guard creates an OTP-protected delivery, the response returns `handoverOtp: "REQUIRED"` so gate staff do not observe the recipient's code.
- `GET /api/v1/security/deliveries` returns `handoverOtp: "OTP_PROTECTED"` to guards/admin viewers, exposing the OTP only when `recipientUserId === ctx.userId`.
- Completing `POST /api/v1/security/deliveries/:id/action` with `action: HANDOVER` and `handoverMethod: OTP` verifies the submitted OTP against the stored value and rejects mismatches with `400 INVALID_HANDOVER_OTP`.

### Delivery State Transitions
- `ARRIVED` / `NOTIFIED` -> `APPROVE_HANDOVER`, `HOLD_AT_RECEPTION` (`IN_HOLDING`), `HANDOVER` (`HANDED_OVER`), `REFUSE` (`REFUSED`), or `RETURN` (`RETURNED`).
- All delivery actions record `SecurityAuditEvent` entries.

---

## 2. Service & Contractor Access Control (`ServiceVisit`)

### Pre-Entry Validation Rules
Scheduling a contractor/service team (`PLUMBING`, `ELECTRICAL`, `HVAC`, `INTERNET`, `CLEANING`, `PEST_CONTROL`, `LIFT`, `GENERATOR`, `CONSTRUCTION`, `FACILITY_MAINTENANCE`, `OTHER`) enforces:
1. Valid entry window (`entryWindowEnd > entryWindowStart`).
2. Active vendor validation: if `vendorId` belongs to another tenant (`VEND_NOT_FOUND`) or has `isActive: false` (`403 VENDOR_INACTIVE_OR_SUSPENDED`), creation fails immediately.
3. Scoped work-order linkage: if `workOrderId` is provided, it must belong to the same `tenantId` and `propertyId`.
4. Explicit worker manifest (`workerNames` min 1 item) and `permittedArea`.

### Transition Workflow
- `SCHEDULED` -> `APPROVE` (`APPROVED`) -> `CHECK_IN` (`IN_PROGRESS`, requires `PERMISSIONS.VISITOR_CHECKIN`, verifies time window within +-2 hours tolerance and active vendor status) -> `CHECK_OUT` (`COMPLETED`), or `REJECT` / `CANCEL`.
- Contractor check-ins and check-outs write `SecurityAuditEvent` (`ENTRY_EXIT` / `CONTRACTOR_ACCESS`) with worker roster context.
