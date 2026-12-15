# FACILITY360 — Approval Authority Matrix & Segregation of Duties

**Database Model:** `ApprovalAuthorityRule` (`approval_authority_rules`), `UserRoleAssignment.approvalLimitInr`  
**Enforcement Engine:** `AuthorizationService.checkApprovalAuthority` ([`authorization.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/authorization.service.ts))

---

## 1. Configurable Architecture (No Hardcoded Universal Thresholds)

Rather than embedding static monetary thresholds inside controller handlers, each customer organisation configures its own rules in `approval_authority_rules` via `PUT /api/v1/organisations/approval-rules` or the IAM UI (`Approval Authority & ABAC` tab):

- `module`: `PROCUREMENT`, `FINANCE`, `EXPENSE`, `WORK_ORDER`, `EVENT`, `AMENITY`
- `action`: `APPROVE`, `REFUND`, `RELEASE_PAYMENT`, `CLOSE`
- `minAmountInr` & `maxAmountInr` (INR amount bands; `NULL` indicates unlimited ceiling)
- `requiredRoleCode` (optional specific role tier requirement) & `requiredPermission`
- `preventSelfApproval` (`true` by default — enforces Segregation of Duties when `creatorUserId === ctx.userId`)
- `requireSecondApprover` (`true` marks dual sign-off policy)

Additionally, individual `UserRoleAssignment.approvalLimitInr` caps an approver's single-transaction authority even if they hold an approval permission (except `ORG_OWNER`).

---

## 2. Example Approval Workflow (`PROCUREMENT`)

```mermaid
flowchart LR
  Create["PO Created (createdById = User A)"] --> Check{"ApprovalAuthorityRule\nLookup (module=PROCUREMENT, action=APPROVE)"}
  Check -->|Self Approval && preventSelfApproval| DenySoD["403 SEGREGATION_OF_DUTIES_VIOLATION + AuditLog"]
  Check -->|Amount > Tier Ceiling or Exceeds User Limit| DenyLimit["403 APPROVAL_AUTHORITY_DENIED + AuditLog"]
  Check -->|User B Holds Required Role/Permission Within Limit| Allow["Approve PO (approvedById = User B)"]
```

---

## 3. Wired Service Enforcements

| Workflow | Caller Method | Action Checked |
|---|---|---|
| Purchase Order Approval | `ProcurementService.approvePurchaseOrder` | `module: "PROCUREMENT", action: "APPROVE"`, `creatorUserId: po.createdById`, `amountInr: po.totalInr` |
| ERP Invoice Issuance | `FinanceService.issueDraftInvoice` | `module: "FINANCE", action: "APPROVE"`, `creatorUserId: invoice.createdById`, `amountInr: invoice.totalInr` |
| Work Order Verification / Completion | `WorkOrdersService.updateWorkOrder` (`COMPLETED`) | `module: "WORK_ORDER", action: "APPROVE"`, `creatorUserId: wo.assignedToId`, `amountInr: wo.materialCostInr` |
