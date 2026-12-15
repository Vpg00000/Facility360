-- Master Prompt 04: Enterprise RBAC, ABAC, Scope Hierarchy, Delegations & Approval Authority

-- Extend ScopeType enum with full organizational & building hierarchy scopes
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'BRANCH';
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'PORTFOLIO';
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'SITE';
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'BUILDING';
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'BLOCK';
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'FLOOR';
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'TEAM';
ALTER TYPE "ScopeType" ADD VALUE IF NOT EXISTS 'ASSIGNED_RESOURCE';

-- CreateEnum
CREATE TYPE "PermissionSensitivity" AS ENUM ('NORMAL', 'SENSITIVE', 'CRITICAL');

-- Extend roles table
ALTER TABLE "roles"
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "default_scope_type" "ScopeType",
  ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "created_by" UUID,
  ADD COLUMN IF NOT EXISTS "updated_by" UUID;

-- Extend permissions table
ALTER TABLE "permissions"
  ADD COLUMN IF NOT EXISTS "name" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "module" VARCHAR(60),
  ADD COLUMN IF NOT EXISTS "sensitivity" "PermissionSensitivity" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS "is_tenant_assignable" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true;

-- Extend user_role_assignments table
ALTER TABLE "user_role_assignments"
  ADD COLUMN IF NOT EXISTS "valid_from" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "valid_until" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "revoked_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "revoked_by" UUID,
  ADD COLUMN IF NOT EXISTS "revocation_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "approval_limit_inr" DECIMAL(14,2);

-- CreateTable permission_delegations
CREATE TABLE "permission_delegations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "delegator_user_id" UUID NOT NULL,
    "delegate_user_id" UUID NOT NULL,
    "role_id" UUID,
    "permission_codes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "scope_type" "ScopeType" NOT NULL DEFAULT 'ORGANISATION',
    "scope_entity_id" UUID,
    "reason" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoked_by" UUID,
    "approved_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_delegations_pkey" PRIMARY KEY ("id")
);

-- CreateTable approval_authority_rules
CREATE TABLE "approval_authority_rules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "module" VARCHAR(60) NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "min_amount_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "max_amount_inr" DECIMAL(14,2),
    "required_role_code" VARCHAR(60),
    "required_permission" VARCHAR(100) NOT NULL,
    "prevent_self_approval" BOOLEAN NOT NULL DEFAULT true,
    "require_second_approver" BOOLEAN NOT NULL DEFAULT false,
    "scope_type" "ScopeType" NOT NULL DEFAULT 'ORGANISATION',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_authority_rules_pkey" PRIMARY KEY ("id")
);

-- Indexes & Foreign Keys
CREATE INDEX "permission_delegations_tenant_id_delegate_user_id_revoked_a_idx"
  ON "permission_delegations"("tenant_id", "delegate_user_id", "revoked_at", "ends_at");

CREATE INDEX "approval_authority_rules_tenant_id_module_action_is_active_idx"
  ON "approval_authority_rules"("tenant_id", "module", "action", "is_active");

ALTER TABLE "permission_delegations"
  ADD CONSTRAINT "permission_delegations_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "permission_delegations"
  ADD CONSTRAINT "permission_delegations_delegator_user_id_fkey"
  FOREIGN KEY ("delegator_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "permission_delegations"
  ADD CONSTRAINT "permission_delegations_delegate_user_id_fkey"
  FOREIGN KEY ("delegate_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "permission_delegations"
  ADD CONSTRAINT "permission_delegations_role_id_fkey"
  FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "approval_authority_rules"
  ADD CONSTRAINT "approval_authority_rules_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PostgreSQL Row-Level Security on new tenant tables
DO $$
DECLARE
  tbl text;
  rbac_tables text[] := ARRAY['permission_delegations', 'approval_authority_rules'];
BEGIN
  FOREACH tbl IN ARRAY rbac_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
      )',
      tbl
    );
  END LOOP;
END $$;
