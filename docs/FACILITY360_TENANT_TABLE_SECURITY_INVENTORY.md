# FACILITY360 — Complete Tenant Table Security Inventory (All 126 Tables)

**Schema Snapshot Source:** Live PostgreSQL 17.12 `pg_class` + `pg_policies` inspection across all **126** public tables (`_prisma_migrations` metadata excluded).  
**Protection Summary:** **124 / 126** tables have both `ENABLE ROW LEVEL SECURITY` (`relrowsecurity = true`) and `FORCE ROW LEVEL SECURITY` (`relforcerowsecurity = true`).

---

## 1. Classification Summary

| Category | Count | Isolation Boundary | RLS Policy Pattern |
|---|---|---|---|
| **A. Global Identity (Unscoped Multi-Org Login)** | 2 | Global user identity (`users`, `user_profiles`) | `NONE` (intentional; protected by app auth/RBAC & redacted DTO projections) |
| **B. Tenant-Owned Domain & Operational Tables** | 104 | Strict `tenant_id` match | `tenant_isolation_policy` |
| **C. Association & Mixed Catalogue Tables** | 4 | `tenant_id` / parent `roles.tenant_id` / nullable host lookup | `roles_tenant_policy`, `role_permissions_*`, `role_assignments_tenant_policy`, `tenant_domains_policy` |
| **D. Organisation Root Table** | 1 | Own organisation `id` match + platform write control | `org_select_policy`, `org_update_policy`, `org_insert_delete_policy`, `org_delete_policy` |
| **E. User-Owned Auth, MFA, Session & Privacy Tables** | 9 | `user_id` (`app.current_user_id`) and/or `tenant_id` | `user_isolation_policy`, `tenant_or_user_isolation_policy`, `otp_user_isolation_policy`, `login_audit_*` |
| **F. Platform-Only Internal Tables** | 2 | `app.rls_bypass = 'true'` only | `platform_only_policy` |
| **G. Read-Only Global SaaS Reference Catalogues** | 4 | Global read (`USING (true)`), platform-only mutations | `ref_read_policy`, `ref_write_policy`, `ref_update_policy`, `ref_delete_policy` |
| **Total** | **126** | **124 RLS + FORCE** / **2 Global Identity** | **145 Active Policies** |

---

## 2. Complete 126-Table Inventory

| Table | Classification | Scope Key | RLS | FORCE | Active Policy / Justification |
|---|---|---|---|---|---|
| `access_scopes` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `account_action_tokens` | Dual Auth Token | `tenant_id` / `user_id` | Yes | Yes | `tenant_or_user_isolation_policy` |
| `ai_insight_logs` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `amenities` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `amenity_bookings` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `announcement_posts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `approval_authority_rules` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `assets` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` (+ checked by WO trigger) |
| `attendance_records` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `audit_logs` | Tenant/Platform Audit | `tenant_id` | Yes | Yes | `tenant_isolation_policy` + `REVOKE UPDATE, DELETE` |
| `buildings` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `business_units` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `clients` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `community_events` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `community_feed_posts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `community_polls` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `community_user_blocks` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `complaint_comments` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `complaints` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` + `trg_f360_complaint_tenant` |
| `consent_records` | User Privacy | `user_id` | Yes | Yes | `user_isolation_policy` |
| `cost_centres` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `credit_debit_notes` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `doc_number_sequences` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `dpdp_privacy_requests` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `employees` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `event_registrations` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `expenses` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `feature_entitlements` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `feed_post_comments` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `feed_post_reactions` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `feed_post_recipients` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `feed_post_reports` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `floors` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `goods_receipts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `housekeeping_logs` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `housekeeping_zones` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `integration_connections` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `integration_logs` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `inventory_items` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `inventory_stores` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `invoice_items` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `invoices` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` + `trg_f360_invoice_tenant` |
| `journal_entries` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `journal_entry_lines` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `login_audit_logs` | Login Forensics | `user_id` | Yes | Yes | `login_audit_select/insert/modify/delete_policy` + `REVOKE UPDATE, DELETE` |
| `maintenance_bills` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `maintenance_receipts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `maintenance_schedules` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `media_attachments` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `meeting_bookings` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `meeting_rooms` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `mfa_challenges` | Dual Auth Token | `tenant_id` / `user_id` | Yes | Yes | `tenant_or_user_isolation_policy` |
| `mfa_recovery_codes` | User Secret | `user_id` | Yes | Yes | `user_isolation_policy` |
| `mobile_sync_receipts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `notification_broadcasts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `notification_category_preferences` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `notification_preferences` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `notifications` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `office_departments` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `office_workstations` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisation_branches` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisation_departments` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisation_invitations` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisation_kyc_documents` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisation_lifecycle_events` | Tenant/Platform Audit | `tenant_id` | Yes | Yes | `tenant_isolation_policy` + `REVOKE UPDATE, DELETE` |
| `organisation_members` | Association (Tenant) | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisation_registration_drafts` | Platform-Only | None | Yes | Yes | `platform_only_policy` |
| `organisation_settings` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisation_subscriptions` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `organisations` | Organisation Root | `id` (`app.current_tenant_id`) | Yes | Yes | `org_select/update/insert_delete/delete_policy` |
| `otp_challenges` | User Auth Challenge | `user_id` | Yes | Yes | `otp_user_isolation_policy` |
| `parking_reservations` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `parking_spaces` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `password_history` | User Security | `user_id` | Yes | Yes | `user_isolation_policy` |
| `patrol_checkpoints` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `patrol_logs` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `payment_webhook_events` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `permission_delegations` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `permissions` | Reference Catalogue | None | Yes | Yes | `ref_read/write/update/delete_policy` |
| `plan_features` | Reference Catalogue | None | Yes | Yes | `ref_read/write/update/delete_policy` |
| `poll_options` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `poll_votes` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `properties` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `property_feed_settings` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `property_occupancies` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` + `trg_f360_occupancy_tenant` |
| `property_portfolios` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `property_sites` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `purchase_order_items` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `purchase_orders` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` + `trg_f360_purchase_order_tenant` |
| `quotation_items` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `quotations` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `role_permissions` | Association (Roles) | Parent `roles.tenant_id` | Yes | Yes | `role_permissions_select/write/update/delete_policy` |
| `roles` | Mixed System + Tenant | `tenant_id` | Yes | Yes | `roles_tenant_policy` |
| `service_categories` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `service_contracts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `shifts` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `sla_policies` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `sos_events` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `stock_balances` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `stock_movements` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `storage_alert_logs` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `subscription_addons` | Reference Catalogue | None | Yes | Yes | `ref_read/write/update/delete_policy` |
| `subscription_payment_transactions` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `subscription_plans` | Reference Catalogue | None | Yes | Yes | `ref_read/write/update/delete_policy` |
| `support_ticket_comments` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `support_tickets` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `system_settings` | Platform-Only | None | Yes | Yes | `platform_only_policy` |
| `tax_rules` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `tenant_domains` | Domain Resolution | `tenant_id` | Yes | Yes | `tenant_domains_policy` |
| `tenant_storage_usage` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `tenant_subscription_addons` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `towers` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `units` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `upload_tokens` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `usage_records` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `user_devices` | User Device | `user_id` | Yes | Yes | `user_isolation_policy` |
| `user_profiles` | **Global Identity** | `user_id` | **No** | **No** | Intentionally unscoped: single user identity shared across multiple org memberships; strictly filtered via API user/tenant membership guards |
| `user_role_assignments` | Association (RBAC) | `tenant_id` | Yes | Yes | `role_assignments_tenant_policy` + `trg_f360_role_assignment_tenant` |
| `user_sessions` | User Session | `user_id` | Yes | Yes | `user_isolation_policy` |
| `users` | **Global Identity** | None (`id`) | **No** | **No** | Intentionally unscoped: single cross-tenant authentication principal (`email`/`phoneNormalized`); password hashes & MFA secrets stripped from public DTOs |
| `utility_meter_readings` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `vendors` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `visitor_invitations` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `work_orders` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` + `trg_f360_work_order_tenant` |
| `workplace_requests` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
| `workspace_bookings` | Tenant-Owned | `tenant_id` | Yes | Yes | `tenant_isolation_policy` |
