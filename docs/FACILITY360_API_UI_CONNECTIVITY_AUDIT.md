# FACILITY360 — API-to-UI & Mobile Connectivity Audit

**Audit Baseline:** Branch `main` (`origin/main`), Commit `294df6d3ab69b4a0fb5d9b6f5692537d5d744bba`  
**Observed Footprint:** `29` NestJS Controllers (`221` HTTP endpoints), `10` Next.js App Router pages, `16` Web components, `2` Expo Mobile screens.

---

## 1. Complete Controller -> Frontend Connectivity Matrix

| Controller (`apps/api/src`) | Routes | Consumed by Web / Mobile | `BACKEND ONLY` Routes (No UI Consumer) | Known UI Connectivity Bugs |
|---|---|---|---|---|
| `HealthController` (`/health`) | 1 (`GET /`) | Web `/` (`page.tsx`) | None | None |
| `AuthController` (`/auth`) | 10 | `/login`, `/register`, `/accept-invite`, `/settings`, `api.ts` (`refresh`), `mobile/App.tsx` | None (all 10 endpoints have consumers) | Mobile `/login` has no MFA input; Web `PortalShell` `logout()` ignores errors; no Forgot Password / Reset / Email verify / Active Sessions endpoints exist |
| `PlatformController` (`/platform`) | 11 | `/super-admin` (10 routes) | `GET /platform/addons` | `super-admin` hardcodes `"Resolved by Facility360 Platform Engineering."`, plan form hides `billingCycle` `<select>` & non-bool features |
| `OrganisationsController` (`/organisations`) | 7 | `/org-admin` (all 7 routes; `POST /roles` added `294df6d`) | None | Missing member suspend/edit/delete, role delete, GSTIN edit, KYC upload, and service-category CRUD |
| `PropertiesController` (`/properties`) | 9 | `/org-admin`, `/property-admin`, `/workforce`, `/settings` | None (`GET /properties/:id` used in `property-admin`) | `org-admin` tree forms lack `try/catch` (unhandled rejections); `PropertySite` & `Tower` have no endpoints |
| `OccupantsController` (`/occupants`) | 4 | `/property-admin`, `/portal` | None | `createOccupant` generates inaccessible random password; no move-out / edit / vehicle CRUD |
| `VisitorsController` (`/visitors`) | 5 | `/property-admin`, `/portal`, `mobile/CustomerScreen` | None | Gate check-in/out missing from `/workforce` & Mobile Guard screen; no deny/cancel button in UI |
| `ComplaintsController` (`/complaints`) | 4 | `/property-admin`, `/portal`, `mobile/CustomerScreen` | `POST /complaints/:id/comments` | Comments backend exists with zero UI; `property-admin` resolution & `portal` CSAT/reopen use `window.prompt`; `mobile/CustomerScreen` hardcodes complaint description |
| `CommunityController` (`/community`) | 12 | `/property-admin` (`CommunityManager`), `/portal` | `DELETE /community/events/:id/register`, `POST /community/events/check-in/:qrToken` | `CommunityManager` cannot submit `DRAFT` events for approval; Polls UI has no multi-choice option; Event Organisers lack studio in `/portal` |
| `FeedController` (`/community/feed`) | 19 | `CommunityFeed.tsx`, `FeedModerationPanel.tsx`, `/settings` | `POST/DELETE /community/feed/blocks`, `DELETE /community/feed/comments/:commentId`, `GET /community/feed/:postId` | `CommunityFeed` hides Block User & Comment Delete UI; `FEED_VIDEO` S3 upload untested live against CORS |
| `AmenitiesController` (`/amenities`) | 6 | `/property-admin`, `/portal` | `POST /amenities/bookings/:id/cancel` | `/portal` has no Cancel booking button; `/property-admin` has no Approve/Check-in booking buttons; manual `window.prompt` payment ref |
| `SocietyBillingController` (`/society-billing`) | 3 | `/property-admin`, `/portal` | None | Fake/unverified `UPI-${Date.now()}` & `REF-${Date.now()}` payloads; no Razorpay checkout or recurring bill generator |
| `AssetsController` (`/assets`) | 3 | `/property-admin`, `/workforce` | None | Hardcoded `"F360-AST-HVAC01"` default in `/workforce`; no camera QR scanner or mobile asset lookup |
| `WorkOrdersController` (`/work-orders`) | 6 | `/property-admin`, `/workforce`, `mobile/WorkforceScreen` | `POST /work-orders/pm/schedules` | **`WorkforceScreen` missing Start button on `OPEN/ASSIGNED` WOs (broken submit)**; web uses `window.prompt`; PM schedule creator is `BACKEND ONLY` |
| `HousekeepingController` (`/housekeeping`) | 4 | `/property-admin`, `/workforce` | `POST /housekeeping/zones` | Web `workforce` checks all checklist items in 1 click; **Mobile `WorkforceScreen` hides zones & checklists completely** |
| `WorkforceController` (`/workforce`) | 7 | `/property-admin`, `/workforce`, `mobile/WorkforceScreen` | `POST /workforce/employees`, `POST /workforce/shifts` | `/property-admin` Workforce tab doesn't fetch/display `shifts` and cannot onboard employees or shifts; `/workforce` hardcodes `properties[0]` |
| `OperationsSecurityController` (`/operations-security`) | 8 | `/property-admin`, `/workforce`, `mobile/*` | `GET/POST /operations-security/sla`, `GET/POST /operations-security/patrols/checkpoints`, `POST /operations-security/sos` (missing on Web!) | **`/portal` `"Emergency SOS Ready"` badge has no click handler**; `/property-admin` SLA/Patrol tab omits SLAs & Checkpoints completely! |
| `WorkplaceController` (`/workplace`) | 19 | `/portal` (`DepartmentsPanel` + Office nav), `mobile/CustomerScreen` | `POST /workplace/workstations`, `POST /workplace/meeting-rooms` | Mobile `CustomerScreen` renders desks/rooms read-only with no booking forms; no cancel reservation endpoints/UI |
| `ProcurementController` (`/procurement`) | 15 | `OrgErpTabs.tsx` | `POST /procurement/stores`, `POST /procurement/items`, `GET /procurement/stock-movements` | Missing Stores/Items creation & Stock Movement history UI; `STOREKEEPER` misrouted to `/workforce` |
| `FinanceController` (`/finance`) | 18 | `OrgErpTabs.tsx` | `POST /finance/tax-rules`, `POST /finance/cost-centres`, `POST /finance/quotations`, `POST /finance/invoices/:id/issue`, `PATCH /finance/invoices/:id`, `DELETE /finance/invoices/:id` | **Wrong cost centre column (`costCentres[0]?.code`) in Expenses table**; missing forms for Tax Rules, Cost Centres, Quotations, Draft/Void invoices |
| `SubscriptionsController` (`/subscriptions`) | 9 | `OrgSubscriptionTab.tsx` | `DELETE /subscriptions/addons/:code`, `POST /subscriptions/usage-snapshot` (plus webhook) | Transactions list returned in `/subscriptions/current` is never rendered; checkout uses dev preview signature only |
| `SupportController` (`/support`) | 3 | `OrgSubscriptionTab.tsx` | `POST /support/tickets/:id/comments` | Users cannot reply to their open support tickets |
| `MobileController` (`/mobile`) | 4 | `mobile/App.tsx`, `mobile/WorkforceScreen` | `GET /mobile/devices`, `POST /mobile/devices/register` | Push token registration & `expo-camera` QR scanning unused; `App.tsx` ignores `bootstrap.tabs` and deep-link navigation |
| `EnterpriseController` (`/enterprise`) | 13 | `OrgIntelligenceTab.tsx`, `DpdpAdminPanel.tsx` | `POST /enterprise/dpdp/requests/:id/{approve,reject,execute}`, `POST /enterprise/platform/dpdp/anonymise-user/:userId` | **`DpdpAdminPanel` skips 2-person approval workflow & misleads admin**; Integrations always report `CONNECTED` without live probe |
| `NotificationsController` (`/notifications`) | 8 | `PortalShell.tsx`, `/settings` | `POST /notifications/send` | `/settings` category matrix sticks on loading if API errors (`.catch(() => undefined)`) |
| `StorageController` (`/storage`) | 6 | `MediaPicker.tsx`, `MediaGallery.tsx`, `CommunityFeed.tsx` | `GET /storage/usage`, `GET /storage/usage/reconcile` | No Storage Quota meter widget in `/org-admin` / `/super-admin` |
| `SearchController` (`/search`) | 1 | `SearchDialog.tsx` (`⌘K`) | None | Missing search result routes in `hrefFor` for contracts, POs, feed posts, users |
| `TasksController` (`/tasks`) | 2 | `TaskCentre.tsx` | None | Uses `Promise.allSettled` properly; missing direct quick-action buttons |
| `RealtimeController` (`/realtime`) | 1 | None (Socket gateway checks room token if passed) | `POST /realtime/room-token` | Web `PortalShell.tsx` connects to Socket.IO on user room only and **never calls `/realtime/room-token` or subscribes to property rooms** |

---

## 2. Silent Error Swallowing Inventory (`.catch(() => [] | null | undefined)`)

Over **45 API calls** across the frontend silently convert `403`, `404`, `500`, and network failures into empty data (`[]`/`null`):
- `apps/web/app/property-admin/page.tsx:133-147` (15 endpoints)
- `apps/web/app/portal/page.tsx:173-188` (16 endpoints; `workplace/*` gated cleanly on `294df6d`, but community/visitor/complaint/amenity errors still hidden)
- `apps/web/app/workforce/page.tsx:62-66` (5 endpoints)
- `apps/web/app/org-admin/page.tsx:233-237` (5 endpoints)
- `apps/web/components/OrgErpTabs.tsx:260-275` (`safe()` wrapper across 13 endpoints)
- `apps/web/components/OrgSubscriptionTab.tsx:125-130` (3 endpoints)
- `apps/web/components/OrgIntelligenceTab.tsx:105-107` (3 endpoints)
- `apps/web/components/DpdpAdminPanel.tsx:53-54` (2 endpoints)
- `apps/web/app/super-admin/page.tsx:129` (1 endpoint), `settings/page.tsx:99,103,557`, `DepartmentsPanel.tsx:70,90`
- `apps/mobile/src/screens/CustomerScreen.tsx:37,41,51,55` & `WorkforceScreen.tsx:38,42`

---

## 3. UI-Only / Disconnected Controls Summary

1. `apps/web/app/portal/page.tsx:290`: Static badge `"Emergency SOS Ready"` — non-clickable, no SOS API call.
2. `apps/web/app/org-admin/page.tsx:483`: `"Set organisation GSTIN"` link points to `"dashboard"` — no GSTIN edit form exists.
3. `apps/web/components/OrgSubscriptionTab.tsx`: White-label `brandingJson` saves to DB, but `PortalShell` & `globals.css` ignore all branding values at runtime (`FRONTEND ONLY` / partial).
4. `apps/web/app/super-admin/page.tsx:481-493`: `planForm.billingCycle` exists in state without a UI `<select>`.
5. `apps/mobile/App.tsx`: `bootstrap.tabs` and `deepLinkNotice` render display text only without switching tabs or opening records.
6. `apps/web/next.config.ts`: `Permissions-Policy` updated in `294df6d` to `geolocation=(self)` (previously blocked browser GPS).
