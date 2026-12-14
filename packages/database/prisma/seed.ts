import argon2 from "argon2";
import {
  OccupancyStatus,
  OrgStatus,
  OrgType,
  Prisma,
  PrismaClient,
  PropertyCategory,
  RoleTier,
  ScopeType,
  SubscriptionStatus,
  UnitType,
  UserStatus,
} from "@prisma/client";
import { PERMISSIONS, SYSTEM_ROLE_DEFINITIONS } from "@facility360/permissions";
import { DEFAULT_HIERARCHY_PRESETS } from "@facility360/tenancy";
import { PropertyCategoryCode } from "@facility360/shared-types";

const prisma = new PrismaClient();

const UVG_SERVICE_CATEGORIES = [
  { code: "HOUSEKEEPING", name: "Housekeeping" },
  { code: "ELECTRICAL", name: "Electrical" },
  { code: "PLUMBING", name: "Plumbing" },
  { code: "HVAC", name: "HVAC" },
  { code: "CARPENTRY", name: "Carpentry" },
  { code: "CIVIL", name: "Civil Maintenance" },
  { code: "BUILDING_MAINT", name: "Building Maintenance" },
  { code: "TECH_SERVICES", name: "Technical Services" },
  { code: "PROPERTY_OPS", name: "Property Operations" },
  { code: "ASSET_MGMT", name: "Asset Management" },
  { code: "RESIDENTIAL_FM", name: "Residential Facility Management" },
  { code: "COMMERCIAL_FM", name: "Commercial Facility Management" },
];

async function seedPermissionsAndRoles() {
  const permEntries = Object.values(PERMISSIONS).map((code) => {
    const [domain, resource, action] = code.split(":");
    return { code, domain, resource, action };
  });

  for (const p of permEntries) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: { domain: p.domain, resource: p.resource, action: p.action },
      create: p,
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permByCode = new Map(allPerms.map((p) => [p.code, p.id]));

  const roleMap = new Map<string, string>();
  for (const r of SYSTEM_ROLE_DEFINITIONS) {
    let role = await prisma.role.findFirst({
      where: { tenantId: null, code: r.code },
    });
    if (!role) {
      role = await prisma.role.create({
        data: {
          tenantId: null,
          code: r.code,
          name: r.name,
          tier: r.tier as RoleTier,
          requiresMfa: r.requiresMfa,
          isSystem: true,
        },
      });
    }
    roleMap.set(r.code, role.id);

    for (const permCode of r.permissions) {
      const permId = permByCode.get(permCode);
      if (permId) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
  }

  return roleMap;
}

async function seedPlans() {
  const plans = [
    {
      code: "TRIAL",
      name: "Free Trial",
      basePriceInr: 0,
      features: [
        { featureKey: "mod_properties", isEnabled: true, limitValue: 3 },
        { featureKey: "mod_helpdesk", isEnabled: true, limitValue: null },
        { featureKey: "mod_visitors", isEnabled: true, limitValue: null },
        { featureKey: "max_users", isEnabled: true, limitValue: 25 },
      ],
    },
    {
      code: "STARTER",
      name: "Starter",
      basePriceInr: 4999,
      features: [
        { featureKey: "mod_properties", isEnabled: true, limitValue: 5 },
        { featureKey: "mod_helpdesk", isEnabled: true, limitValue: null },
        { featureKey: "mod_visitors", isEnabled: true, limitValue: null },
        { featureKey: "mod_society_billing", isEnabled: true, limitValue: null },
        { featureKey: "max_users", isEnabled: true, limitValue: 100 },
      ],
    },
    {
      code: "PROFESSIONAL",
      name: "Professional",
      basePriceInr: 14999,
      features: [
        { featureKey: "mod_properties", isEnabled: true, limitValue: 25 },
        { featureKey: "mod_helpdesk", isEnabled: true, limitValue: null },
        { featureKey: "mod_visitors", isEnabled: true, limitValue: null },
        { featureKey: "mod_pm", isEnabled: true, limitValue: null },
        { featureKey: "mod_workplace", isEnabled: true, limitValue: null },
        { featureKey: "mod_assets", isEnabled: true, limitValue: null },
        { featureKey: "max_users", isEnabled: true, limitValue: 500 },
      ],
    },
    {
      code: "ENTERPRISE",
      name: "Enterprise",
      basePriceInr: 49999,
      features: [
        { featureKey: "mod_properties", isEnabled: true, limitValue: 500 },
        { featureKey: "mod_helpdesk", isEnabled: true, limitValue: null },
        { featureKey: "mod_visitors", isEnabled: true, limitValue: null },
        { featureKey: "mod_pm", isEnabled: true, limitValue: null },
        { featureKey: "mod_workplace", isEnabled: true, limitValue: null },
        { featureKey: "mod_finance_erp", isEnabled: true, limitValue: null },
        { featureKey: "mod_ai_assistant", isEnabled: true, limitValue: null },
        { featureKey: "max_users", isEnabled: true, limitValue: 10000 },
      ],
    },
  ];

  const planMap = new Map<string, string>();
  for (const p of plans) {
    const plan = await prisma.subscriptionPlan.upsert({
      where: { code: p.code },
      update: { name: p.name, basePriceInr: p.basePriceInr },
      create: {
        code: p.code,
        name: p.name,
        basePriceInr: p.basePriceInr,
        billingCycle: "MONTHLY",
        isPublic: true,
        isActive: true,
      },
    });
    planMap.set(p.code, plan.id);

    for (const f of p.features) {
      await prisma.planFeature.upsert({
        where: { planId_featureKey: { planId: plan.id, featureKey: f.featureKey } },
        update: { isEnabled: f.isEnabled, limitValue: f.limitValue },
        create: { planId: plan.id, featureKey: f.featureKey, isEnabled: f.isEnabled, limitValue: f.limitValue },
      });
    }
  }
  return planMap;
}

async function upsertUser(params: {
  email: string;
  fullName: string;
  passwordHash: string;
  phone?: string;
  isPlatformUser?: boolean;
}) {
  return prisma.user.upsert({
    where: { email: params.email },
    update: {},
    create: {
      email: params.email,
      phone: params.phone,
      passwordHash: params.passwordHash,
      isPlatformUser: params.isPlatformUser ?? false,
      status: UserStatus.ACTIVE,
      profile: {
        create: {
          fullName: params.fullName,
          preferredLocale: "en-IN",
          timezone: "Asia/Kolkata",
        },
      },
    },
  });
}

async function main() {
  await prisma.$executeRaw`SELECT set_config('app.rls_bypass', 'true', false)`;

  const demoPasswordHash = await argon2.hash("Facility360@Demo!");
  const roleMap = await seedPermissionsAndRoles();
  const planMap = await seedPlans();

  // 1. Platform Super Admin (Facility360 Technologies Pvt. Ltd.)
  const superAdmin = await upsertUser({
    email: "superadmin@facility360.in",
    fullName: "Facility360 Platform Super Admin",
    passwordHash: demoPasswordHash,
    phone: "+919800000001",
    isPlatformUser: true,
  });

  const superAdminRoleId = roleMap.get("PLATFORM_SUPER_ADMIN")!;
  const existingSaRole = await prisma.userRoleAssignment.findFirst({
    where: { tenantId: null, userId: superAdmin.id, roleId: superAdminRoleId },
  });
  if (!existingSaRole) {
    const assignment = await prisma.userRoleAssignment.create({
      data: {
        tenantId: null,
        userId: superAdmin.id,
        roleId: superAdminRoleId,
      },
    });
    await prisma.accessScope.create({
      data: {
        tenantId: null,
        assignmentId: assignment.id,
        scopeType: ScopeType.PLATFORM,
      },
    });
  }

  // 2. First Operational Customer Tenant: Universal Venguard Group (UVG)
  const uvg = await prisma.organisation.upsert({
    where: { slug: "uvg" },
    update: {},
    create: {
      name: "Universal Venguard Group",
      slug: "uvg",
      legalName: "Universal Venguard Group Private Limited",
      orgType: OrgType.FM_COMPANY,
      gstin: "27AABCU9603R1ZM",
      status: OrgStatus.ACTIVE,
      defaultLocale: "en-IN",
      defaultCurrency: "INR",
      defaultTimezone: "Asia/Kolkata",
    },
  });

  const existingUvgSub = await prisma.organisationSubscription.findFirst({
    where: { tenantId: uvg.id },
  });
  if (!existingUvgSub) {
    await prisma.organisationSubscription.create({
      data: {
        tenantId: uvg.id,
        planId: planMap.get("ENTERPRISE")!,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      },
    });
  }

  for (const cat of UVG_SERVICE_CATEGORIES) {
    await prisma.serviceCategory.upsert({
      where: { tenantId_code: { tenantId: uvg.id, code: cat.code } },
      update: { name: cat.name },
      create: { tenantId: uvg.id, code: cat.code, name: cat.name },
    });
  }

  // UVG Clients & Multi-Type Properties
  let uvgCommercialClient = await prisma.client.findFirst({
    where: { tenantId: uvg.id, name: "Apex Tech Holdings Pvt. Ltd." },
  });
  if (!uvgCommercialClient) {
    uvgCommercialClient = await prisma.client.create({
      data: {
        tenantId: uvg.id,
        name: "Apex Tech Holdings Pvt. Ltd.",
        gstin: "27AABCA1234B1Z5",
        contactName: "Rajesh Kulkarni",
        contactEmail: "rajesh.kulkarni@apextech.example",
        contactPhone: "+919820011223",
      },
    });
  }

  const uvgBusinessPark = await prisma.property.upsert({
    where: { tenantId_code: { tenantId: uvg.id, code: "UVG-APEX-BLR" } },
    update: {},
    create: {
      tenantId: uvg.id,
      clientId: uvgCommercialClient.id,
      name: "Apex Tech Business Park",
      code: "UVG-APEX-BLR",
      category: PropertyCategory.COMMERCIAL,
      addressLine1: "Outer Ring Road, Bellandur",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      postalCode: "560103",
      hierarchyConfig: DEFAULT_HIERARCHY_PRESETS[PropertyCategoryCode.COMMERCIAL] as unknown as Prisma.InputJsonValue,
    },
  });

  const apexBuilding = await prisma.building.upsert({
    where: {
      tenantId_propertyId_code: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        code: "TOWER-A",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgBusinessPark.id,
      name: "Corporate Tower A",
      code: "TOWER-A",
      totalFloors: 10,
    },
  });

  const apexFloor1 = await prisma.floor.upsert({
    where: {
      tenantId_buildingId_floorNumber: {
        tenantId: uvg.id,
        buildingId: apexBuilding.id,
        floorNumber: 1,
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      buildingId: apexBuilding.id,
      floorNumber: 1,
      label: "Floor 1",
    },
  });

  await prisma.unit.upsert({
    where: {
      tenantId_floorId_unitNumber: {
        tenantId: uvg.id,
        floorId: apexFloor1.id,
        unitNumber: "101",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      floorId: apexFloor1.id,
      unitNumber: "101",
      unitType: UnitType.OFFICE_SUITE,
      occupancyStatus: OccupancyStatus.LEASED_OFFICE,
      areaSqft: 4500,
    },
  });

  const uvgSociety = await prisma.property.upsert({
    where: { tenantId_code: { tenantId: uvg.id, code: "UVG-EMERALD-MUM" } },
    update: {},
    create: {
      tenantId: uvg.id,
      name: "Emerald Greens Co-op Housing Society",
      code: "UVG-EMERALD-MUM",
      category: PropertyCategory.RESIDENTIAL,
      addressLine1: "Powai Lake Road",
      city: "Mumbai",
      state: "Maharashtra",
      country: "India",
      postalCode: "400076",
      hierarchyConfig: DEFAULT_HIERARCHY_PRESETS[PropertyCategoryCode.RESIDENTIAL] as unknown as Prisma.InputJsonValue,
    },
  });

  const emeraldBuilding = await prisma.building.upsert({
    where: {
      tenantId_propertyId_code: {
        tenantId: uvg.id,
        propertyId: uvgSociety.id,
        code: "WING-A",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgSociety.id,
      name: "Emerald Wing A",
      code: "WING-A",
      totalFloors: 18,
    },
  });

  const emeraldFloor5 = await prisma.floor.upsert({
    where: {
      tenantId_buildingId_floorNumber: {
        tenantId: uvg.id,
        buildingId: emeraldBuilding.id,
        floorNumber: 5,
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      buildingId: emeraldBuilding.id,
      floorNumber: 5,
      label: "5th Floor",
    },
  });

  await prisma.unit.upsert({
    where: {
      tenantId_floorId_unitNumber: {
        tenantId: uvg.id,
        floorId: emeraldFloor5.id,
        unitNumber: "A-501",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      floorId: emeraldFloor5.id,
      unitNumber: "A-501",
      unitType: UnitType.APARTMENT,
      occupancyStatus: OccupancyStatus.OWNER_OCCUPIED,
      areaSqft: 1450,
    },
  });

  // UVG Demo Users across roles
  const uvgUsers = [
    {
      email: "owner@uvg.example",
      fullName: "Arjun Deshmukh (UVG Org Owner)",
      roleCode: "ORG_OWNER",
      scopeType: ScopeType.ORGANISATION,
      scopeEntityId: uvg.id,
    },
    {
      email: "pm@uvg.example",
      fullName: "Meera Nair (UVG Property Manager)",
      roleCode: "PROPERTY_MANAGER",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgBusinessPark.id,
    },
    {
      email: "resident@uvg.example",
      fullName: "Priya Sharma (Emerald Resident)",
      roleCode: "PROPERTY_OWNER",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgSociety.id,
    },
    {
      email: "employee@uvg.example",
      fullName: "Rohan Verma (Apex Office Employee)",
      roleCode: "OFFICE_EMPLOYEE",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgBusinessPark.id,
    },
  ];

  for (const u of uvgUsers) {
    const user = await upsertUser({
      email: u.email,
      fullName: u.fullName,
      passwordHash: demoPasswordHash,
    });
    await prisma.organisationMember.upsert({
      where: { tenantId_userId: { tenantId: uvg.id, userId: user.id } },
      update: {},
      create: { tenantId: uvg.id, userId: user.id, memberType: "STAFF" },
    });
    const roleId = roleMap.get(u.roleCode)!;
    const assignment = await prisma.userRoleAssignment.upsert({
      where: {
        tenantId_userId_roleId: { tenantId: uvg.id, userId: user.id, roleId },
      },
      update: {},
      create: { tenantId: uvg.id, userId: user.id, roleId },
    });
    const existingScope = await prisma.accessScope.findFirst({
      where: { assignmentId: assignment.id },
    });
    if (!existingScope) {
      await prisma.accessScope.create({
        data: {
          tenantId: uvg.id,
          assignmentId: assignment.id,
          scopeType: u.scopeType,
          scopeEntityId: u.scopeEntityId,
        },
      });
    }
  }

  // 3. Second Independent Tenant (Horizon Realty Group) — proves strict isolation
  const horizon = await prisma.organisation.upsert({
    where: { slug: "horizon" },
    update: {},
    create: {
      name: "Horizon Realty Group",
      slug: "horizon",
      legalName: "Horizon Realty Management LLP",
      orgType: OrgType.RESIDENTIAL_SOCIETY,
      status: OrgStatus.ACTIVE,
    },
  });

  await prisma.property.upsert({
    where: { tenantId_code: { tenantId: horizon.id, code: "HRZ-SKY-PUN" } },
    update: {},
    create: {
      tenantId: horizon.id,
      name: "Horizon Skyline Residences",
      code: "HRZ-SKY-PUN",
      category: PropertyCategory.RESIDENTIAL,
      addressLine1: "Baner Road",
      city: "Pune",
      state: "Maharashtra",
      country: "India",
      postalCode: "411045",
      hierarchyConfig: DEFAULT_HIERARCHY_PRESETS[PropertyCategoryCode.RESIDENTIAL] as unknown as Prisma.InputJsonValue,
    },
  });

  const horizonOwner = await upsertUser({
    email: "owner@horizon.example",
    fullName: "Vikram Joshi (Horizon Owner)",
    passwordHash: demoPasswordHash,
  });
  await prisma.organisationMember.upsert({
    where: { tenantId_userId: { tenantId: horizon.id, userId: horizonOwner.id } },
    update: {},
    create: { tenantId: horizon.id, userId: horizonOwner.id, memberType: "STAFF" },
  });
  const orgOwnerRoleId = roleMap.get("ORG_OWNER")!;
  const hAssign = await prisma.userRoleAssignment.upsert({
    where: {
      tenantId_userId_roleId: {
        tenantId: horizon.id,
        userId: horizonOwner.id,
        roleId: orgOwnerRoleId,
      },
    },
    update: {},
    create: { tenantId: horizon.id, userId: horizonOwner.id, roleId: orgOwnerRoleId },
  });
  const existingHScope = await prisma.accessScope.findFirst({
    where: { assignmentId: hAssign.id },
  });
  if (!existingHScope) {
    await prisma.accessScope.create({
      data: {
        tenantId: horizon.id,
        assignmentId: hAssign.id,
        scopeType: ScopeType.ORGANISATION,
        scopeEntityId: horizon.id,
      },
    });
  }

  console.log("Seed completed: Platform Super Admin, Plans, UVG (Tenant 1), Horizon (Tenant 2).");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
