# FACILITY360 — User & Administrator Manuals

**Product:** FACILITY360 — *One Platform. Every Property. Complete Facility Management.*  

---

## 1. Platform Super Admin Guide (`/super-admin`)
Owned by **Facility360 Technologies Private Limited**.
- **Platform Dashboard:** Monitor Total/Active/Trial organisations, Monthly Recurring Revenue (MRR), Collected SaaS Revenue, total properties/users, and open support tickets.
- **Organisations & Billing:** Approve, activate, or suspend customer tenants; upgrade or expire tenant subscriptions (`SUSPENDED_READONLY` locks mutations without deleting customer data).
- **Plans & Entitlements:** Create/update configurable pricing tiers (`POST /platform/plans`) and grant per-tenant `FeatureEntitlement` overrides (`mod_white_label`, `mod_properties`, `max_users`, `mod_ai_assistant`).
- **Support Desk:** Triage cross-tenant tickets and record staff resolution replies.

## 2. Organisation Admin Guide (`/org-admin`)
For FM Companies (e.g., **Universal Venguard Group**), Corporate Real Estate, and Property Management Firms.
- **Properties & Hierarchy:** Register Residential, Commercial, Industrial, Hospitality, or IFM properties using configurable building → floor → unit trees.
- **Clients, Contracts & Vendors:** Maintain client directories, B2B FM retainer contracts, and vendor GSTIN records.
- **Procurement & Multi-Store Inventory:** Draft Purchase Orders → Approve → Receive GRN (atomically increments store stock & logs `GRN_IN`) → Issue spare parts to work orders (`ISSUE_OUT` rejects insufficient balance).
- **Finance, POS & GST ERP:** Generate Standard or POS GST invoices using effective-dated HSN/SAC tax rules (intra-state CGST/SGST vs inter-state IGST), convert quotations, issue Credit/Debit notes against immutable issued invoices, record expenses, and inspect client/property P&L with verified double-entry ledger balance.
- **Subscription & Support:** Track property/user quotas, upgrade plans via Razorpay checkout, purchase add-ons, configure White-Label Branding (when entitled), and submit support tickets.
- **AI, IoT & DPDP:** Query **Ask FACILITY360** (financial insights automatically redacted unless caller holds `FINANCE_VIEW`), inspect smart-meter consumption spikes, manage integration connectors, and export DPDP personal data.

## 3. Property Manager & Workforce Guide (`/property-admin`, `/workforce`)
- **Property Manager:** Manage buildings/units, onboard owners/tenants/employees, oversee complaints → work orders, preventive maintenance schedules, housekeeping QA inspections, society maintenance dues, events, and amenities.
- **Workforce (Technician / Housekeeping / Guard):** Check in with shift geofencing, complete work order & housekeeping checklists, validate QR visitor passes, scan QR patrol checkpoints, and respond to SOS alerts.

## 4. Resident & Office Employee Portal (`/portal`) & Mobile App (`apps/mobile`)
The portal automatically adapts to the signed-in user's occupancy and role:
- **Residential Users:** View apartment dues & pay receipts, invite guests with QR passes, manage household delegated permissions, raise maintenance complaints, RSVP to events, book clubhouses/sports amenities, and trigger SOS.
- **Office Employees:** Book hot-desks and meeting rooms (with concurrency locking), reserve EV/visitor parking, pre-register corporate guests, and raise Pantry/IT/Office facility requests.
- **Mobile Apps:** Shared iOS/Android Expo app supporting biometric sign-in, `facility360://` deep links, camera QR scanning, GPS attendance, and offline queued task syncing.
