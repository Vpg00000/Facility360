# FACILITY360 — Database Architecture & Migration Audit

**Audit Baseline:** Branch `main` (`origin/main`), Commit `294df6d3ab69b4a0fb5d9b6f5692537d5d744bba`  
**Observed Footprint:** `113` Prisma models, `45` enums (`packages/database/prisma/schema.prisma`), `23` migration directories.

---

## 1. Critical Database & Migration Risks (`P0` / `P1`)

### A. Broken Migration Ordering (`20261214224919_department_head`) — `P0`
- `packages/database/prisma/migrations/20261214224919_department_head/migration.sql` sorts chronologically **before** `20261216110000_remediation_stage1_security/migration.sql`, yet executes:
  - `DROP INDEX "dpdp_privacy_requests_tenant_id_status_idx";`
  - `ALTER TABLE "mfa_recovery_codes" ALTER COLUMN "id" DROP DEFAULT;`
  - `ALTER TABLE "notification_broadcasts" ALTER COLUMN "id" DROP DEFAULT;`
  - `ALTER TABLE "notification_category_preferences" ALTER COLUMN "id" DROP DEFAULT;`
  - `ALTER INDEX "notification_category_preferences_tenant_id_user_id_category_ke" RENAME TO ...;`
- Those tables & indexes are created by `20261216110000`. Running `prisma migrate deploy` on a fresh database will fail.

### B. Database Role Bypasses RLS (`rolsuper = true, rolbypassrls = true`) — `P0`
- Live PostgreSQL query on the configured app connection returned:
  `current_user: 'facility360'`, `rolsuper: true`, `rolbypassrls: true`.
- `FORCE ROW LEVEL SECURITY` on tables is **ineffective** while running as `facility360`.
- Required fix: Provision an unprivileged runtime role (`facility360_app` with `NOSUPERUSER NOBYPASSRLS`) via migration/bootstrap SQL and route runtime `DATABASE_URL` through it while keeping migrations on an owner/admin role.

### C. Five `tenant_id` Tables Missing PostgreSQL RLS Policies — `P0`
1. `access_scopes` (nullable `tenant_id`)
2. `audit_logs` (nullable `tenant_id`)
3. `payment_webhook_events` (nullable `tenant_id`)
4. `notification_category_preferences` (**non-null `tenant_id`**, 0 RLS policies)
5. `notification_broadcasts` (**non-null `tenant_id`**, 0 RLS policies)

### D. `Employee.userId` Global `@unique` Prevents Multi-Tenant Employment — `P1`
- `schema.prisma:1378`: `userId String @unique @map("user_id") @db.Uuid`.
- A frontline worker or manager employed by Tenant A cannot be onboarded as an `Employee` in Tenant B (`P2002`). Must be `@@unique([tenantId, userId])`.

### E. Dangerous `onDelete: Cascade` on Statutory / Financial Records — `P1`
- `Invoice`, `InvoiceItem`, `CreditDebitNote`, `Expense`, `JournalEntry`, `JournalEntryLine`, `TaxRule`, `Quotation`, `ServiceContract`, `PurchaseOrder`, `GoodsReceipt`, `SubscriptionPaymentTransaction`, `MaintenanceBill` (`onDelete: Cascade` from `Organisation`, `Property`, AND `Unit`), and `MaintenanceReceipt` allow cascading deletion of immutable tax/ledger records when a parent unit, client, or org is deleted. Should use `Restrict` + soft-deletion/archival policies.

### F. Missing Foreign Keys, Indexes & Soft-Delete Coverage — `P1`/`P2`
- **No `Organisation`/`User` FKs on:** `NotificationPreference`, `NotificationCategoryPreference`, `Notification.userId`, `MobileSyncReceipt.userId`, `AiInsightLog.userId`.
- **Missing `Property` FKs & Indexes on:** `OrganisationInvitation.propertyId`, `Employee.primaryPropertyId`, `NotificationBroadcast.propertyId`, `CommunityFeedPost.{propertyId,buildingId,floorId,linkedEventId,linkedPollId}`, `CommunityUserBlock.propertyId`.
- **Missing `SubscriptionPlan` FK & Index on:** `SubscriptionPaymentTransaction.planId`.
- **Missing `DpdpPrivacyRequest` Index:** `@@index([tenantId, status])` dropped in `20261214224919`.
- **Soft-Delete Coverage:** Only `10` of `113` models have `deletedAt`; `Employee`, `Vendor`, `Asset`, `Complaint`, `WorkOrder`, `ServiceContract`, `Amenity`, and `CommunityEvent` perform hard deletes or lack uniform soft-deletion.

### G. Structural Overlaps & Unused DB Objects — `P2`
- **`Employee.department` string (`VarChar(80)`)** is disconnected from **`OfficeDepartment`**.
- **`PropertySite` & `Tower`** have schema tables with zero API/UI consumers.
- **`MaintenanceBill`** & **`Invoice`** are parallel billing systems (`MaintenanceBill` does not post double-entry `JournalEntry` lines or use `TaxRule`).
- **`AnnouncementPost`** & **`CommunityFeedPost` (`SYSTEM_NOTICE`)** duplicate announcements.
- SQL function `next_doc_number` (`/` separator, calendar year) in `20261215000000` is unused; `nextDocumentNumber()` in TS uses `-2526-` Indian FY format.
- No PostgreSQL `EXCLUDE USING gist` overlap constraints exist on `meeting_bookings` or `amenity_bookings` (relies purely on application-level `FOR UPDATE` locking).

---

## 2. Missing Database Schemas Required by the Master Product Blueprint

| Domain | Required New Tables / Alterations |
|---|---|
| **Cross-Org UVG Delegation (Part 9)** | `ServiceProviderRelationship`, `ServiceProviderContractScope`, `CrossTenantAccessGrant`, `ClientProviderInvitation` |
| **Tenant Domains & Routing (Part 10)** | `TenantDomain` (`domain`, `domainType: SUBDOMAIN \| CUSTOM`, `verificationToken`, `verifiedAt`, `sslStatus`, `isPrimary`), Reserved slug guard |
| **Auth Lifecycle & Onboarding (Part 5)** | `PasswordResetToken`, `EmailVerificationToken`, `PhoneOtpChallenge`, `User.emailVerifiedAt`, `User.phoneVerifiedAt` |
| **RBAC Scopes & Approval Limits (Part 15)** | `ApprovalPolicy` (`entityType`, `roleId`, `maxAmountInr`, `requiresDualApproval`), `ApprovalStepRecord`, fix `Employee` to `@@unique([tenantId, userId])` |
| **Warehouse & Industrial WMS (Part 4.3, 13.3)** | `WarehouseZone`, `WarehouseAisle`, `WarehouseRack`, `WarehouseBin`, `WarehouseDock`, `YardSlot`, `InventoryBatchLot`, `InventorySerial`, `ThreePlClientAllocation`, `PutawayTask`, `PickList`, `PackOrder`, `DispatchManifest`, `CycleCountSession`, `CycleCountLine` |
| **House / Private Estate Pack (Part 4.5, 13.5)** | `HouseholdRoom`, `HouseholdAppliance` (brand, model, warrantyExpiry, serviceDueAt), `DomesticStaffProfile`, `DomesticStaffSchedule`, `HouseholdExpenseEntry` |
| **Lease, Rental & Move NOC (Part 12.2–12.3)** | `PropertyListing`, `LeaseAgreement`, `LeaseRentSchedule`, `SecurityDepositLedger`, `MoveRequest`, `MoveInspectionChecklist`, `MoveNocCertificate` |
| **HR, Workforce, Fleet & Insurance (Part 12.14–12.17)** | `LeaveType`, `LeaveRequest`, `OvertimeRequest`, `DutyRosterEntry`, `StaffTrainingRecord`, `UniformEquipmentIssue`, `FleetVehicle`, `FleetTripLog`, `FleetFuelLog`, `InsurancePolicy`, `InsuranceClaim`, `DisciplinaryRecord` |
| **Procurement, Finance & Billing Completeness** | `PurchaseRequest`, `PurchaseRequestItem`, `RequestForQuotation`, `VendorQuotation`, `VendorInvoice`, `StockTransfer`, `StockAudit`, `BankAccount`, `BankReconciliationLine`, `FinancialPeriod`, `SocietyBillingRule`, `WaiverAdjustment` |
| **Society Governance, Mailroom & Ops** | `CommitteeMeeting`, `CommitteeResolution`, `ElectionEvent`, `ElectionCandidate`, `ElectionVote`, `CourierParcel`, `LostAndFoundItem`, `VisitorBlacklistEntry`, `ShiftHandoverLog`, `IncidentReport`, `DocumentRecord`, `DocumentVersion` |
| **Platform Monitoring & Export Jobs** | `NotificationTemplate`, `PlatformAnnouncement`, `FeatureFlagOverride`, `SupportImpersonationSession`, `BackgroundJobLog`, `ExportJob`, `Coupon`, `BillingAdjustment` |
