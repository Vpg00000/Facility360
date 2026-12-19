import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import argon2 from "argon2";
import { OccupancyRole, PrismaClient, ScopeType } from "@prisma/client";
import { seedMultiBuildingExpansion } from "./seed-expansion";

function generateStrongPassword(): string {
  return `${crypto.randomBytes(12).toString("base64url")}!9Aa`;
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("REFUSED: db:seed:demo cannot run in production.");
  }
  if (process.env.FACILITY360_ENABLE_DEMO_SEED !== "true") {
    throw new Error("REFUSED: Set FACILITY360_ENABLE_DEMO_SEED=true to run db:seed:demo.");
  }

  const dbUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error("DATABASE_URL or MIGRATION_DATABASE_URL must be set.");
  }

  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  await prisma.$connect();

  try {
    await prisma.$executeRawUnsafe(`SELECT set_config('app.rls_bypass', 'true', false)`);

    const roles = await prisma.role.findMany({ where: { tenantId: null }, select: { id: true, code: true } });
    const roleMap = new Map(roles.map((r) => [r.code, r.id]));

    const uvg = await prisma.organisation.findUnique({ where: { slug: "uvg" } });
    const horizon = await prisma.organisation.findUnique({ where: { slug: "horizon" } });
    if (!uvg || !horizon) {
      throw new Error("Core organisations (uvg, horizon) missing. Run pnpm --filter @facility360/database db:seed first.");
    }

    const uvgBusinessPark = await prisma.property.findUnique({
      where: { tenantId_code: { tenantId: uvg.id, code: "UVG-APEX-BLR" } },
    });
    const uvgSociety = await prisma.property.findUnique({
      where: { tenantId_code: { tenantId: uvg.id, code: "UVG-EMERALD-MUM" } },
    });
    const orgOwner = await prisma.user.findUnique({ where: { email: "owner@uvg.example" } });

    if (!uvgBusinessPark || !uvgSociety || !orgOwner) {
      throw new Error("Core UVG properties/owner missing. Run pnpm --filter @facility360/database db:seed first.");
    }

    // Load or initialize .local credentials map
    const repoRoot = path.resolve(__dirname, "../../..");
    const localDir = path.join(repoRoot, ".local");
    fs.mkdirSync(localDir, { recursive: true });
    const jsonPath = path.join(localDir, "FACILITY360_DEMO_CREDENTIALS.json");
    const mdPath = path.join(localDir, "FACILITY360_DEMO_CREDENTIALS.md");

    const rotate = process.env.FACILITY360_DEMO_ROTATE === "true";
    let existingCreds: Record<string, string> = {};
    if (!rotate && fs.existsSync(jsonPath)) {
      try {
        existingCreds = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as Record<string, string>;
        delete existingCreds["_expansion_shared_dev_only"];
      } catch {
        existingCreds = {};
      }
    }

    const getPasswordFor = (email: string) => {
      if (!rotate && existingCreds[email]) return existingCreds[email];
      const pw = generateStrongPassword();
      existingCreds[email] = pw;
      return pw;
    };

    const upsertDemoUser = async (p: {
      email: string;
      fullName: string;
      passwordHash: string;
      isPlatformUser?: boolean;
    }) => {
      const user = await prisma.user.upsert({
        where: { email: p.email },
        update: rotate ? { passwordHash: p.passwordHash, status: "ACTIVE" } : {},
        create: {
          email: p.email,
          passwordHash: p.passwordHash,
          isPlatformUser: Boolean(p.isPlatformUser),
          emailVerified: true,
          status: "ACTIVE",
        },
      });
      await prisma.userProfile.upsert({
        where: { userId: user.id },
        update: { fullName: p.fullName },
        create: { userId: user.id, fullName: p.fullName },
      });
      return { id: user.id, email: user.email };
    };

    // Provision resident .test users first so households, complaints & visitors link directly to them
    const ensureResidentUser = async (email: string, fullName: string) =>
      upsertDemoUser({ email, fullName, passwordHash: await argon2.hash(getPasswordFor(email)) });

    const resA101 = await ensureResidentUser("resident.a101@uvg.test", "Resident Owner A-101 (.test)");
    const famA101 = await ensureResidentUser("family.a101@uvg.test", "Family Member A-101 (.test)");
    const resB203 = await ensureResidentUser("tenant.b203@uvg.test", "Tenant B-203 (.test)");
    const resC301 = await ensureResidentUser("resident.c301@uvg.test", "Resident Owner C-301 (.test)");

    // Seed multi-building structure + operational fixtures (zero user creation inside seed-expansion)
    await seedMultiBuildingExpansion({
      prisma,
      uvgId: uvg.id,
      uvgBusinessParkId: uvgBusinessPark.id,
      uvgSocietyId: uvgSociety.id,
      horizonId: horizon.id,
      orgOwnerId: orgOwner.id,
      resA101Id: resA101.id,
      famA101Id: famA101.id,
      resB203Id: resB203.id,
      resC301Id: resC301.id,
    });

    // Clean up any legacy duplicate expansion-only .example accounts if present
    const legacyExpansionEmails = [
      "supervisor-tower-a@uvg.example",
      "supervisor-tower-b@uvg.example",
      "tech-tower-a@uvg.example",
      "tech-services-c@uvg.example",
      "hk-tower-a@uvg.example",
      "hk-tower-b@uvg.example",
      "guard-gate1@uvg.example",
      "guard-gate2@uvg.example",
      "sec-supervisor@uvg.example",
      "wh-manager@uvg.example",
      "wh-supervisor@uvg.example",
      "storekeeper@uvg.example",
      "pm@horizon.example",
      "resident-a101@uvg.example",
      "family-a101@uvg.example",
      "resident-b203@uvg.example",
      "resident-c301@uvg.example",
    ];
    await prisma.user.deleteMany({ where: { email: { in: legacyExpansionEmails } } });

    // Resolve entities for .test personas
    const apexTowerA = await prisma.building.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: uvg.id, propertyId: uvgBusinessPark.id, code: "APEX-TOWER-A" } },
    });
    const apexTowerB = await prisma.building.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: uvg.id, propertyId: uvgBusinessPark.id, code: "APEX-TOWER-B" } },
    });
    const apexServicesC = await prisma.building.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: uvg.id, propertyId: uvgBusinessPark.id, code: "APEX-SERVICES-C" } },
    });
    const whProp = await prisma.property.findUniqueOrThrow({
      where: { tenantId_code: { tenantId: uvg.id, code: "UVG-WH-CAMPUS" } },
    });
    const whB = await prisma.building.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: uvg.id, propertyId: whProp.id, code: "UVG-WH-B" } },
    });
    const hrzCorp = await prisma.property.findUniqueOrThrow({
      where: { tenantId_code: { tenantId: horizon.id, code: "HRZ-CORP-PUN" } },
    });
    const hrzNorth = await prisma.building.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: horizon.id, propertyId: hrzCorp.id, code: "HORIZON-NORTH" } },
    });
    const hrzSouth = await prisma.building.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: horizon.id, propertyId: hrzCorp.id, code: "HORIZON-SOUTH" } },
    });
    const gate1 = await prisma.gate.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: uvg.id, propertyId: uvgSociety.id, code: "EMERALD-GATE-1" } },
    });
    const gate2 = await prisma.gate.findUniqueOrThrow({
      where: { tenantId_propertyId_code: { tenantId: uvg.id, propertyId: uvgSociety.id, code: "EMERALD-GATE-2" } },
    });

    const findEmeraldUnit = async (blockCode: string, floorNum: number, unitNum: string) => {
      const b = await prisma.building.findUniqueOrThrow({
        where: { tenantId_propertyId_code: { tenantId: uvg.id, propertyId: uvgSociety.id, code: blockCode } },
      });
      const f = await prisma.floor.findUniqueOrThrow({
        where: { tenantId_buildingId_floorNumber: { tenantId: uvg.id, buildingId: b.id, floorNumber: floorNum } },
      });
      return prisma.unit.findUniqueOrThrow({
        where: { tenantId_floorId_unitNumber: { tenantId: uvg.id, floorId: f.id, unitNumber: unitNum } },
      });
    };
    const unitA101 = await findEmeraldUnit("EMERALD-A", 1, "A-101");
    const unitB203 = await findEmeraldUnit("EMERALD-B", 2, "B-203");
    const unitC301 = await findEmeraldUnit("EMERALD-C", 3, "C-301");

    const accounts: Array<{
      email: string;
      fullName: string;
      roleCode: string;
      tenantId: string | null;
      scopeType: ScopeType;
      scopeEntityId: string | null;
      extraScopes?: Array<{ scopeType: ScopeType; scopeEntityId: string }>;
      isPlatformUser?: boolean;
      memberType?: string;
      residentUnitId?: string;
      occupancyRole?: OccupancyRole;
    }> = [
      { email: "platform.superadmin@facility360.test", fullName: "Platform Super Admin (.test)", roleCode: "PLATFORM_SUPER_ADMIN", tenantId: null, scopeType: ScopeType.PLATFORM, scopeEntityId: null, isPlatformUser: true },
      { email: "owner@uvg.test", fullName: "UVG Owner (.test)", roleCode: "ORG_OWNER", tenantId: uvg.id, scopeType: ScopeType.ORGANISATION, scopeEntityId: uvg.id },
      { email: "finance.manager@uvg.test", fullName: "UVG Finance Manager (.test)", roleCode: "ORG_FINANCE_MANAGER", tenantId: uvg.id, scopeType: ScopeType.ORGANISATION, scopeEntityId: uvg.id },
      { email: "procurement.manager@uvg.test", fullName: "UVG Procurement Manager (.test)", roleCode: "ORG_PROCUREMENT_MANAGER", tenantId: uvg.id, scopeType: ScopeType.ORGANISATION, scopeEntityId: uvg.id },
      { email: "property.manager.apex@uvg.test", fullName: "Apex Property Manager (.test)", roleCode: "PROPERTY_MANAGER", tenantId: uvg.id, scopeType: ScopeType.PROPERTY, scopeEntityId: uvgBusinessPark.id },
      { email: "office.admin.apex@uvg.test", fullName: "Apex Office Admin (.test)", roleCode: "OFFICE_ADMIN", tenantId: uvg.id, scopeType: ScopeType.PROPERTY, scopeEntityId: uvgBusinessPark.id },
      { email: "office.employee.apex@uvg.test", fullName: "Apex Office Employee (.test)", roleCode: "OFFICE_EMPLOYEE", tenantId: uvg.id, scopeType: ScopeType.SELF, scopeEntityId: null },
      { email: "supervisor.tower.a@uvg.test", fullName: "Tower A Supervisor (.test)", roleCode: "SITE_SUPERVISOR", tenantId: uvg.id, scopeType: ScopeType.BUILDING, scopeEntityId: apexTowerA.id },
      { email: "supervisor.tower.b@uvg.test", fullName: "Tower B Supervisor (.test)", roleCode: "SITE_SUPERVISOR", tenantId: uvg.id, scopeType: ScopeType.BUILDING, scopeEntityId: apexTowerB.id },
      { email: "technician.tower.a@uvg.test", fullName: "Tower A Technician (.test)", roleCode: "TECHNICIAN", tenantId: uvg.id, scopeType: ScopeType.BUILDING, scopeEntityId: apexTowerA.id },
      { email: "technician.services.c@uvg.test", fullName: "Services Block C Technician (.test)", roleCode: "TECHNICIAN", tenantId: uvg.id, scopeType: ScopeType.BUILDING, scopeEntityId: apexServicesC.id },
      { email: "housekeeping.tower.a@uvg.test", fullName: "Tower A Housekeeping (.test)", roleCode: "HOUSEKEEPING_STAFF", tenantId: uvg.id, scopeType: ScopeType.BUILDING, scopeEntityId: apexTowerA.id },
      { email: "housekeeping.tower.b@uvg.test", fullName: "Tower B Housekeeping (.test)", roleCode: "HOUSEKEEPING_STAFF", tenantId: uvg.id, scopeType: ScopeType.BUILDING, scopeEntityId: apexTowerB.id },
      { email: "society.admin@uvg.test", fullName: "Emerald Society Admin (.test)", roleCode: "SOCIETY_ADMIN", tenantId: uvg.id, scopeType: ScopeType.PROPERTY, scopeEntityId: uvgSociety.id },
      {
        email: "guard.gate1@uvg.test",
        fullName: "Emerald Gate 1 Guard (.test)",
        roleCode: "SECURITY_GUARD",
        tenantId: uvg.id,
        scopeType: ScopeType.PROPERTY,
        scopeEntityId: uvgSociety.id,
        extraScopes: [{ scopeType: ScopeType.ASSIGNED_RESOURCE, scopeEntityId: gate1.id }],
      },
      {
        email: "guard.gate2@uvg.test",
        fullName: "Emerald Gate 2 Guard (.test)",
        roleCode: "SECURITY_GUARD",
        tenantId: uvg.id,
        scopeType: ScopeType.PROPERTY,
        scopeEntityId: uvgSociety.id,
        extraScopes: [{ scopeType: ScopeType.ASSIGNED_RESOURCE, scopeEntityId: gate2.id }],
      },
      { email: "security.supervisor@uvg.test", fullName: "Emerald Security Supervisor (.test)", roleCode: "SECURITY_SUPERVISOR", tenantId: uvg.id, scopeType: ScopeType.PROPERTY, scopeEntityId: uvgSociety.id },
      { email: "resident.a101@uvg.test", fullName: "Resident Owner A-101 (.test)", roleCode: "PROPERTY_OWNER", tenantId: uvg.id, scopeType: ScopeType.UNIT, scopeEntityId: unitA101.id, memberType: "RESIDENT", residentUnitId: unitA101.id, occupancyRole: OccupancyRole.OWNER },
      { email: "family.a101@uvg.test", fullName: "Family Member A-101 (.test)", roleCode: "FAMILY_MEMBER", tenantId: uvg.id, scopeType: ScopeType.UNIT, scopeEntityId: unitA101.id, memberType: "RESIDENT", residentUnitId: unitA101.id, occupancyRole: OccupancyRole.FAMILY_MEMBER },
      { email: "tenant.b203@uvg.test", fullName: "Tenant B-203 (.test)", roleCode: "TENANT", tenantId: uvg.id, scopeType: ScopeType.UNIT, scopeEntityId: unitB203.id, memberType: "RESIDENT", residentUnitId: unitB203.id, occupancyRole: OccupancyRole.TENANT },
      { email: "resident.c301@uvg.test", fullName: "Resident Owner C-301 (.test)", roleCode: "PROPERTY_OWNER", tenantId: uvg.id, scopeType: ScopeType.UNIT, scopeEntityId: unitC301.id, memberType: "RESIDENT", residentUnitId: unitC301.id, occupancyRole: OccupancyRole.OWNER },
      { email: "warehouse.manager@uvg.test", fullName: "Warehouse Manager (.test)", roleCode: "FACILITY_MANAGER", tenantId: uvg.id, scopeType: ScopeType.PROPERTY, scopeEntityId: whProp.id },
      { email: "warehouse.supervisor@uvg.test", fullName: "Warehouse Block B Supervisor (.test)", roleCode: "SITE_SUPERVISOR", tenantId: uvg.id, scopeType: ScopeType.BUILDING, scopeEntityId: whB.id },
      { email: "storekeeper@uvg.test", fullName: "Warehouse Storekeeper (.test)", roleCode: "STOREKEEPER", tenantId: uvg.id, scopeType: ScopeType.PROPERTY, scopeEntityId: whProp.id },
      { email: "owner@horizon.test", fullName: "Horizon Owner (.test)", roleCode: "ORG_OWNER", tenantId: horizon.id, scopeType: ScopeType.ORGANISATION, scopeEntityId: horizon.id },
      { email: "manager@horizon.test", fullName: "Horizon Property Manager (.test)", roleCode: "PROPERTY_MANAGER", tenantId: horizon.id, scopeType: ScopeType.PROPERTY, scopeEntityId: hrzCorp.id },
      { email: "supervisor.north@horizon.test", fullName: "Horizon North Supervisor (.test)", roleCode: "SITE_SUPERVISOR", tenantId: horizon.id, scopeType: ScopeType.BUILDING, scopeEntityId: hrzNorth.id },
      { email: "technician.south@horizon.test", fullName: "Horizon South Technician (.test)", roleCode: "TECHNICIAN", tenantId: horizon.id, scopeType: ScopeType.BUILDING, scopeEntityId: hrzSouth.id },
    ];

    const mdLines = [
      "# FACILITY360 — Local Demo Credentials (GITIGNORED)",
      "",
      `Generated: ${new Date().toISOString()}`,
      "Rotate anytime with: `FACILITY360_ENABLE_DEMO_SEED=true FACILITY360_DEMO_ROTATE=true pnpm --filter @facility360/database db:seed:demo`",
      "",
      "| Email | Role | ScopeType | Password |",
      "|---|---|---|---|",
    ];

    for (const acc of accounts) {
      const pw = getPasswordFor(acc.email);
      const pwHash = await argon2.hash(pw);
      const u = await upsertDemoUser({
        email: acc.email,
        fullName: acc.fullName,
        passwordHash: pwHash,
        isPlatformUser: acc.isPlatformUser,
      });

      if (acc.tenantId) {
        await prisma.organisationMember.upsert({
          where: { tenantId_userId: { tenantId: acc.tenantId, userId: u.id } },
          update: {},
          create: { tenantId: acc.tenantId, userId: u.id, memberType: acc.memberType ?? "STAFF" },
        });
        const roleId = roleMap.get(acc.roleCode);
        if (!roleId) throw new Error(`Unknown role ${acc.roleCode}`);

        const assignment = await prisma.userRoleAssignment.upsert({
          where: { tenantId_userId_roleId: { tenantId: acc.tenantId, userId: u.id, roleId } },
          update: {},
          create: { tenantId: acc.tenantId, userId: u.id, roleId },
        });

        const scopesToEnsure = [{ scopeType: acc.scopeType, scopeEntityId: acc.scopeEntityId }, ...(acc.extraScopes ?? [])];
        for (const sc of scopesToEnsure) {
          const existingScope = await prisma.accessScope.findFirst({
            where: { assignmentId: assignment.id, scopeType: sc.scopeType, scopeEntityId: sc.scopeEntityId },
          });
          if (!existingScope) {
            await prisma.accessScope.create({
              data: {
                tenantId: acc.tenantId,
                assignmentId: assignment.id,
                scopeType: sc.scopeType,
                scopeEntityId: sc.scopeEntityId,
              },
            });
          }
        }

        if (acc.residentUnitId && acc.occupancyRole) {
          await prisma.propertyOccupancy.upsert({
            where: {
              tenantId_unitId_userId_isActive: {
                tenantId: acc.tenantId,
                unitId: acc.residentUnitId,
                userId: u.id,
                isActive: true,
              },
            },
            update: {},
            create: {
              tenantId: acc.tenantId,
              propertyId: uvgSociety.id,
              unitId: acc.residentUnitId,
              userId: u.id,
              occupancyRole: acc.occupancyRole,
              isActive: true,
            },
          });
        }
      } else {
        const roleId = roleMap.get(acc.roleCode);
        if (!roleId) throw new Error(`Unknown role ${acc.roleCode}`);
        const existingPlatformAssign = await prisma.userRoleAssignment.findFirst({
          where: { tenantId: null, userId: u.id, roleId },
        });
        if (!existingPlatformAssign) {
          const assignment = await prisma.userRoleAssignment.create({
            data: { tenantId: null, userId: u.id, roleId },
          });
          await prisma.accessScope.create({
            data: { tenantId: null, assignmentId: assignment.id, scopeType: ScopeType.PLATFORM, scopeEntityId: null },
          });
        }
      }

      mdLines.push(`| \`${acc.email}\` | \`${acc.roleCode}\` | \`${acc.scopeType}\` | \`${pw}\` |`);
    }

    fs.writeFileSync(jsonPath, JSON.stringify(existingCreds, null, 2));
    fs.writeFileSync(mdPath, mdLines.join("\n") + "\n");
    console.log(`[db:seed:demo] Provisioned ${accounts.length} .test accounts and wrote .local/FACILITY360_DEMO_CREDENTIALS.md`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("[db:seed:demo] FAIL:", e);
  process.exit(1);
});
