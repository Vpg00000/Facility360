-- Phase 21 Security Hardening: Enable & Force RLS on all 5 Phase 19 platform-level tables
-- Only accessible via explicit platform context (app.rls_bypass = 'true')
DO $$
DECLARE
  platform_tables TEXT[] := ARRAY[
    'platform_backup_records',
    'platform_feature_flags',
    'platform_incidents',
    'platform_maintenance_windows',
    'subscription_coupons'
  ];
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY platform_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY platform_bypass_only_policy ON %I USING (
        current_setting(''app.rls_bypass'', true) = ''true''
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
      )',
      tbl
    );
  END LOOP;
END $$;
