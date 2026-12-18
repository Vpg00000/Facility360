# FACILITY360 — PROMPT 11 IMPLEMENTATION REPORT (UPDATED)

**Phase:** Master Prompt 11 — Complete Asset Management System, Fixed Asset Register, Equipment Lifecycle, QR/RFID Identification, Warranty, AMC, Depreciation, Asset Movement, Calibration, Inspections, Audits and Disposal  
**Date:** 2026-12-19  
**Overall Status:** IMPLEMENTED & TESTED (RFID/NFC hardware readers & external accounting posting marked `CONFIGURATION_REQUIRED`)

---

## A. Architecture & Database

- **Canonical Asset Register:** Preserved `Asset` (`assets`) and all 20 Phase 11 models in `packages/database/prisma/schema.prisma`.
- **RLS:** All 20 Phase 11 asset tables have `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` verified by `db:verify-rls`.
- **Storage ACL:** Added `case "assets":` in `StorageService.assertCanAttach` (`ops:assets:manage`) and `assertCanViewAttachment` (`ops:assets:read`) with property scope.

## B. Backend Implementation (`AssetsService` + `AssetsExtendedService`)

- **Register & Export:** `GET/POST /assets`, `GET /assets/dashboard`, `GET /assets/export` (excludes `acquisitionCostInr`/`residualValueInr` unless `FINANCE_VIEW` is held), `GET/PATCH /assets/:id`.
- **QR & Identification:** `GET /assets/qr/:qrToken`, `GET /assets/:id/label` (excludes financial fields), `POST /assets/:id/identifiers` (RFID/NFC returns `hardwareStatus: "CONFIGURATION_REQUIRED"`).
- **Lifecycle, Condition, Ownership, Custody:** `POST /assets/:id/lifecycle`, `POST /assets/:id/condition-assessments`, `POST /assets/:id/ownership`, `POST /assets/:id/custody`.
- **Movements:** Single (`POST /assets/:id/movements`) + bulk (`POST /assets/movements/bulk` with partial-failure reporting) + `PATCH /assets/movements/:movementId/status`.
- **Warranty, AMC, Calibration, Insurance:** `POST /assets/:id/warranties`, `POST /assets/:id/warranty-claims`, `PATCH /assets/warranty-claims/:claimId`, `POST /assets/amcs`, `POST /assets/amcs/:amcId/visits`, `POST /assets/:id/calibrations`, `POST /assets/:id/calibrations/:calibrationId/records`, `GET/POST /assets/:id/insurance`.
- **Depreciation, Audits, Replacement, Disposal:** `POST /assets/:id/depreciation` (straight-line / WDV / units), `POST /assets/audits`, `PATCH /assets/audits/:auditId/items/:assetId`, `GET /assets/replacement-proposals`, `POST /assets/:id/replacement-proposals`, `PATCH /assets/replacement-proposals/:proposalId`, `POST /assets/:id/disposals`, `PATCH /assets/disposals/:disposalId/status`.
- **Background Automation:** Added `runAssetExpirySweep` (`facility360-asset-expiry` queue) in `services/background-workers/src/main.ts`.

## C. Web & Mobile Implementation

- **Web Workspace:** Created `apps/web/app/assets/page.tsx` (Dashboard, Register, Detail + Printable Label, Movements, Audits/Warranties/Calibrations, Depreciation & Financials gated by `FINANCE_VIEW`) and linked from `apps/web/app/property-admin/page.tsx`.
- **Mobile QR Scanner:** Updated `apps/mobile/src/screens/WorkforceScreen.tsx` to support `scannerMode: "ASSET"` using `expo-camera` `CameraView` and `GET /assets/qr/:qrToken`.

## D. Test Evidence

| Command | Result | Scope |
|---|---|---|
| `pnpm -r typecheck` | PASS | All 12 workspace projects |
| `pnpm --filter @facility360/web test` | PASS | 5 files, 29/29 tests |
| `pnpm --filter @facility360/api test -- test/prompt11-assets.e2e-spec.ts` | PASS | 1/1 comprehensive E2E workflow (lifecycle, QR, label, RFID boundary, condition, ownership, insurance, replacement, bulk movement partial failure, warranty claim decision, straight-line depreciation math, disposal approval, cross-tenant QR rejection) |
| `pnpm --filter @facility360/web build` | PASS | 22/22 routes built including `/assets` |

## E. External Dependencies

- **RFID/NFC Hardware Readers:** `CONFIGURATION_REQUIRED` (no live hardware reader connected).
- **External Accounting Posting:** `CONFIGURATION_REQUIRED` (depreciation schedules are generated and stored without fabricating unverified GL postings).
