# FACILITY360 — Enterprise Migration Plan

- **Migration:** `packages/database/prisma/migrations/20261219113000_phase16_enterprise_ifm_rls/migration.sql`
- **RLS Coverage:** `ENABLE` + `FORCE ROW LEVEL SECURITY` with `tenant_isolation_policy` on all 8 new tables (`industry_templates`, `contract_service_scopes`, `enterprise_site_profiles`, `facility_service_requests`, `hospitality_room_statuses`, `environmental_readings`, `warehouse_dock_schedules`, `work_permits`).
