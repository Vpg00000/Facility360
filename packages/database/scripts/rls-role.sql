-- Facility360 Non-Superuser Application Role & RLS Enforcement Setup
-- Run as a PostgreSQL admin/superuser in staging/production before pointing DATABASE_URL
-- to facility360_app, so PostgreSQL RLS policies (ENABLE + FORCE ROW LEVEL SECURITY)
-- are actively enforced at runtime instead of bypassed by rolsuper / rolbypassrls.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'facility360_app') THEN
    CREATE ROLE facility360_app
      WITH LOGIN
      PASSWORD 'facility360_app_change_in_prod'
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOBYPASSRLS;
  ELSE
    ALTER ROLE facility360_app
      WITH NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO facility360_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO facility360_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO facility360_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO facility360_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO facility360_app;

-- Verification query (must return rolsuper = false AND rolbypassrls = false):
SELECT rolname, rolsuper, rolbypassrls
FROM pg_roles
WHERE rolname = 'facility360_app';
