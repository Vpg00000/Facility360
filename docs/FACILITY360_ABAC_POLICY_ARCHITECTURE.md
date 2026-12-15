# FACILITY360 — ABAC Policy Architecture

**Engine:** `AuthorizationService.evaluateAccess` & `AuthorizationService.checkApprovalAuthority` ([`authorization.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/authorization.service.ts))

---

## 1. Why RBAC + SBAC Is Paired with ABAC

Roles determine actions; scopes determine organisational/property containers; **ABAC** evaluates record-level and context-level attributes before allowing sensitive or self-scoped operations:

| Policy Dimension | Evaluated Attributes | Real Enforcement Examples |
|---|---|---|
| **Record Ownership & Self-Scope** | `userId`, `reportedById`, `hostUserId`, `triggeredById`, `isSelfScopedOnly` | `SearchService` & `AmenitiesService` & `OperationsSecurityService` ensure residents/employees without manager override view only their own complaints, visitor passes, amenity bookings, and SOS events. |
| **Assigned Resource** | `assignedToId`, `isAssignedResourceOnly`, `WORK_ORDER_MANAGE` | `WorkOrdersService` filters list results to `assignedToId = ctx.userId` for technicians/contractors and blocks non-managers from passing `assignedToId` during `PATCH` updates (`403 WO_REASSIGN_DENIED`). |
| **Workflow State** | `WorkOrder.status`, `Invoice.status`, `PurchaseOrder.status`, `OrgStatus` | Work orders enforce transition machines; technicians cannot mark work `COMPLETED`/`CANCELLED` (`403 SUPERVISOR_VERIFY_REQUIRED`). |
| **Monetary Thresholds & Segregation of Duties** | `ApprovalAuthorityRule` (`minAmountInr`, `maxAmountInr`, `preventSelfApproval`, `requiredRoleCode`, `requiredPermission`), `UserRoleAssignment.approvalLimitInr`, `creatorUserId` | `ProcurementService.approvePurchaseOrder`, `FinanceService.issueDraftInvoice`, and `WorkOrdersService.updateWorkOrder` verify SoD and monetary tiers before transitioning records. |
| **Privilege Delegation Boundaries** | Caller's direct permissions vs target role/permission codes, `isSystem`, `ORG_OWNER` status | Non-owner admins can only clone, create custom roles with, or delegate permissions they actively possess directly. |
| **Session & Account Strength** | `User.status === ACTIVE`, `requiresMfa`, `UserSession.revokedAt === null` | Privileged roles flagged `requiresMfa` are blocked from business APIs until MFA enrolment completes unless explicitly disabled in test mode (`MFA_ENFORCE_PRIVILEGED`). |

---

## 2. Authorization Decision Sequence

```mermaid
sequenceDiagram
  participant Client
  participant Guard as JwtAuthGuard + TenantPermissionGuard
  participant Engine as AuthorizationService
  participant Redis as Redis Cache
  participant DB as PostgreSQL (RLS)
  participant Service as Domain Service

  Client->>Guard: Request (Cookie/Bearer + Host)
  Guard->>Engine: resolveEffectiveAuthorization(userId, tenantId)
  Engine->>Redis: GET permctx:userId:tenantId:uVer:tVer
  alt Cache Miss / Redis Degraded
    Engine->>DB: Query active assignments + scopes + active delegations
    DB-->>Engine: Snapshot
  end
  Guard->>Guard: Enforce @RequirePlatformUser & @RequirePermissions
  Guard->>Service: Pass ServerAuthContext
  Service->>Engine: assertPropertyAccess / checkApprovalAuthority(ctx, attrs)
  alt Any RBAC, Scope, Ownership, or SoD check fails
    Engine-->>Client: 403 Forbidden (Fail Closed + AuditLog)
  else All checks pass
    Engine-->>Service: ALLOW
    Service->>DB: Scoped Tenant Query (app.current_tenant_id set)
  end
```
