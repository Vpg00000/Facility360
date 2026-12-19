import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

async function main() {
  const baseUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!baseUrl) {
    console.error("[db:verify-replay] ERROR: MIGRATION_DATABASE_URL or DATABASE_URL must be set.");
    process.exit(1);
  }
  if (process.env.NODE_ENV === "production") {
    console.error("[db:verify-replay] REFUSED: Do not run disposable replay verification in production.");
    process.exit(1);
  }

  const parsed = new URL(baseUrl);
  const adminUrl = new URL(baseUrl);
  adminUrl.pathname = "/postgres";

  const tempDb = `facility360_replay_verify_${Date.now()}`;
  const replayUrl = new URL(baseUrl);
  replayUrl.pathname = `/${tempDb}`;

  const prisma = new PrismaClient({ datasources: { db: { url: adminUrl.toString() } } });
  await prisma.$connect();
  try {
    await prisma.$executeRawUnsafe(`CREATE DATABASE "${tempDb}" OWNER "${parsed.username}"`);
    console.log(`[db:verify-replay] Created disposable database ${tempDb}`);

    const env = { ...process.env, DATABASE_URL: replayUrl.toString() };
    execSync("pnpm exec prisma migrate deploy", { stdio: "inherit", env });
    execSync("pnpm exec prisma migrate status", { stdio: "inherit", env });
    console.log(`[db:verify-replay] PASS: Clean empty-database migration replay succeeded on ${tempDb}`);
  } finally {
    await prisma.$executeRawUnsafe(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${tempDb}' AND pid <> pg_backend_pid()`
    );
    await prisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${tempDb}"`);
    await prisma.$disconnect();
    console.log(`[db:verify-replay] Dropped disposable database ${tempDb}`);
  }
}

main().catch((err) => {
  console.error("[db:verify-replay] FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
