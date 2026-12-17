-- Facility360 Least-Privilege PostgreSQL Role & RLS Enforcement Setup
-- Run as PostgreSQL migration owner/superuser before launching runtime services.
-- Separates DDL owner (`facility360`) from non-superuser runtime roles (`facility360_app`,
-- `facility360_worker`, and optional `facility360_readonly`) so ENABLE + FORCE ROW LEVEL
-- SECURITY policies cannot be bypassed by runtime database connections.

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
      WITH NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'facility360_worker') THEN
    CREATE ROLE facility360_worker
      WITH LOGIN
      PASSWORD 'facility360_worker_change_in_prod'
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOBYPASSRLS;
  ELSE
    ALTER ROLE facility360_worker
      WITH NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END $$;

-- Block object-shadowing / unauthorized DDL inside public schema
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM facility360_app;
REVOKE CREATE ON SCHEMA public FROM facility360_worker;

GRANT USAGE ON SCHEMA public TO facility360_app;
GRANT USAGE ON SCHEMA public TO facility360_worker;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO facility360_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO facility360_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO facility360_worker;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO facility360_worker;

-- Append-only audit immutability at privilege level (runtime roles cannot alter/delete audit evidence)
REVOKE UPDATE, DELETE ON TABLE "audit_logs" FROM facility360_app, facility360_worker;
REVOKE UPDATE, DELETE ON TABLE "login_audit_logs" FROM facility360_app, facility360_worker;
REVOKE UPDATE, DELETE ON TABLE "organisation_lifecycle_events" FROM facility360_app, facility360_worker;
REVOKE UPDATE, DELETE ON TABLE "occupancy_audit_events" FROM facility360_app, facility360_worker;
REVOKE UPDATE, DELETE ON TABLE "security_audit_events" FROM facility360_app, facility360_worker;
REVOKE UPDATE, DELETE ON TABLE "incident_timeline" FROM facility360_app, facility360_worker;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO facility360_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO facility360_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO facility360_worker;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO facility360_worker;

-- Verification query (runtime roles must return rolsuper = false AND rolbypassrls = false)
SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
FROM pg_roles
WHERE rolname IN ('facility360', 'facility360_app', 'facility360_worker')
ORDER BY rolname;
