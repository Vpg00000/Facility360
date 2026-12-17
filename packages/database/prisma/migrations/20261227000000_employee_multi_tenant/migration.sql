-- Allow one user identity to have one employee record in each organisation.
DROP INDEX IF EXISTS "employees_user_id_key";
CREATE UNIQUE INDEX IF NOT EXISTS "employees_tenant_id_user_id_key"
  ON "employees"("tenant_id", "user_id");
