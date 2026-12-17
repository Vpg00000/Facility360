import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export * from "@prisma/client";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Executes database operations inside a transaction with PostgreSQL Row-Level Security
 * tenant context bound via transaction-local `set_config(..., true)` (pool-safe).
 */
export async function withTenantContext<T>(
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  userId?: string
): Promise<T> {
  if (!UUID_REGEX.test(tenantId)) {
    throw new Error("Invalid tenantId UUID for RLS context");
  }
  if (userId !== undefined && !UUID_REGEX.test(userId)) {
    throw new Error("Invalid userId UUID for RLS context");
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', ${tenantId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId ?? ""}, true)`;
      await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'false', true)`;
      return fn(tx);
    },
    { maxWait: 15000, timeout: 30000 }
  );
}

/**
 * Executes self-scoped user operations inside a transaction with `app.current_user_id`
 * bound via transaction-local `set_config(..., true)` and zero tenant/bypass leakage.
 */
export async function withUserContext<T>(
  userId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!UUID_REGEX.test(userId)) {
    throw new Error("Invalid userId UUID for RLS context");
  }

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', '', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'false', true)`;
      return fn(tx);
    },
    { maxWait: 15000, timeout: 30000 }
  );
}

/**
 * Executes platform-scoped operations (e.g. Super Admin org directory) with explicit
 * transaction-local RLS bypass. Every call MUST be restricted to verified platform
 * workflows or pre-tenant authentication lookups and audited.
 */
export async function withPlatformContext<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', '', true)`;
      await tx.$executeRaw`SELECT set_config('app.current_user_id', '', true)`;
      await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'true', true)`;
      return fn(tx);
    },
    { maxWait: 15000, timeout: 30000 }
  );
}
