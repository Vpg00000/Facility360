# STEP 6: Application Screen Inventory & UI/UX Design System

## 1. FACILITY360 Design System Foundation

- **Brand:** FACILITY360 (`Facility360 Technologies Private Limited`) — *"One Platform. Every Property. Complete Facility Management."*
- **Visual Direction:** Clean Swiss-grid enterprise clarity, high-contrast typography (`Inter` / `Plus Jakarta Sans` + `JetBrains Mono` for codes/invoices/IDs), Slate & Deep Indigo primary palette with Emerald/Amber/Rose semantic status tokens, full Light & Dark mode support.
- **Global Shell Components:** Organisation Switcher, Property/Site Switcher, Global Command Search (`⌘K`), Notification Centre drawer, Locale Switcher (`EN` / `HI`), Help Centre, Accessible Data Tables (sort/filter/export/pagination), Form validation via React Hook Form + Zod, Empty/Loading/Error states.

---

## 2. Experience 1: FACILITY360 Super Admin Portal (`/super-admin/*`)

| Screen ID | Screen Name | Core Functions |
|---|---|---|
| `SA-01` | Super Admin Dashboard | MRR/ARR, tenant counts, platform health, failed jobs, support queue |
| `SA-02` | Organisations Directory | List, search, filter, approve, suspend, inspect metadata |
| `SA-03` | Tenant Onboarding Wizard | Create org, assign plan/trial, create initial Org Owner invite |
| `SA-04` | Organisation Detail & Consented Support | Usage metrics, subscriptions, audited time-bound support session |
| `SA-05` | Plans, Add-ons & Pricing Rules | Configure plan tiers, INR/annual pricing, coupons, trial rules |
| `SA-06` | Feature Entitlement Matrix | Toggle module flags & quotas per plan or tenant override |
| `SA-07` | SaaS Billing & Payment Reconciliation | Invoices, Razorpay webhook events, failed payment retries, refunds |
| `SA-08` | Usage & Quota Telemetry | Active users, properties, S3 storage, API calls vs. plan limits |
| `SA-09` | System Health & Job Monitor | API latency, DB/Redis status, BullMQ queue retries & dead-letter queue |
| `SA-10` | Security & Audit Console | Login anomalies, cross-org audit logs, MFA enforcement status |
| `SA-11` | Global Config, Templates & Releases | Email/SMS/WhatsApp master templates, feature flags, announcements |
| `SA-12` | Platform Support Tickets | Tenant-raised tickets, SLA tracking, resolution notes |

---

## 3. Experience 2: Organisation Admin Portal (`/org-admin/*`)

| Screen ID | Screen Name | Core Functions |
|---|---|---|
| `OA-01` | Organisation Executive Dashboard | Cross-property KPIs, SLA %, P&L, workforce attendance, open WOs |
| `OA-02` | Company Profile & KYC | Legal entity, GSTIN, PAN, branches, business units, logo/white-label |
| `OA-03` | Clients & Contracts | Client accounts, contacts, FM/AMC contracts, renewal alerts, SLA rules |
| `OA-04` | Property Portfolio & Onboarding | Portfolios, properties/sites across residential/commercial/industrial |
| `OA-05` | Workforce & HR Hub | Departments, designations, employee directory, shifts, leave, payroll export |
| `OA-06` | Attendance & Field Operations | Multi-site attendance map/logs, overtime, work order & PM overview |
| `OA-07` | Central Asset & Inventory Hub | Org-wide assets, stores, stock balances, low-stock alerts |
| `OA-08` | Vendors & Procurement | Vendor onboarding, RFQs, quotation comparison, PR/PO approvals, GRNs |
| `OA-09` | Finance, POS & GST Accounting | Chart of accounts, cost centres, GST tax rules, invoices, bills, expenses, P&L |
| `OA-10` | Reports & AI Intelligence | Scheduled exports, GST registers, Ask FACILITY360 assistant |
| `OA-11` | Users, Roles & Custom Permissions | Member invites, custom role builder, property/BU access scopes |
| `OA-12` | Subscription & Billing | Current plan, usage meters, upgrade/add-on checkout, invoices |

---

## 4. Experience 3: Property / Building / Workplace Admin Portal (`/property-admin/*`)

| Screen ID | Screen Name | Core Functions |
|---|---|---|
| `PA-01` | Property Operations Dashboard | Occupancy, visitors today, open complaints, WOs, dues, utilities |
| `PA-02` | Configurable Structure Builder | Sites, buildings, towers/blocks, floors, units/offices/rooms, parking |
| `PA-03` | Occupant & Directory Management | Owners, tenants, residents, office employees, move-in/move-out |
| `PA-04` | Gate & Visitor Operations | Live expected/active visitors, deliveries, staff entry, restricted list |
| `PA-05` | Complaints & Helpdesk Desk | Triage queue, SLA timers, assign technician, verify resolution |
| `PA-06` | Work Orders & Technical Maint. | Job cards, checklists, parts consumed, labour logs, completion photos |
| `PA-07` | Preventive Maintenance & Inspections | PM calendar, asset schedules, inspection rounds, overdue alerts |
| `PA-08` | Housekeeping & Quality | Zone schedules, duty rosters, supervisor inspection scores |
| `PA-09` | Assets, Stores & Utilities | Property assets, QR labels, local store issues, electricity/water/DG meters |
| `PA-10` | Society Billing & POS Counter | Maintenance bill runs, flat-wise/area charges, receipts, waivers, POS |
| `PA-11` | Events, Amenities & Meeting Rooms | Event approvals, ticketing, amenity slot rules, maintenance blackouts |
| `PA-12` | Notices, Polls, Security & Incidents | Announcements, polls, guard patrol routes/logs, SOS & incident log |

---

## 5. Experience 4: Customer / Resident / Office Employee Portal (`/portal/*`)

Adapts dynamically to the user's active property membership (`Residential` vs. `Corporate Office` vs. `Event Organiser`).

| Screen ID | Screen Name | User Types | Core Functions |
|---|---|---|---|
| `CP-01` | Adaptive Personal Dashboard | Resident / Employee | Role-tailored home widgets + quick actions |
| `CP-02` | My Unit / Household / Office | Resident / Employee | Unit details, family invites & permission toggles, domestic staff / team |
| `CP-03` | Visitors & Guest Passes | Resident / Employee | Pre-register guest, share QR pass, real-time arrival approve/deny |
| `CP-04` | Complaints & Service Requests | Resident / Employee | Log issue with photo, track status, confirm resolution, rate service |
| `CP-05` | Maintenance Dues & Receipts | Owner / Tenant | View bills, pay via Razorpay, download GST/society receipts |
| `CP-06` | Workplace Desks, Rooms & Parking | Office Employee | Interactive calendar/floor booking for desks, meeting rooms, parking |
| `CP-07` | Amenities & Clubhouse Booking | Resident / Employee | Availability calendar, slot reservation, online payment, QR pass |
| `CP-08` | Community Events & Ticketing | All Occupants | Discover events, register self/family/guests, pay fees, QR tickets |
| `CP-09` | Event Organiser Studio | Event Organiser | Create event, submit approval, manage guest list, scan QR check-in |
| `CP-10` | Notices, Polls, Directory & Docs | All Occupants | Notices, surveys, opt-in directory, unit/office documents |
| `CP-11` | Emergency & SOS | All Occupants | One-tap SOS alert, emergency contacts, safety instructions |
| `CP-12` | Profile, Multi-Property & Privacy | All Users | Property switcher, language (`EN`/`HI`), notifications, DPDP data export |

---

## 6. Mobile Applications (`apps/mobile/*` — React Native + Expo)

1. **`customer-app`:** Mirrors `CP-01` to `CP-12` with native push notifications, biometric unlock, deep-linked QR visitor/event passes, and camera upload for complaints.
2. **`workforce-app`:** Ultra-simple, low-tap field UX for:
   - **Technicians:** Today's WOs, QR asset scan, step checklist, parts issue, photo proof, offline sync queue.
   - **Housekeeping:** Zone list, one-tap task completion, photo/inspection sign-off.
   - **Guards / Reception:** QR pass scanner, instant gate entry/exit, delivery photo, NFC/QR patrol checkpoints, SOS receiver.
   - **Attendance:** Geo-fenced/QR shift check-in & check-out.
