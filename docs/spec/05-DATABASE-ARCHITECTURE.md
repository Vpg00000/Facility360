# STEP 5: Database Architecture, Schema & ER Diagram

## 1. Mandatory Database Engineering Rules

1. **Primary Keys:** UUIDv7 / UUIDv4 (`uuid`) on all tables.
2. **Tenant Isolation:** Every tenant-owned record carries `tenant_id` (`organisation_id`) as a non-nullable foreign key, indexed first in composite indexes `(tenant_id, ...)`.
3. **PostgreSQL Row Level Security (RLS):** Enabled on all tenant-scoped tables using session context `SET LOCAL app.current_tenant_id = '<uuid>'` inside Prisma `$transaction` wrappers. Platform admin bypasses RLS only through explicitly audited support sessions.
4. **Audit & Soft Deletion:** Standard columns `created_at`, `updated_at`, `created_by`, `updated_by`, and `deleted_at` (for recoverable business entities). Financial ledger, issued invoices, and `audit_logs` are **append-only / immutable**.
5. **Financial Precision:** `NUMERIC(14,2)` (or integer paise) for money; `NUMERIC(8,4)` for tax rates and quantities. Never floating-point `FLOAT`.
6. **Tax & Invoice Immutability:** Issued invoices store frozen `tax_rate`, `hsn_sac_code`, `cgst_amount`, `sgst_amount`, `igst_amount` snapshots. Corrections happen exclusively via `credit_notes` / `debit_notes`.

---

## 2. Core Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    ORGANISATIONS ||--o{ ORGANISATION_MEMBERS : has
    USERS ||--o{ ORGANISATION_MEMBERS : belongs_to
    ORGANISATIONS ||--o{ ORGANISATION_SUBSCRIPTIONS : subscribes
    SUBSCRIPTION_PLANS ||--o{ ORGANISATION_SUBSCRIPTIONS : defines
    SUBSCRIPTION_PLANS ||--o{ PLAN_FEATURES : includes

    ORGANISATIONS ||--o{ CLIENTS : manages
    CLIENTS ||--o{ PROPERTIES : owns_or_contracts
    ORGANISATIONS ||--o{ PROPERTIES : operates
    PROPERTIES ||--o{ BUILDINGS : contains
    BUILDINGS ||--o{ FLOORS : contains
    FLOORS ||--o{ UNITS : contains
    UNITS ||--o{ PROPERTY_OCCUPANCIES : occupied_by
    USERS ||--o{ PROPERTY_OCCUPANCIES : occupies

    PROPERTIES ||--o{ COMPLAINTS : receives
    COMPLAINTS ||--o{ WORK_ORDERS : generates
    ASSETS ||--o{ WORK_ORDERS : targets
    MAINTENANCE_SCHEDULES ||--o{ WORK_ORDERS : triggers
    EMPLOYEES ||--o{ WORK_ORDER_ASSIGNMENTS : assigned_to
    WORK_ORDERS ||--o{ WORK_ORDER_ASSIGNMENTS : has

    PROPERTIES ||--o{ EVENTS : hosts
    EVENTS ||--o{ EVENT_REGISTRATIONS : accepts
    PROPERTIES ||--o{ AMENITIES : offers
    AMENITIES ||--o{ AMENITY_BOOKINGS : reserves
    PROPERTIES ||--o{ VISITOR_INVITATIONS : expects
    VISITOR_INVITATIONS ||--o{ VISITOR_ENTRIES : logs

    VENDORS ||--o{ PURCHASE_ORDERS : fulfills
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : delivers
    INVOICES ||--o{ INVOICE_ITEMS : contains
    INVOICES ||--o{ PAYMENT_ALLOCATIONS : settled_by
    RECEIPTS ||--o{ PAYMENT_ALLOCATIONS : allocates
```

---

## 3. Complete Normalized Relational Schema (13 Domain Groups)

### 9.1 Identity & Access (`iam`)
- `users` (`id`, `email`, `phone`, `password_hash`, `mfa_enabled`, `mfa_secret_enc`, `status`, `last_login_at`)
- `user_profiles` (`id`, `user_id`, `full_name`, `avatar_key`, `preferred_locale`, `timezone`, `dob`)
- `user_contacts` (`id`, `user_id`, `type`, `value`, `is_verified`, `is_primary`)
- `user_sessions` (`id`, `user_id`, `refresh_token_hash`, `device_id`, `ip_address`, `expires_at`, `revoked_at`)
- `user_devices` (`id`, `user_id`, `device_fingerprint`, `platform`, `push_token`, `biometric_enabled`, `last_seen_at`)
- `organisations` (`id`, `name`, `slug`, `legal_name`, `gstin`, `pan`, `org_type`, `status`, `hierarchy_config_json`, `branding_json`)
- `organisation_members` (`id`, `tenant_id`, `user_id`, `member_type`, `status`, `joined_at`)
- `organisation_invitations` (`id`, `tenant_id`, `email`, `phone`, `role_id`, `scope_json`, `token_hash`, `expires_at`, `accepted_at`)
- `roles` (`id`, `tenant_id` nullable for platform roles, `code`, `name`, `tier`, `is_system`)
- `permissions` (`id`, `code`, `domain`, `resource`, `action`, `description`)
- `role_permissions` (`id`, `role_id`, `permission_id`)
- `user_role_assignments` (`id`, `tenant_id`, `user_id`, `role_id`, `assigned_by`)
- `access_scopes` (`id`, `tenant_id`, `assignment_id`, `scope_type`, `scope_entity_id`)
- `login_audit_logs`, `authentication_events` (immutable telemetry)

### 9.2 SaaS & Billing (`saas`)
- `subscription_plans` (`id`, `code`, `name`, `billing_cycle`, `base_price`, `currency`, `is_active`, `is_public`)
- `plan_features` (`id`, `plan_id`, `feature_key`, `is_enabled`, `limit_value`, `metadata_json`)
- `feature_entitlements` (`id`, `tenant_id`, `feature_key`, `source`, `is_enabled`, `limit_value`, `effective_from`, `effective_to`)
- `organisation_subscriptions` (`id`, `tenant_id`, `plan_id`, `status`, `current_period_start`, `current_period_end`, `cancel_at_period_end`, `gateway_sub_id`)
- `subscription_addons` (`id`, `subscription_id`, `addon_code`, `quantity`, `unit_price`)
- `subscription_invoices`, `payment_transactions`, `payment_webhooks` (with `idempotency_key` & `gateway_event_id` unique)
- `usage_records`, `usage_limits`, `trials`, `coupons`, `billing_adjustments`

### 9.3 Property Hierarchy (`prop`)
- `property_types` (`id`, `code`, `name`, `default_hierarchy_schema_json`)
- `property_portfolios` (`id`, `tenant_id`, `name`, `manager_id`)
- `clients` (`id`, `tenant_id`, `name`, `gstin`, `billing_address_json`, `status`)
- `client_contacts` (`id`, `tenant_id`, `client_id`, `name`, `email`, `phone`, `is_primary`)
- `properties` (`id`, `tenant_id`, `portfolio_id`, `client_id`, `property_type_id`, `name`, `code`, `address_json`, `geo_lat`, `geo_lng`, `timezone`)
- `property_sites` (`id`, `tenant_id`, `property_id`, `name`, `code`)
- `buildings` (`id`, `tenant_id`, `property_id`, `site_id`, `name`, `code`, `total_floors`)
- `towers`, `blocks`, `floors` (`id`, `tenant_id`, `building_id`, `tower_id`, `block_id`, `floor_number`, `label`)
- `units` (`id`, `tenant_id`, `floor_id`, `unit_number`, `unit_type`, `area_sqft`, `occupancy_status`, `billing_profile_json`)
- `rooms`, `parking_spaces` (`id`, `tenant_id`, `property_id`, `unit_id`, `slot_code`, `slot_type`, `ev_enabled`)
- `property_documents`, `property_occupancies`, `ownership_records`, `tenancy_records`

### 9.4 Resident & Workplace (`occ`)
- `occupants`, `residents`, `household_members` (`delegated_permissions_json`)
- `employee_directory_entries`, `office_departments`, `office_locations`
- `office_workstations` (`id`, `tenant_id`, `floor_id`, `desk_code`, `is_hot_desk`, `amenities_json`)
- `workspace_bookings` (`id`, `tenant_id`, `workstation_id`, `user_id`, `booking_date`, `slot_start`, `slot_end`, `status`)
- `meeting_rooms`, `meeting_bookings` (with exclusion constraint preventing overlap)
- `employee_property_memberships`, `move_in_records`, `move_out_records`

### 9.5 Operations & Maintenance (`ops`)
- `service_categories` (`id`, `tenant_id`, `parent_id`, `name`, `code`, `is_active`)
- `complaints` (`id`, `tenant_id`, `property_id`, `unit_id`, `category_id`, `ticket_number`, `priority`, `status`, `sla_due_at`, `reported_by`)
- `complaint_comments`
- `work_orders` (`id`, `tenant_id`, `property_id`, `complaint_id`, `asset_id`, `schedule_id`, `wo_number`, `type`, `priority`, `status`, `estimated_cost`, `actual_cost`)
- `work_order_assignments`, `work_order_status_history`, `work_order_checklists`, `work_order_evidence`
- `maintenance_schedules`, `maintenance_tasks`
- `inspections`, `inspection_items`
- `sla_policies`, `sla_instances`, `escalation_rules`

### 9.6 Workforce & HR (`hr`)
- `employees`, `employee_documents`, `departments`, `designations`
- `shifts`, `shift_assignments`
- `attendance_records` (`id`, `tenant_id`, `employee_id`, `shift_id`, `property_id`, `check_in_at`, `check_out_at`, `geo_lat`, `geo_lng`, `verification_method`, `status`)
- `attendance_locations`, `leave_requests`, `overtime_records`, `workforce_tasks`, `task_checklists`, `performance_records`

### 9.7 Asset & Inventory (`inv`)
- `asset_categories`, `assets` (`qr_code_token`, `serial_number`, `condition`, `purchase_cost`, `depreciation_method`), `asset_locations`, `asset_history`, `asset_warranties`, `asset_amc_contracts`, `asset_maintenance_records`
- `inventory_categories`, `inventory_items` (`sku`, `hsn_code`, `uom`, `reorder_level`)
- `warehouses`, `stores`
- `stock_balances` (`tenant_id`, `store_id`, `item_id`, `qty_on_hand`, `avg_unit_cost` — unique `(store_id, item_id)`)
- `stock_movements`, `material_requests`, `material_issues`, `material_returns`

### 9.8 Vendor & Procurement (`proc`)
- `vendors` (`gstin`, `pan`, `bank_details_enc`, `rating`), `vendor_contacts`, `vendor_documents`, `vendor_evaluations`
- `purchase_requests`, `purchase_request_items`
- `purchase_orders`, `purchase_order_items`
- `goods_receipts`, `vendor_invoices`, `procurement_approvals`

### 9.9 Finance & GST Accounting (`fin`)
- `chart_of_accounts`, `cost_centres`, `financial_periods` (`is_closed`)
- `tax_rules` & `tax_rates` (effective-dated Indian GST: CGST, SGST, IGST, Cess by HSN/SAC)
- `quotations`, `sales_orders`, `pos_sessions` (commerce & service sales)
- `invoices` (`invoice_number`, `status`, `is_immutable`, `subtotal`, `tax_total`, `grand_total`, `supply_type`)
- `invoice_items` (`hsn_sac_code`, `tax_rate_snapshot`, `cgst`, `sgst`, `igst`)
- `receipts`, `payment_allocations`
- `expenses`, `expense_categories`, `budgets`
- `journal_entries`, `journal_entry_lines` (balanced `SUM(debit) = SUM(credit)` constraint)
- `tax_records`, `bank_accounts`, `bank_reconciliation_records`, `credit_notes`, `debit_notes`

### 9.10 Events & Amenities (`comm`)
- `events`, `event_categories`, `event_locations`, `event_organisers`, `event_approvals`
- `event_registrations`, `event_guests`, `event_tickets` (`qr_token`), `event_checkins`, `event_expenses`, `event_feedback`
- `amenities`, `amenity_rules`, `amenity_slots`
- `amenity_bookings` (protected by PostgreSQL `EXCLUDE USING gist` / transactional row locks to prevent double booking)
- `amenity_booking_payments`, `amenity_blocked_periods`

### 9.11 Visitor & Security (`sec`)
- `visitors`, `visitor_invitations`, `visitor_passes` (`qr_token`, `valid_from`, `valid_to`), `visitor_entries`, `visitor_exits`, `visitor_vehicles`
- `delivery_records`, `staff_entry_records`
- `patrol_routes`, `patrol_checkpoints`, `patrol_logs`
- `incidents`, `emergency_alerts`, `sos_events`

### 9.12 Communication (`notif`)
- `notifications`, `notification_templates`, `notification_preferences`
- `announcement_posts`, `announcement_targets`
- `message_threads`, `message_recipients`
- `email_logs`, `sms_logs`, `push_notification_logs`, `webhook_events`

### 9.13 Platform, Documents & Audit (`sys`)
- `audit_logs` (immutable actor, action, entity, before/after diff hash, IP, timestamp)
- `system_settings`, `organisation_settings`, `property_settings`
- `integration_connections`, `integration_logs`, `background_job_logs`
- `file_attachments` (`s3_key`, `checksum_sha256`, `scan_status`), `document_versions`
- `data_import_jobs`, `export_jobs`, `support_tickets`, `feature_flags`
