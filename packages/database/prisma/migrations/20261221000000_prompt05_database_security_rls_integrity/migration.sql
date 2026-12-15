-- Master Prompt 05: Complete PostgreSQL RLS Coverage, User Context Isolation,
-- Cross-Tenant Relationship Triggers & Function Search-Path Hardening

-- 1. Harden existing function search_path against object-shadowing attacks
ALTER FUNCTION "next_doc_number"(UUID, TEXT) SET search_path = pg_catalog, public;

-- 2. RLS on auth & action token tables with nullable tenant_id
DO $$
DECLARE
  tbl text;
  dual_tables text[] := ARRAY['account_action_tokens', 'mfa_challenges'];
BEGIN
  FOREACH tbl IN ARRAY dual_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_or_user_isolation_policy ON %I USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))
        OR (tenant_id IS NULL AND user_id::text = NULLIF(current_setting(''app.current_user_id'', true), ''''))
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))
        OR (tenant_id IS NULL AND user_id::text = NULLIF(current_setting(''app.current_user_id'', true), ''''))
      )',
      tbl
    );
  END LOOP;
END $$;

-- 3. RLS on user-owned authentication & privacy tables
DO $$
DECLARE
  tbl text;
  user_tables text[] := ARRAY[
    'user_sessions',
    'user_devices',
    'mfa_recovery_codes',
    'password_history',
    'consent_records'
  ];
BEGIN
  FOREACH tbl IN ARRAY user_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY user_isolation_policy ON %I USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR user_id::text = NULLIF(current_setting(''app.current_user_id'', true), '''')
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR user_id::text = NULLIF(current_setting(''app.current_user_id'', true), '''')
      )',
      tbl
    );
  END LOOP;
END $$;

ALTER TABLE "otp_challenges" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "otp_challenges" FORCE ROW LEVEL SECURITY;
CREATE POLICY otp_user_isolation_policy ON "otp_challenges"
  USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR (user_id IS NOT NULL AND user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR (user_id IS NOT NULL AND user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
  );

-- login_audit_logs: pre-auth attempts can insert safely; read/modify/delete restricted
ALTER TABLE "login_audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "login_audit_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY login_audit_select_policy ON "login_audit_logs"
  FOR SELECT USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR (user_id IS NOT NULL AND user_id::text = NULLIF(current_setting('app.current_user_id', true), ''))
  );
CREATE POLICY login_audit_insert_policy ON "login_audit_logs"
  FOR INSERT WITH CHECK (true);
CREATE POLICY login_audit_modify_policy ON "login_audit_logs"
  FOR UPDATE USING (current_setting('app.rls_bypass', true) = 'true')
  WITH CHECK (current_setting('app.rls_bypass', true) = 'true');
CREATE POLICY login_audit_delete_policy ON "login_audit_logs"
  FOR DELETE USING (current_setting('app.rls_bypass', true) = 'true');

-- 4. RLS on organisations (tenants read/update ONLY their own row; platform manages lifecycle)
ALTER TABLE "organisations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organisations" FORCE ROW LEVEL SECURITY;
CREATE POLICY org_select_policy ON "organisations"
  FOR SELECT USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
  );
CREATE POLICY org_update_policy ON "organisations"
  FOR UPDATE USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
  ) WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
  );
CREATE POLICY org_insert_delete_policy ON "organisations"
  FOR INSERT WITH CHECK (current_setting('app.rls_bypass', true) = 'true');
CREATE POLICY org_delete_policy ON "organisations"
  FOR DELETE USING (current_setting('app.rls_bypass', true) = 'true');

-- 5. RLS on role_permissions association table (ties back to roles.tenant_id)
ALTER TABLE "role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_permissions" FORCE ROW LEVEL SECURITY;
CREATE POLICY role_permissions_select_policy ON "role_permissions"
  FOR SELECT USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "roles" r
      WHERE r."id" = "role_id"
        AND (
          r."tenant_id" IS NULL
          OR r."tenant_id"::text = NULLIF(current_setting('app.current_tenant_id', true), '')
        )
    )
  );
CREATE POLICY role_permissions_write_policy ON "role_permissions"
  FOR INSERT WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "roles" r
      WHERE r."id" = "role_id"
        AND r."tenant_id" IS NOT NULL
        AND r."tenant_id"::text = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  );
CREATE POLICY role_permissions_update_policy ON "role_permissions"
  FOR UPDATE USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "roles" r
      WHERE r."id" = "role_id"
        AND r."tenant_id" IS NOT NULL
        AND r."tenant_id"::text = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  ) WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "roles" r
      WHERE r."id" = "role_id"
        AND r."tenant_id" IS NOT NULL
        AND r."tenant_id"::text = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  );
CREATE POLICY role_permissions_delete_policy ON "role_permissions"
  FOR DELETE USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "roles" r
      WHERE r."id" = "role_id"
        AND r."tenant_id" IS NOT NULL
        AND r."tenant_id"::text = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  );

-- 6. Strict platform-only internal tables (blocked from all tenant contexts)
DO $$
DECLARE
  tbl text;
  platform_tables text[] := ARRAY['organisation_registration_drafts', 'system_settings'];
BEGIN
  FOREACH tbl IN ARRAY platform_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY platform_only_policy ON %I USING (
        current_setting(''app.rls_bypass'', true) = ''true''
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
      )',
      tbl
    );
  END LOOP;
END $$;

-- 7. Read-only global reference tables (readable everywhere, writable ONLY via platform context)
DO $$
DECLARE
  tbl text;
  ref_tables text[] := ARRAY['permissions', 'subscription_plans', 'plan_features', 'subscription_addons'];
BEGIN
  FOREACH tbl IN ARRAY ref_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('CREATE POLICY ref_read_policy ON %I FOR SELECT USING (true)', tbl);
    EXECUTE format(
      'CREATE POLICY ref_write_policy ON %I FOR INSERT WITH CHECK (current_setting(''app.rls_bypass'', true) = ''true'')',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY ref_update_policy ON %I FOR UPDATE USING (current_setting(''app.rls_bypass'', true) = ''true'') WITH CHECK (current_setting(''app.rls_bypass'', true) = ''true'')',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY ref_delete_policy ON %I FOR DELETE USING (current_setting(''app.rls_bypass'', true) = ''true'')',
      tbl
    );
  END LOOP;
END $$;

-- 8. Database-Level Cross-Tenant Referential Integrity Triggers (SECURITY INVOKER, safe search_path)
CREATE OR REPLACE FUNCTION "f360_check_work_order_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on work_orders (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  IF NEW."asset_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "assets" a WHERE a."id" = NEW."asset_id" AND a."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant asset reference blocked on work_orders (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  IF NEW."complaint_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "complaints" c WHERE c."id" = NEW."complaint_id" AND c."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant complaint reference blocked on work_orders (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_work_order_tenant"
  BEFORE INSERT OR UPDATE ON "work_orders"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_work_order_tenant"();

CREATE OR REPLACE FUNCTION "f360_check_complaint_and_occupancy_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on % (tenant_id=%)', TG_TABLE_NAME, NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  IF NEW."unit_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "units" u WHERE u."id" = NEW."unit_id" AND u."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant unit reference blocked on % (tenant_id=%)', TG_TABLE_NAME, NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_complaint_tenant"
  BEFORE INSERT OR UPDATE ON "complaints"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_complaint_and_occupancy_tenant"();

CREATE TRIGGER "trg_f360_occupancy_tenant"
  BEFORE INSERT OR UPDATE ON "property_occupancies"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_complaint_and_occupancy_tenant"();

CREATE OR REPLACE FUNCTION "f360_check_purchase_order_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "vendors" v WHERE v."id" = NEW."vendor_id" AND v."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant vendor reference blocked on purchase_orders (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM "inventory_stores" s WHERE s."id" = NEW."store_id" AND s."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant store reference blocked on purchase_orders (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  IF NEW."property_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on purchase_orders (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_purchase_order_tenant"
  BEFORE INSERT OR UPDATE ON "purchase_orders"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_purchase_order_tenant"();

CREATE OR REPLACE FUNCTION "f360_check_invoice_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW."client_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "clients" c WHERE c."id" = NEW."client_id" AND c."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant client reference blocked on invoices (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  IF NEW."property_id" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id") THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on invoices (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_invoice_tenant"
  BEFORE INSERT OR UPDATE ON "invoices"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_invoice_tenant"();

CREATE OR REPLACE FUNCTION "f360_check_role_assignment_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "roles" r
    WHERE r."id" = NEW."role_id"
      AND (r."tenant_id" IS NULL OR r."tenant_id" IS NOT DISTINCT FROM NEW."tenant_id")
  ) THEN
    RAISE EXCEPTION 'Cross-tenant role assignment blocked on user_role_assignments (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_role_assignment_tenant"
  BEFORE INSERT OR UPDATE ON "user_role_assignments"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_role_assignment_tenant"();
