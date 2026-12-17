import { PrismaClient } from "@prisma/client";

const INTENTIONALLY_GLOBAL_OR_USER_SCOPED_TABLES = new Set([
  "users",
  "user_profiles",
  "_TicketAgentMessages",
]);

async function main() {
  const prisma = new PrismaClient();
  let failed = false;

  try {
    const [identity] = await prisma.$queryRawUnsafe<
      Array<{ current_user: string; version: string }>
    >("SELECT current_user, version()");
    console.log(`[db:verify-rls] Connected as role="${identity.current_user}" on ${identity.version.split(",")[0]}`);

    const roleMeta = await prisma.$queryRawUnsafe<
      Array<{
        rolname: string;
        rolsuper: boolean;
        rolbypassrls: boolean;
        rolcreaterole: boolean;
        rolcreatedb: boolean;
      }>
    >(
      `SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
       FROM pg_roles
       WHERE rolname IN ('facility360', 'facility360_app', 'facility360_worker')
       ORDER BY rolname`
    );
    console.table(roleMeta);

    const appRole = roleMeta.find((r) => r.rolname === "facility360_app");
    if (!appRole || appRole.rolsuper || appRole.rolbypassrls || appRole.rolcreaterole || appRole.rolcreatedb) {
      console.error("[db:verify-rls] FAIL: facility360_app is missing or holds privileged flags");
      failed = true;
    }

    const schemaPrivs = await prisma.$queryRawUnsafe<
      Array<{ has_create: boolean }>
    >("SELECT has_schema_privilege('facility360_app', 'public', 'CREATE') AS has_create");
    if (schemaPrivs[0]?.has_create) {
      console.error("[db:verify-rls] FAIL: facility360_app unexpectedly holds CREATE privilege on public schema");
      failed = true;
    }

    const auditPrivs = await prisma.$queryRawUnsafe<
      Array<{ tbl: string; can_update: boolean; can_delete: boolean }>
    >(
      `SELECT unnest(ARRAY['audit_logs','login_audit_logs','organisation_lifecycle_events']) AS tbl,
              has_table_privilege('facility360_app', unnest(ARRAY['audit_logs','login_audit_logs','organisation_lifecycle_events']), 'UPDATE') AS can_update,
              has_table_privilege('facility360_app', unnest(ARRAY['audit_logs','login_audit_logs','organisation_lifecycle_events']), 'DELETE') AS can_delete`
    );
    for (const ap of auditPrivs) {
      if (ap.can_update || ap.can_delete) {
        console.error(`[db:verify-rls] FAIL: facility360_app has UPDATE/DELETE on immutable audit table ${ap.tbl}`);
        failed = true;
      }
    }

    const tables = await prisma.$queryRawUnsafe<
      Array<{
        table_name: string;
        rls_enabled: boolean;
        force_rls: boolean;
        has_tenant_id: boolean;
        policy_count: number;
      }>
    >(
      `SELECT c.relname AS table_name,
              c.relrowsecurity AS rls_enabled,
              c.relforcerowsecurity AS force_rls,
              EXISTS (
                SELECT 1 FROM information_schema.columns col
                WHERE col.table_schema = 'public'
                  AND col.table_name = c.relname
                  AND col.column_name = 'tenant_id'
              ) AS has_tenant_id,
              (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
       ORDER BY c.relname`
    );

    const unprotectedTenantTables = tables.filter(
      (t) => t.has_tenant_id && (!t.rls_enabled || !t.force_rls || t.policy_count === 0)
    );
    if (unprotectedTenantTables.length > 0) {
      console.error("[db:verify-rls] FAIL: Unprotected tenant_id tables:", unprotectedTenantTables);
      failed = true;
    }

    const unclassNonTenant = tables.filter(
      (t) =>
        !t.has_tenant_id &&
        !INTENTIONALLY_GLOBAL_OR_USER_SCOPED_TABLES.has(t.table_name) &&
        (!t.rls_enabled || !t.force_rls || t.policy_count === 0)
    );
    if (unclassNonTenant.length > 0) {
      console.error("[db:verify-rls] FAIL: Protected user/org/global tables lacking RLS:", unclassNonTenant);
      failed = true;
    }

    const unsafeProcs = await prisma.$queryRawUnsafe<
      Array<{ proname: string; prosecdef: boolean; proconfig: string[] | null }>
    >(
      `SELECT proname, prosecdef, proconfig
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'`
    );
    for (const fn of unsafeProcs) {
      if (fn.prosecdef) {
        console.error(`[db:verify-rls] FAIL: SECURITY DEFINER function found without approval: ${fn.proname}`);
        failed = true;
      }
      if (!fn.proconfig || !fn.proconfig.some((c) => c.startsWith("search_path="))) {
        console.error(`[db:verify-rls] FAIL: Function ${fn.proname} lacks locked search_path`);
        failed = true;
      }
    }

    console.log(
      `[db:verify-rls] Summary: ${tables.length} tables inspected, ${
        tables.filter((t) => t.rls_enabled && t.force_rls).length
      } RLS+FORCE protected, ${unsafeProcs.length} functions checked.`
    );

    if (failed) process.exit(1);
    console.log("[db:verify-rls] PASS: All role, RLS, function, and audit immutability checks satisfied.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("[db:verify-rls] Error:", err);
  process.exit(1);
});
