# FACILITY360 — Authorization & Security Verification Report

**Test Suite:** [`apps/api/test/prompt04-rbac-abac.e2e-spec.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/test/prompt04-rbac-abac.e2e-spec.ts)  
**Web Routing Tests:** [`apps/web/lib/auth-routing.test.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/lib/auth-routing.test.ts)  
**Regression Suites:** Full 24 API Jest suites (`97/97` passed) + 5 Web Vitest suites (`29/29` passed)

---

## 1. Verified Attack & Access-Bypass Scenarios

| Threat / Attack Scenario | Test Proof & Assertion | Observed Outcome |
|---|---|---|
| **Tenant-to-Platform Privilege Boundary Bypass** | `ORG_OWNER` token sent directly to `GET /api/v1/platform/roles` | **BLOCKED (`403`)** |
| **Platform Auditor Mutation Abuse** | `PLATFORM_AUDITOR` token reads `/platform/audit-logs` (`200`), then attempts `POST /platform/users/:id/suspend` | **BLOCKED (`403 INSUFFICIENT_PERMISSIONS`)** |
| **System Role Tampering (`isSystem: true`)** | `ORG_OWNER` attempts `PATCH /api/v1/organisations/roles/:sysPropMgrId` | **BLOCKED (`403 SYSTEM_ROLE_IMMUTABLE`)** |
| **Privilege Escalation to `ORG_OWNER`** | Non-owner admin holding `ORG_MEMBERS_MANAGE` attempts `POST /organisations/members/:id/roles` with `roleCode: "ORG_OWNER"` | **BLOCKED (`403 ORG_OWNER_ESCALATION_BLOCKED`)** |
| **Non-Owner Granting Unheld Permissions (`FINANCE_REFUND`)** | Non-owner admin attempts `POST /organisations/roles` requesting `FINANCE_REFUND` | **BLOCKED (`403 PRIVILEGE_ESCALATION_BLOCKED`)** |
| **Platform Role Creation Inside Tenant** | Admin attempts `POST /organisations/roles` with `code: "PLATFORM_HACK"` | **BLOCKED (`403 RESERVED_PLATFORM_PREFIX`)** |
| **Cross-Unit Neighbour Search Leakage** | Unit 204 Resident (`RESIDENT`) searches `GET /api/v1/search` for Unit 205's private complaint (`PrivateSafeLeak205`) & Unit 205's visitor (`Guest205Secret`) | **FILTERED (`0` groups returned)** |
| **Unit Scope Assignment Regression Check** | `OccupantsService.createOccupant` on Unit 204 verified via `GET /api/v1/auth/me` `allowedUnitIds` | **ENFORCED (`allowedUnitIds = [unit204.id]`, not `PROPERTY`)** |
| **Department Scope Bypass (`DEPT_HEAD`)** | User scoped to `DEPARTMENT A` creates workstation in `Dept A` (`201`), then tries `Dept B` (`D-B`) | **BLOCKED (`403 DEPARTMENT_ACCESS_DENIED`)** |
| **Technician Work Order Reassignment Tampering** | `TECHNICIAN` updates assigned `WorkOrder` passing `assignedToId: otherUserId` | **BLOCKED (`403 WO_REASSIGN_DENIED`)** |
| **Segregation of Duties (Self-Approval)** | Creator (`proc1`) attempts `POST /procurement/purchase-orders/:id/approve` on own PO when rule `preventSelfApproval=true` | **BLOCKED (`403 SEGREGATION_OF_DUTIES_VIOLATION`)** |
| **Monetary Approval Ceiling Bypass** | Second Procurement Manager (`proc2`) attempts approving ₹25,000 PO above configured ₹10,000 rule (`poSmall` ₹5,000 passes `201`) | **BLOCKED (`403 APPROVAL_AUTHORITY_DENIED`)** |
| **Stale Cache Retention After Role/Delegation Revoke** | `proc2` granted temporary delegation (`FINANCE_INVOICE_APPROVE` -> `delegationCount = 1`); upon `DELETE /delegations/:id` or custom role `DELETE`, next `/auth/me` or `/roles` call checked immediately | **REVOKED IMMEDIATELY (Redis epoch incremented, `0` stale permissions)** |

---

## 2. Search Service Defect Found & Remediated During Testing

During initial execution of `prompt04-rbac-abac.e2e-spec.ts`, Resident 204's search for `"Guest205Secret"` returned Resident 205's visitor name and phone number because `SearchService` included `PERMISSIONS.VISITOR_APPROVE` (granted to residents to approve *their own* gate guests) inside `canSeeAllVisitors`. Removing `PERMISSIONS.VISITOR_APPROVE` from `canSeeAllVisitors` in [`search.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/search/search.service.ts) resolved the leak cleanly and all unit/neighbour assertions passed afterward.
