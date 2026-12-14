# STEP 10: SaaS Subscription, Billing & Feature Entitlement Architecture

## 1. Zero-Hardcoding Commercial Architecture

All plan pricing, billing intervals (monthly/annual), trial durations, add-ons, and module limits are stored dynamically in PostgreSQL (`subscription_plans`, `plan_features`, `subscription_addons`, `coupons`) and managed through the Super Admin Portal.

### Initial Configurable Plan Tiers
1. **Free Trial** (Time-bound evaluation, e.g., 14/30 days configurable)
2. **Starter** (Small societies / single properties: Core Property, Residents, Visitors, Complaints, Society Billing, Events, Amenities)
3. **Professional** (+ Technical & Preventive Maintenance, Housekeeping, Assets, Workforce Attendance, Vendors, Workplace Management, Basic Finance)
4. **Business** (+ Multi-client Contracts & SLAs, Procurement & Inventory Stores, Full GST Accounting & Cost Centres, Utilities)
5. **Enterprise** (+ Custom Roles, Advanced BI, Multi-BU Portfolio Consolidation, API Webhooks, Priority SLA, AI Intelligence)
6. **Custom / White-Label** (Custom quotas, custom domain, custom branding, dedicated support)

---

## 2. Feature Entitlement Engine (`@facility360/billing`)

On every protected API request and UI shell render, the Entitlement Engine resolves effective entitlements for `tenant_id` in order of precedence:
1. **Tenant-level explicit override** (`feature_entitlements` with active date window — e.g., enterprise custom deal or trial bonus)
2. **Active Add-ons** (`subscription_addons` — e.g., extra 100GB storage, AI Assistant pack, extra properties)
3. **Base Plan Features** (`plan_features` for `organisation_subscriptions.plan_id`)

Cached in Redis (`entitlements:{tenant_id}`) and invalidated immediately on subscription update, upgrade, downgrade, or webhook state change.

### Controlled Dimensions
- **Boolean Modules:** `mod_workplace`, `mod_pm`, `mod_procurement`, `mod_finance_erp`, `mod_ai_assistant`, `mod_white_label`, `mod_api_access`
- **Numeric Quotas (Metered via `usage_records`):** `max_properties`, `max_units`, `max_users`, `max_employees`, `max_storage_gb`, `monthly_sms_quota`, `monthly_whatsapp_quota`, `monthly_ai_queries`

---

## 3. Payment, Razorpay Integration & Subscription Expiry Policy

### Supported Flows
- **B2B SaaS Billing (Facility360 → Organisation):** Monthly/annual subscriptions, proration on upgrade, add-ons, coupons, Indian GST invoice generation (`SAC 998314` / configurable tax rule), Razorpay Subscriptions/Orders.
- **B2B2C / Property Collection (Organisation → Resident/User):** Maintenance dues, event ticket fees, amenity bookings & security deposits via tenant-configured Razorpay Route / Sub-merchant / Gateway credentials.

### Webhook Security & Idempotency
1. Verify `X-Razorpay-Signature` using HMAC-SHA256 against the raw request body.
2. Insert event into `payment_webhooks` keyed by unique `gateway_event_id`. Duplicate deliveries return `200 OK` immediately without reprocessing.
3. Enqueue BullMQ job for invoice issuance, receipt creation, ledger posting, and notification dispatch inside a PostgreSQL transaction.

### Expiry & Suspension Policy (Data Preservation Guarantee)
- **Never delete customer data** when a trial expires or subscription lapses.
- On expiry past grace period, transition subscription to `SUSPENDED_READONLY`:
  - Paid operational mutations (creating new WOs, POs, billing runs, AI queries) are blocked with HTTP `402 Payment Required` / clear renewal banner.
  - Organisation Owner & Finance Admin retain access to billing checkout, invoice downloads, and DPDP data export.
