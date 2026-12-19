# FACILITY360 — Community Migration Plan

- **Migration:** `packages/database/prisma/migrations/20261219110000_phase15_community_rls/migration.sql`
- **RLS Coverage:** `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` with `tenant_isolation_policy` on all 9 new tables (`community_profiles`, `announcement_acknowledgements`, `community_groups`, `community_group_members`, `community_committee_members`, `community_meetings`, `community_lost_found`, `community_documents`, `community_alerts`).
