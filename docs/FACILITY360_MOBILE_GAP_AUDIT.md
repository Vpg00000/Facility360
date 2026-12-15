# FACILITY360 — Mobile Application Gap Audit (`apps/mobile` & `packages/mobile-sdk`)

**Audit Baseline:** Branch `main` (`origin/main`), Commit `294df6d3ab69b4a0fb5d9b6f5692537d5d744bba`  
**Inspected Files:** `apps/mobile/App.tsx`, `apps/mobile/package.json`, `apps/mobile/app.json`, `apps/mobile/src/lib/mobile-api.ts`, `apps/mobile/src/screens/CustomerScreen.tsx`, `apps/mobile/src/screens/WorkforceScreen.tsx`, `packages/mobile-sdk/src/index.ts`, `apps/api/src/modules/mobile/mobile.controller.ts`, `mobile.service.ts`.

---

## 1. Platform & Native Capability Matrix

| Capability | Status | Observed Implementation vs Gap |
|---|---|---|
| **Auth & Biometric Unlock** | **PARTIAL** | `expo-local-authentication` pre-check runs before `POST /auth/login`; **no MFA 6-digit input** (`MFA_REQUIRED` unhandled); refresh token rotation listener added in `294df6d`, **but** access token lives in React `useState` (lost on app restart; not persisted in `SecureStore`), `Logout` never calls `POST /auth/logout` or revokes push tokens. |
| **Multi-Org & Multi-Property Switching** | **PARTIAL** | Property selector pills switch active property when `bootstrap.properties.length > 1`; **no Organisation switcher** (`App.tsx:85` hardcodes `loginRes.organisations[0].id`). |
| **Role-Specific Tab Navigation** | **FRONTEND ONLY** | `resolveMobileExperience(roles)` returns 6 experiences & `tabs: string[]`, **but `App.tsx` renders a single vertical `ScrollView` and completely ignores `tabs`**. |
| **QR / Barcode Camera Scanner** | **NOT STARTED** | `expo-camera` is declared in `apps/mobile/package.json`, **never imported**. Patrol scanning (`WorkforceScreen.tsx:194-200`) is a plain manual `TextInput` defaulting to `F360-PTL-GATE1`. |
| **Push Notifications (FCM/APNs)** | **BACKEND ONLY** | `expo-notifications` is installed in `package.json` **never imported**; `/mobile/devices/register` exists in API with **zero mobile callers** and no live push dispatch worker. |
| **Deep Linking (`facility360://`)** | **FRONTEND ONLY** | `parseDeepLink()` detects `work-orders`, `visitors`, `complaints`, `sos`, **but `App.tsx:45-48` only sets a string banner and does not navigate to any record**. |
| **Offline Sync Queue** | **TESTED (Backend)** / **PARTIAL (Client)** | `OfflineMutationQueue` (`AsyncStorage`) flushes idempotently to `POST /mobile/sync/batch` (`phase7.e2e-spec.ts`); missing automatic NetInfo reconnect background flush, photo attachment offline queueing, conflict UI, and `HOUSEKEEPING_LOG` client emitter. |
| **Dark / Light Theme & Tablet Support** | **PARTIAL** | `app.json` configures `userInterfaceStyle: "automatic"`, yet styles in `App.tsx` & screens hardcode dark `#020617` / `#0f172a` colors with no two-pane tablet responsive layouts. |

---

## 2. Role-by-Role Mobile Screen Audit (13 Target Blueprint Personas)

| Persona | Status | Existing Functionality | Specific Gaps & Bugs |
|---|---|---|---|
| **1. Resident (`RESIDENT` / `FAMILY_MEMBER`)** | **PARTIAL** | Trigger SOS, pre-register visitor invite (`POST /visitors`), view recent passes, raise complaint, view tickets | Complaint submission hardcodes `description: "Submitted via FACILITY360 Mobile App"` (no description field!); no photo upload; no maintenance bills/receipts, amenities, events/QR passes, notices/polls, or community feed (photos/videos/birthdays). |
| **2. Property Owner (`PROPERTY_OWNER`)** | **PARTIAL** | Same as Resident | Missing household member delegated permission controls, move-in/out requests, ownership docs, financial ledger. |
| **3. Tenant (`TENANT`)** | **NOT STARTED** | Falls back to `CUSTOMER_RESIDENT` | No lease summary, rent schedule, or owner/tenant permission separation. |
| **4. Office Employee (`OFFICE_EMPLOYEE`)** | **PARTIAL** | Lists up to 3 workstations & 3 meeting rooms read-only | Zero booking forms for desks, meeting rooms, parking, or pantry/IT office requests; no directory search. |
| **5. Security Guard (`SECURITY_GUARD`)** | **PARTIAL** | Shift attendance check-in (GPS + manual fallback), manual text patrol scan + offline queue | **Missing Visitor Gate Check-In/Out**, walk-in/delivery entry, QR camera scanner, incident photos, handover notes, and real SOS trigger on mobile workforce. |
| **6. Receptionist (`RECEPTIONIST`)** | **NOT STARTED** | Mapped to `GUARD_RECEPTION` in `mobile-sdk` without role def | No visitor approval desk, courier/parcel intake, or call log. |
| **7. Technician (`TECHNICIAN`)** | **BROKEN** | Views assigned WOs + submits proof (`PENDING_VERIFICATION`) | **Bug (`WorkforceScreen.tsx:218`):** `"Submit for Verification"` button renders on all non-completed statuses (including `OPEN`/`ASSIGNED`), which backend rejects (`WORK_ORDER_TRANSITION` requires `IN_PROGRESS`), and there is **no `"Start Work"` button**; fallback hardcodes `completionNotes`; no camera photo evidence upload or asset QR scan. |
| **8. Housekeeping Staff (`HOUSEKEEPING_STAFF`)** | **BROKEN** | Fetches `/housekeeping/zones` count in header (`line 207`) | **Completely unrendered:** zone cards, item-by-item checklist checkboxes, photo upload, and `HOUSEKEEPING_LOG` sync do not exist in UI despite `mobile-sdk` support! |
| **9. Site Supervisor (`SITE_SUPERVISOR`)** | **PARTIAL** | Shares `WorkforceScreen` | Cannot verify (`COMPLETED`) `PENDING_VERIFICATION` work orders or verify HK QA logs from mobile; no team roster/attendance review. |
| **10. Facility / Property Manager (`FACILITY_MANAGER` / `PROPERTY_MANAGER`)** | **NOT STARTED** | No mobile experience mapped | Falls back to `CUSTOMER_RESIDENT` unless `PROPERTY_MANAGER` (not in `resolveMobileExperience` workforce check — treated as `CUSTOMER_RESIDENT`!). |
| **11. Storekeeper (`STOREKEEPER`)** | **NOT STARTED** | Ignored in `resolveMobileExperience` | Treated as `CUSTOMER_RESIDENT`! Missing stock issue, GRN receiving, barcode scan, low-stock alerts. |
| **12. Driver (`DRIVER`)** | **NOT STARTED** | Not in roles or SDK | Missing trip log, fuel/odometer entry, vehicle inspection checklist. |
| **13. Vendor / Contractor (`CONTRACTOR` / `VENDOR`)** | **NOT STARTED** | Not in roles or SDK | Missing assigned work orders, PO acknowledgements, service report upload. |
