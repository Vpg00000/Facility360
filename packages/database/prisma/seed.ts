import crypto from "node:crypto";
import argon2 from "argon2";
import {
  DomainVerificationStatus,
  OccupancyStatus,
  OrgStatus,
  OrgType,
  Prisma,
  PrismaClient,
  PropertyCategory,
  RoleTier,
  ScopeType,
  SubscriptionStatus,
  TenantDomainType,
  UnitType,
  UserStatus,
  SupportTeamType,
  TicketDomain,
  TicketPriority,
  TicketType,
  SLAStatus,
  EscalationLevel,
  KnowledgeArticleStatus,
  KnowledgeVisibility,
  CSATRatingScale,
  AutomationTrigger,
  AutomationAction,
  FeedbackType,
} from "@prisma/client";
import {
  PERMISSION_CATALOGUE,
  PERMISSIONS,
  SYSTEM_ROLE_DEFINITIONS,
} from "@facility360/permissions";
import { DEFAULT_HIERARCHY_PRESETS } from "@facility360/tenancy";
import { PropertyCategoryCode } from "@facility360/shared-types";
import { seedUniversalProperties } from "./seed-properties";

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
  for (const p of PERMISSION_CATALOGUE) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: {
        name: p.name,
        module: p.module,
        domain: p.domain,
        resource: p.resource,
        action: p.action,
        description: p.description,
        sensitivity: p.sensitivity,
        isTenantAssignable: p.isTenantAssignable,
        isActive: true,
      },
      create: {
        code: p.code,
        name: p.name,
        module: p.module,
        domain: p.domain,
        resource: p.resource,
        action: p.action,
        description: p.description,
        sensitivity: p.sensitivity,
        isTenantAssignable: p.isTenantAssignable,
        isActive: true,
      },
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
          description: r.description,
          tier: r.tier as RoleTier,
          defaultScopeType: r.defaultScopeType as unknown as ScopeType,
          requiresMfa: r.requiresMfa,
          isSystem: true,
          isActive: true,
        },
      });
    } else {
      role = await prisma.role.update({
        where: { id: role.id },
        data: {
          name: r.name,
          description: r.description,
          tier: r.tier as RoleTier,
          defaultScopeType: r.defaultScopeType as unknown as ScopeType,
          requiresMfa: r.requiresMfa,
          isSystem: true,
          isActive: true,
        },
      });
    }
    roleMap.set(r.code, role.id);

    const desiredPermIds: string[] = [];
    for (const permCode of r.permissions) {
      const permId = permByCode.get(permCode);
      if (permId) {
        desiredPermIds.push(permId);
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
          update: {},
          create: { roleId: role.id, permissionId: permId },
        });
      }
    }
    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.id,
        permissionId: { notIn: desiredPermIds },
      },
    });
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
      code: "BUSINESS",
      name: "Business",
      basePriceInr: 24999,
      features: [
        { featureKey: "mod_properties", isEnabled: true, limitValue: 100 },
        { featureKey: "mod_helpdesk", isEnabled: true, limitValue: null },
        { featureKey: "mod_visitors", isEnabled: true, limitValue: null },
        { featureKey: "mod_pm", isEnabled: true, limitValue: null },
        { featureKey: "mod_workplace", isEnabled: true, limitValue: null },
        { featureKey: "mod_assets", isEnabled: true, limitValue: null },
        { featureKey: "mod_finance_erp", isEnabled: true, limitValue: null },
        { featureKey: "max_users", isEnabled: true, limitValue: 2000 },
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
        { featureKey: "mod_white_label", isEnabled: true, limitValue: null },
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

  const addons = [
    {
      code: "ADDON_WHITE_LABEL",
      name: "White-Label Custom Branding & CNAME",
      description: "Custom logo, brand palette, support email, and powered-by badge removal.",
      featureKey: "mod_white_label",
      limitBoost: null,
      monthlyPriceInr: 7999,
    },
    {
      code: "ADDON_EXTRA_PROPERTIES_10",
      name: "10 Additional Properties Pack",
      description: "Raises tenant active property cap by +10 properties.",
      featureKey: "mod_properties",
      limitBoost: 10,
      monthlyPriceInr: 2999,
    },
    {
      code: "ADDON_AI_PACK",
      name: "FACILITY360 AI Operational Intelligence",
      description: "Enable natural-language operational summaries and anomaly insights.",
      featureKey: "mod_ai_assistant",
      limitBoost: null,
      monthlyPriceInr: 4999,
    },
  ];

  for (const addon of addons) {
    await prisma.subscriptionAddon.upsert({
      where: { code: addon.code },
      update: {
        name: addon.name,
        description: addon.description,
        featureKey: addon.featureKey,
        limitBoost: addon.limitBoost,
        monthlyPriceInr: addon.monthlyPriceInr,
      },
      create: addon,
    });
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

  const roleMap = await seedPermissionsAndRoles();
  const planMap = await seedPlans();

  const rawSeedPassword =
    process.env.BOOTSTRAP_SUPERADMIN_PASSWORD ||
    process.env.SEED_DEMO_PASSWORD ||
    (process.env.NODE_ENV === "production" ? "" : `${crypto.randomBytes(16).toString("base64url")}!9Aa`);
  if (!rawSeedPassword) {
    console.log(
      "[db:seed] Core permissions, roles, and plans seeded. Skipping non-core user seeding without BOOTSTRAP_SUPERADMIN_PASSWORD."
    );
    return;
  }
  const demoPasswordHash = await argon2.hash(rawSeedPassword);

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

  const apexSuite101 = await prisma.unit.upsert({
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

  const emeraldUnit501 = await prisma.unit.upsert({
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
      email: "societyadmin@uvg.example",
      fullName: "Sunita Kulkarni (Emerald Society Admin)",
      roleCode: "SOCIETY_ADMIN",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgSociety.id,
    },
    {
      email: "resident@uvg.example",
      fullName: "Priya Sharma (Emerald Resident)",
      roleCode: "PROPERTY_OWNER",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgSociety.id,
    },
    {
      email: "family@uvg.example",
      fullName: "Kabir Sharma (Emerald Family Member)",
      roleCode: "FAMILY_MEMBER",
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
    {
      email: "guard@uvg.example",
      fullName: "Suresh Patil (Emerald Security Guard)",
      roleCode: "SECURITY_GUARD",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgSociety.id,
    },
    {
      email: "tech@uvg.example",
      fullName: "Deepak Yadav (UVG HVAC Technician)",
      roleCode: "TECHNICIAN",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgBusinessPark.id,
    },
    {
      email: "hk@uvg.example",
      fullName: "Lakshmi Devi (UVG Housekeeping Staff)",
      roleCode: "HOUSEKEEPING_STAFF",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgBusinessPark.id,
    },
    {
      email: "supervisor@uvg.example",
      fullName: "Karan Mehta (UVG Site Supervisor)",
      roleCode: "SITE_SUPERVISOR",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgBusinessPark.id,
    },
    {
      email: "officeadmin@uvg.example",
      fullName: "Neha Kapoor (Apex Office Admin)",
      roleCode: "OFFICE_ADMIN",
      scopeType: ScopeType.PROPERTY,
      scopeEntityId: uvgBusinessPark.id,
    },
    {
      email: "finance@uvg.example",
      fullName: "Raghav Iyer (UVG Finance Manager)",
      roleCode: "ORG_FINANCE_MANAGER",
      scopeType: ScopeType.ORGANISATION,
      scopeEntityId: uvg.id,
    },
    {
      email: "procurement@uvg.example",
      fullName: "Ananya Verma (UVG Procurement Manager)",
      roleCode: "ORG_PROCUREMENT_MANAGER",
      scopeType: ScopeType.ORGANISATION,
      scopeEntityId: uvg.id,
    },
  ];

  const seededUsersByEmail = new Map<string, string>();
  for (const u of uvgUsers) {
    const user = await upsertUser({
      email: u.email,
      fullName: u.fullName,
      passwordHash: demoPasswordHash,
    });
    seededUsersByEmail.set(u.email, user.id);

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

  // Phase 2 UVG Seed: Occupancies, Notice, Poll, Amenity, Event, Maintenance Bill
  const residentId = seededUsersByEmail.get("resident@uvg.example")!;
  const familyId = seededUsersByEmail.get("family@uvg.example")!;
  const employeeId = seededUsersByEmail.get("employee@uvg.example")!;
  const orgOwnerId = seededUsersByEmail.get("owner@uvg.example")!;

  await prisma.propertyOccupancy.upsert({
    where: {
      tenantId_unitId_userId_isActive: {
        tenantId: uvg.id,
        unitId: emeraldUnit501.id,
        userId: residentId,
        isActive: true,
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgSociety.id,
      unitId: emeraldUnit501.id,
      userId: residentId,
      occupancyRole: "OWNER",
      delegatedPermissions: { canViewDues: true, canPayMaintenance: true, canApproveVisitors: true },
    },
  });

  await prisma.propertyOccupancy.upsert({
    where: {
      tenantId_unitId_userId_isActive: {
        tenantId: uvg.id,
        unitId: emeraldUnit501.id,
        userId: familyId,
        isActive: true,
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgSociety.id,
      unitId: emeraldUnit501.id,
      userId: familyId,
      occupancyRole: "FAMILY_MEMBER",
      delegatedPermissions: { canViewDues: false, canPayMaintenance: false, canApproveVisitors: true },
    },
  });

  await prisma.propertyOccupancy.upsert({
    where: {
      tenantId_unitId_userId_isActive: {
        tenantId: uvg.id,
        unitId: apexSuite101.id,
        userId: employeeId,
        isActive: true,
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgBusinessPark.id,
      unitId: apexSuite101.id,
      userId: employeeId,
      occupancyRole: "OFFICE_EMPLOYEE",
    },
  });

  const existingAmenity = await prisma.amenity.findFirst({
    where: { tenantId: uvg.id, propertyId: uvgSociety.id, name: "Emerald Clubhouse Banquet" },
  });
  if (!existingAmenity) {
    await prisma.amenity.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgSociety.id,
        name: "Emerald Clubhouse Banquet",
        category: "CLUBHOUSE",
        capacity: 80,
        feePerSlotInr: 2500,
        requiresApproval: false,
      },
    });
  }

  const existingNotice = await prisma.announcementPost.findFirst({
    where: { tenantId: uvg.id, propertyId: uvgSociety.id },
  });
  if (!existingNotice) {
    await prisma.announcementPost.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgSociety.id,
        authorId: orgOwnerId,
        title: "Annual Fire Safety & DG Mock Drill — Saturday 10:00 AM",
        body: "All Emerald Wing A residents are requested to note the scheduled fire safety drill conducted by UVG Technical Services.",
        category: "MAINTENANCE",
        isPinned: true,
      },
    });
  }

  const existingEvent = await prisma.communityEvent.findFirst({
    where: { tenantId: uvg.id, propertyId: uvgSociety.id },
  });
  if (!existingEvent) {
    await prisma.communityEvent.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgSociety.id,
        organiserId: residentId,
        title: "Emerald Winter Cultural Evening",
        description: "Music, kids activities, and community dinner at the Clubhouse Lawn.",
        category: "CULTURAL",
        location: "Emerald Clubhouse Lawn",
        startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000),
        maxCapacity: 100,
        registrationFeeInr: 0,
        status: "PUBLISHED",
        approvedById: orgOwnerId,
      },
    });
  }

  await prisma.maintenanceBill.upsert({
    where: {
      tenantId_unitId_billingMonth: {
        tenantId: uvg.id,
        unitId: emeraldUnit501.id,
        billingMonth: "2026-12",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgSociety.id,
      unitId: emeraldUnit501.id,
      billNumber: "BILL-UVG-202612-A501",
      billingMonth: "2026-12",
      amountInr: 4500,
      taxInr: 810,
      lateFeeInr: 0,
      totalInr: 5310,
      dueDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    },
  });

  // Phase 3 UVG Seed: Employees, Shifts, Assets, PM Schedule, Housekeeping Zone, SLA, Patrol Checkpoint
  const techId = seededUsersByEmail.get("tech@uvg.example")!;
  const hkId = seededUsersByEmail.get("hk@uvg.example")!;
  const supervisorId = seededUsersByEmail.get("supervisor@uvg.example")!;
  const guardId = seededUsersByEmail.get("guard@uvg.example")!;

  const phase3Employees = [
    { userId: techId, code: "UVG-EMP-101", dept: "Technical Maintenance", desig: "Senior HVAC Technician", propId: uvgBusinessPark.id },
    { userId: hkId, code: "UVG-EMP-102", dept: "Housekeeping", desig: "Housekeeping Executive", propId: uvgBusinessPark.id },
    { userId: supervisorId, code: "UVG-EMP-103", dept: "Site Operations", desig: "Site Supervisor", propId: uvgBusinessPark.id },
    { userId: guardId, code: "UVG-EMP-104", dept: "Security", desig: "Security Guard", propId: uvgSociety.id },
  ];

  for (const emp of phase3Employees) {
    await prisma.employee.upsert({
      where: { tenantId_userId: { tenantId: uvg.id, userId: emp.userId } },
      update: {},
      create: {
        tenantId: uvg.id,
        userId: emp.userId,
        employeeCode: emp.code,
        department: emp.dept,
        designation: emp.desig,
        primaryPropertyId: emp.propId,
      },
    });
  }

  const existingShift = await prisma.shift.findFirst({
    where: { tenantId: uvg.id, propertyId: uvgBusinessPark.id, name: "Morning Shift (08:00-17:00)" },
  });
  if (!existingShift) {
    await prisma.shift.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        name: "Morning Shift (08:00-17:00)",
        startTime: "08:00",
        endTime: "17:00",
        geofenceLat: 12.9279,
        geofenceLng: 77.6762,
        geofenceRadiusMeters: 300,
      },
    });
  }

  let chillerAsset = await prisma.asset.findFirst({
    where: { tenantId: uvg.id, propertyId: uvgBusinessPark.id, qrToken: "F360-AST-HVAC01" },
  });
  if (!chillerAsset) {
    chillerAsset = await prisma.asset.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        name: "Main Chiller Unit HVAC-01",
        category: "HVAC",
        serialNumber: "TRN-CH-88412",
        qrToken: "F360-AST-HVAC01",
        locationLabel: "Apex Tower A — Rooftop Plant",
        amcVendorName: "CoolTech HVAC Services",
        purchaseCostInr: 1850000,
      },
    });
  }

  const existingPm = await prisma.maintenanceSchedule.findFirst({
    where: { tenantId: uvg.id, assetId: chillerAsset.id },
  });
  if (!existingPm) {
    await prisma.maintenanceSchedule.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        assetId: chillerAsset.id,
        title: "Monthly Chiller Filter & Refrigerant Inspection",
        frequency: "MONTHLY",
        checklistTemplateJson: [
          "Inspect suction & discharge pressure gauges",
          "Clean condenser coils and air filters",
          "Verify amperage draw and compressor vibration",
        ] as unknown as Prisma.InputJsonValue,
        nextDueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      },
    });
  }

  const existingHkZone = await prisma.housekeepingZone.findFirst({
    where: { tenantId: uvg.id, propertyId: uvgBusinessPark.id, qrToken: "F360-HK-LOBBY-A" },
  });
  if (!existingHkZone) {
    await prisma.housekeepingZone.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        name: "Tower A Main Lobby & Reception",
        floorLabel: "Ground Floor",
        frequency: "TWICE_DAILY",
        qrToken: "F360-HK-LOBBY-A",
        checklistTemplateJson: [
          "Mop granite floor with disinfectant",
          "Sanitize glass doors and reception desk",
          "Empty waste bins and replace liners",
        ] as unknown as Prisma.InputJsonValue,
      },
    });
  }

  await prisma.slaPolicy.upsert({
    where: {
      tenantId_targetType_priority: {
        tenantId: uvg.id,
        targetType: "WORK_ORDER",
        priority: "URGENT",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      name: "Urgent Technical Response SLA",
      code: "SLA-WO-URGENT",
      targetType: "WORK_ORDER",
      priority: "URGENT",
      firstResponseTargetMinutes: 30,
      resolutionTargetMinutes: 240,
      acknowledgementTargetMinutes: 15,
      assignmentTargetMinutes: 30,
    },
  });

  const existingPatrol = await prisma.patrolCheckpoint.findFirst({
    where: { tenantId: uvg.id, propertyId: uvgSociety.id, qrToken: "F360-PTL-GATE1" },
  });
  if (!existingPatrol) {
    await prisma.patrolCheckpoint.create({
      data: {
        tenantId: uvg.id,
        propertyId: uvgSociety.id,
        name: "Emerald Main Gate Checkpoint",
        locationLabel: "Main Entry Boom Barrier",
        qrToken: "F360-PTL-GATE1",
      },
    });
  }

  // Phase 4 UVG Seed: Corporate Workplace (Departments, Desks, Meeting Rooms, Parking)
  const engDept = await prisma.officeDepartment.upsert({
    where: {
      tenantId_propertyId_code: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        code: "ENG-CLOUD",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgBusinessPark.id,
      name: "Engineering & Cloud Operations",
      code: "ENG-CLOUD",
    },
  });

  for (const deskCode of ["BLR-F1-D01", "BLR-F1-D02", "BLR-F1-D03"]) {
    await prisma.officeWorkstation.upsert({
      where: {
        tenantId_propertyId_deskCode: {
          tenantId: uvg.id,
          propertyId: uvgBusinessPark.id,
          deskCode,
        },
      },
      update: {},
      create: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        floorId: apexFloor1.id,
        departmentId: engDept.id,
        deskCode,
        isHotDesk: true,
        hasMonitor: true,
      },
    });
  }

  await prisma.meetingRoom.upsert({
    where: {
      tenantId_propertyId_roomCode: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        roomCode: "MR-SAHYADRI",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgBusinessPark.id,
      floorId: apexFloor1.id,
      name: "Sahyadri Boardroom",
      roomCode: "MR-SAHYADRI",
      capacity: 12,
      hasAv: true,
      hasVideoConf: true,
    },
  });

  await prisma.parkingSpace.upsert({
    where: {
      tenantId_propertyId_slotCode: {
        tenantId: uvg.id,
        propertyId: uvgBusinessPark.id,
        slotCode: "P-B1-01",
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgBusinessPark.id,
      slotCode: "P-B1-01",
      slotType: "FOUR_WHEELER",
      evEnabled: true,
    },
  });

  // Phase 5 UVG Seed: Contract, Vendor, Store, Spare Parts, Cost Centre & Effective-Dated GST Rules
  await prisma.serviceContract.upsert({
    where: {
      tenantId_contractNumber: { tenantId: uvg.id, contractNumber: "UVG-CON-2026-01" },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      clientId: uvgCommercialClient.id,
      propertyId: uvgBusinessPark.id,
      contractNumber: "UVG-CON-2026-01",
      title: "Apex Tech Park Integrated FM Annual Retainer",
      contractValueInr: 4800000,
      startsAt: new Date("2026-01-01T00:00:00.000Z"),
      endsAt: new Date("2026-12-31T23:59:59.000Z"),
      createdBy: orgOwnerId,
    },
  });

  let uvgVendor = await prisma.vendor.findFirst({
    where: { tenantId: uvg.id, contactEmail: "orders@kaverihvac.example" },
  });
  if (!uvgVendor) {
    uvgVendor = await prisma.vendor.create({
      data: {
        tenantId: uvg.id,
        name: "Kaveri HVAC & Electrical Supplies",
        category: "HVAC_SPARES",
        gstin: "29AAACK5566D1Z2",
        contactName: "Manoj Shetty",
        contactEmail: "orders@kaverihvac.example",
        contactPhone: "+919845011223",
      },
    });
  }

  const apexStore = await prisma.inventoryStore.upsert({
    where: { tenantId_code: { tenantId: uvg.id, code: "STORE-APEX-01" } },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgBusinessPark.id,
      name: "Apex Tech Park Central Store",
      code: "STORE-APEX-01",
    },
  });

  const hvacFilterItem = await prisma.inventoryItem.upsert({
    where: { tenantId_sku: { tenantId: uvg.id, sku: "SKU-HVAC-FIL-01" } },
    update: {},
    create: {
      tenantId: uvg.id,
      sku: "SKU-HVAC-FIL-01",
      name: "MERV-13 Chiller Air Filter",
      category: "HVAC",
      hsnCode: "8415",
      uom: "UNIT",
      reorderLevel: 10,
    },
  });

  await prisma.stockBalance.upsert({
    where: {
      tenantId_storeId_itemId: {
        tenantId: uvg.id,
        storeId: apexStore.id,
        itemId: hvacFilterItem.id,
      },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      storeId: apexStore.id,
      itemId: hvacFilterItem.id,
      quantity: 25,
    },
  });

  await prisma.costCentre.upsert({
    where: { tenantId_code: { tenantId: uvg.id, code: "CC-APEX-IFM" } },
    update: {},
    create: {
      tenantId: uvg.id,
      propertyId: uvgBusinessPark.id,
      code: "CC-APEX-IFM",
      name: "Apex Park Operations Cost Centre",
      budgetInr: 1500000,
    },
  });

  const taxSeedRules = [
    {
      hsnSacCode: "998533",
      description: "Integrated Facility Management & Housekeeping Services",
      ratePercent: 18,
      effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
    },
    {
      hsnSacCode: "8415",
      description: "Air Conditioning & HVAC Equipment Parts",
      ratePercent: 28,
      effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
    },
    {
      hsnSacCode: "9963",
      description: "Pantry & Workplace Hospitality Services",
      ratePercent: 5,
      effectiveFrom: new Date("2024-01-01T00:00:00.000Z"),
    },
  ];
  for (const rule of taxSeedRules) {
    const existingRule = await prisma.taxRule.findFirst({
      where: {
        tenantId: uvg.id,
        hsnSacCode: rule.hsnSacCode,
        effectiveFrom: rule.effectiveFrom,
      },
    });
    if (!existingRule) {
      await prisma.taxRule.create({
        data: {
          tenantId: uvg.id,
          hsnSacCode: rule.hsnSacCode,
          description: rule.description,
          ratePercent: rule.ratePercent,
          effectiveFrom: rule.effectiveFrom,
        },
      });
    }
  }

  // Phase 8 UVG Seed: Smart Utility Meter Baseline & IoT Integration
  const existingMeterCount = await prisma.utilityMeterReading.count({
    where: { tenantId: uvg.id, propertyId: uvgBusinessPark.id },
  });
  if (existingMeterCount === 0) {
    await prisma.utilityMeterReading.createMany({
      data: [
        {
          tenantId: uvg.id,
          propertyId: uvgBusinessPark.id,
          meterCode: "MTR-APEX-ELEC-01",
          utilityType: "ELECTRICITY",
          readingValue: 4120.5,
          unit: "KWH",
          source: "SMART_METER_IOT",
          isAnomaly: false,
          recordedById: orgOwnerId,
        },
        {
          tenantId: uvg.id,
          propertyId: uvgBusinessPark.id,
          meterCode: "MTR-APEX-ELEC-01",
          utilityType: "ELECTRICITY",
          readingValue: 4255.0,
          unit: "KWH",
          source: "SMART_METER_IOT",
          isAnomaly: false,
          recordedById: orgOwnerId,
        },
        {
          tenantId: uvg.id,
          propertyId: uvgBusinessPark.id,
          meterCode: "MTR-APEX-WATER-01",
          utilityType: "WATER",
          readingValue: 310.2,
          unit: "KL",
          source: "MANUAL",
          isAnomaly: false,
          recordedById: orgOwnerId,
        },
      ],
    });
  }

  await prisma.integrationConnection.upsert({
    where: {
      tenantId_providerKey: { tenantId: uvg.id, providerKey: "SMART_METER_MQTT" },
    },
    update: {},
    create: {
      tenantId: uvg.id,
      providerKey: "SMART_METER_MQTT",
      displayName: "Apex BMS Modbus/MQTT Smart Meter Gateway",
      endpointUrl: "https://iot-gateway.uvg.example/v1/ingest",
      apiKeyHint: "****91a2",
      isEnabled: true,
      status: "CONNECTED",
      lastSyncedAt: new Date(),
      updatedById: orgOwnerId,
    },
  });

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

  const existingHorizonSub = await prisma.organisationSubscription.findFirst({
    where: { tenantId: horizon.id },
  });
  if (!existingHorizonSub) {
    await prisma.organisationSubscription.create({
      data: {
        tenantId: horizon.id,
        planId: planMap.get("STARTER")!,
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }

  const baseDomain = (process.env.APP_BASE_DOMAIN || "360facility.com").toLowerCase();
  await prisma.tenantDomain.upsert({
    where: { domain: baseDomain },
    update: { verificationStatus: DomainVerificationStatus.ACTIVE },
    create: {
      tenantId: null,
      domain: baseDomain,
      domainType: TenantDomainType.PLATFORM,
      verificationStatus: DomainVerificationStatus.ACTIVE,
      sslStatus: "ACTIVE",
      isPrimary: true,
      activatedAt: new Date(),
    },
  });

  await prisma.tenantDomain.upsert({
    where: { domain: `uvg.${baseDomain}` },
    update: { tenantId: uvg.id, verificationStatus: DomainVerificationStatus.ACTIVE },
    create: {
      tenantId: uvg.id,
      domain: `uvg.${baseDomain}`,
      domainType: TenantDomainType.TENANT_SUBDOMAIN,
      verificationStatus: DomainVerificationStatus.ACTIVE,
      sslStatus: "ACTIVE",
      isPrimary: true,
      verifiedAt: new Date(),
      activatedAt: new Date(),
    },
  });

  await prisma.tenantDomain.upsert({
    where: { domain: `horizon.${baseDomain}` },
    update: { tenantId: horizon.id, verificationStatus: DomainVerificationStatus.ACTIVE },
    create: {
      tenantId: horizon.id,
      domain: `horizon.${baseDomain}`,
      domainType: TenantDomainType.TENANT_SUBDOMAIN,
      verificationStatus: DomainVerificationStatus.ACTIVE,
      sslStatus: "ACTIVE",
      isPrimary: true,
      verifiedAt: new Date(),
      activatedAt: new Date(),
    },
  });

  const uvgBu = await prisma.businessUnit.upsert({
    where: { tenantId_code: { tenantId: uvg.id, code: "IFM-WEST" } },
    update: {},
    create: {
      tenantId: uvg.id,
      name: "West India IFM Division",
      code: "IFM-WEST",
      description: "Integrated Facility Management operations across Maharashtra & Gujarat",
    },
  });

  const uvgHqBranch = await prisma.organisationBranch.upsert({
    where: { tenantId_code: { tenantId: uvg.id, code: "MUM-HQ" } },
    update: {},
    create: {
      tenantId: uvg.id,
      businessUnitId: uvgBu.id,
      name: "Mumbai Corporate Headquarters",
      code: "MUM-HQ",
      addressLine1: "Bandra Kurla Complex",
      city: "Mumbai",
      state: "Maharashtra",
      country: "India",
      postalCode: "400051",
      isHeadquarters: true,
    },
  });

  for (const dept of [
    { code: "OPS", name: "Operations & Site Management" },
    { code: "SEC", name: "Security & Patrol Services" },
    { code: "FIN", name: "Finance & Client Billing" },
    { code: "HR", name: "Workforce & HR" },
  ]) {
    await prisma.organisationDepartment.upsert({
      where: { tenantId_code: { tenantId: uvg.id, code: dept.code } },
      update: {},
      create: {
        tenantId: uvg.id,
        businessUnitId: uvgBu.id,
        branchId: uvgHqBranch.id,
        name: dept.name,
        code: dept.code,
      },
    });
  }

  await seedUniversalProperties(prisma, uvg.id);

  // Seed Helpdesk Default Data for UVG
  await seedHelpdeskDefaults(prisma, uvg.id);

  console.log("Seed completed: Platform Super Admin, Plans, UVG (Tenant 1), Horizon (Tenant 2).");
}

async function seedHelpdeskDefaults(prisma: PrismaClient, tenantId: string) {
  console.log("Seeding Helpdesk defaults...");

  const kbAuthor = await prisma.organisationMember.findFirst({
    where: { tenantId, status: "ACTIVE" },
    select: { userId: true },
  });
  const kbAuthorId = kbAuthor?.userId ?? null;

  // Create default SLA Calendar
  const defaultCalendar = await prisma.slaCalendar.upsert({
    where: { tenantId_name_isDefault: { tenantId, name: "Standard Business Hours", isDefault: true } },
    update: {},
    create: {
      tenantId,
      name: "Standard Business Hours",
      timezone: "Asia/Kolkata",
      isDefault: true,
      workingDaysJson: {
        monday: { start: "09:00", end: "18:00" },
        tuesday: { start: "09:00", end: "18:00" },
        wednesday: { start: "09:00", end: "18:00" },
        thursday: { start: "09:00", end: "18:00" },
        friday: { start: "09:00", end: "18:00" },
        saturday: { start: "10:00", end: "14:00" },
        sunday: null,
      },
      holidaysJson: [
        { date: "2026-01-26", name: "Republic Day" },
        { date: "2026-08-15", name: "Independence Day" },
        { date: "2026-10-02", name: "Gandhi Jayanti" },
        { date: "2026-12-25", name: "Christmas" },
      ],
    },
  });

  // Create default SLA Policies
  const slaPolicyUrgent = await prisma.slaPolicy.upsert({
    where: { tenantId_targetType_priority: { tenantId, targetType: "COMPLAINT", priority: "URGENT" } },
    update: {},
    create: {
      tenantId,
      name: "Urgent Response SLA",
      code: "SLA-URGENT",
      targetType: "COMPLAINT",
      priority: "URGENT",
      description: "4-hour first response, 12-hour resolution for urgent tickets",
      domain: "TENANT_HELPDESK",
      applicablePriorities: ["URGENT", "CRITICAL"],
      calendarId: defaultCalendar.id,
      timezone: "Asia/Kolkata",
      firstResponseTargetMinutes: 240,
      resolutionTargetMinutes: 720,
      acknowledgementTargetMinutes: 60,
      assignmentTargetMinutes: 120,
      pauseRulesJson: { waitingForRequester: true, waitingForVendor: true, waitingForParts: true },
      escalationRulesJson: { levels: 3, escalationIntervalMinutes: 180 },
      warningThresholdsJson: { firstResponse: 0.75, resolution: 0.85 },
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const slaPolicyHigh = await prisma.slaPolicy.upsert({
    where: { tenantId_targetType_priority: { tenantId, targetType: "COMPLAINT", priority: "HIGH" } },
    update: {},
    create: {
      tenantId,
      name: "High Priority SLA",
      code: "SLA-HIGH",
      targetType: "COMPLAINT",
      priority: "HIGH",
      description: "8-hour first response, 24-hour resolution for high priority tickets",
      domain: "TENANT_HELPDESK",
      applicablePriorities: ["HIGH"],
      calendarId: defaultCalendar.id,
      timezone: "Asia/Kolkata",
      firstResponseTargetMinutes: 480,
      resolutionTargetMinutes: 1440,
      acknowledgementTargetMinutes: 120,
      assignmentTargetMinutes: 240,
      pauseRulesJson: { waitingForRequester: true, waitingForVendor: true },
      escalationRulesJson: { levels: 3, escalationIntervalMinutes: 240 },
      warningThresholdsJson: { firstResponse: 0.75, resolution: 0.85 },
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const slaPolicyNormal = await prisma.slaPolicy.upsert({
    where: { tenantId_targetType_priority: { tenantId, targetType: "COMPLAINT", priority: "MEDIUM" } },
    update: {},
    create: {
      tenantId,
      name: "Normal Priority SLA",
      code: "SLA-NORMAL",
      targetType: "COMPLAINT",
      priority: "MEDIUM",
      description: "24-hour first response, 72-hour resolution for normal tickets",
      domain: "TENANT_HELPDESK",
      applicablePriorities: ["NORMAL"],
      calendarId: defaultCalendar.id,
      timezone: "Asia/Kolkata",
      firstResponseTargetMinutes: 1440,
      resolutionTargetMinutes: 4320,
      acknowledgementTargetMinutes: 240,
      assignmentTargetMinutes: 480,
      pauseRulesJson: { waitingForRequester: true, waitingForVendor: true },
      escalationRulesJson: { levels: 2, escalationIntervalMinutes: 480 },
      warningThresholdsJson: { firstResponse: 0.75, resolution: 0.85 },
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const slaPolicyLow = await prisma.slaPolicy.upsert({
    where: { tenantId_targetType_priority: { tenantId, targetType: "COMPLAINT", priority: "LOW" } },
    update: {},
    create: {
      tenantId,
      name: "Low Priority SLA",
      code: "SLA-LOW",
      targetType: "COMPLAINT",
      priority: "LOW",
      description: "72-hour first response, 168-hour resolution for low priority tickets",
      domain: "TENANT_HELPDESK",
      applicablePriorities: ["LOW"],
      calendarId: defaultCalendar.id,
      timezone: "Asia/Kolkata",
      firstResponseTargetMinutes: 4320,
      resolutionTargetMinutes: 10080,
      acknowledgementTargetMinutes: 480,
      assignmentTargetMinutes: 1440,
      pauseRulesJson: { waitingForRequester: true, waitingForVendor: true },
      escalationRulesJson: { levels: 1, escalationIntervalMinutes: 1440 },
      warningThresholdsJson: { firstResponse: 0.75, resolution: 0.85 },
      isActive: true,
    },
  });

  // Create default SLA Escalations
  await prisma.slaEscalation.upsert({
    where: { slaPolicyId_level: { slaPolicyId: slaPolicyUrgent.id, level: "LEVEL_1" } },
    update: {},
    create: {
      tenantId: tenantId,
      slaPolicyId: slaPolicyUrgent.id,
      level: "LEVEL_1",
      triggerCondition: "first_response_breach OR resolution_approaching_80",
      targetRole: "SUPERVISOR",
      notificationTemplate: "Urgent ticket {{ticketNumber}} approaching SLA breach. Please review immediately.",
      isActive: true,
    },
  });

  await prisma.slaEscalation.upsert({
    where: { slaPolicyId_level: { slaPolicyId: slaPolicyUrgent.id, level: "LEVEL_2" } },
    update: {},
    create: {
      tenantId: tenantId,
      slaPolicyId: slaPolicyUrgent.id,
      level: "LEVEL_2",
      triggerCondition: "resolution_breach OR first_response_breach_2x",
      targetRole: "MANAGER",
      notificationTemplate: "Critical SLA breach on ticket {{ticketNumber}}. Escalated to management.",
      isActive: true,
    },
  });

  // Create default Ticket Categories
  const catTechnical = await prisma.ticketCategory.upsert({
    where: { tenantId_code: { tenantId, code: "TECHNICAL" } },
    update: {},
    create: {
      tenantId,
      code: "TECHNICAL",
      name: "Technical Maintenance",
      description: "Plumbing, Electrical, HVAC, Lift, Generator, Civil work",
      domain: "TENANT_HELPDESK",
      applicableTypes: ["SERVICE_REQUEST", "COMPLAINT"],
      defaultPriority: "NORMAL",
      applicablePropertyTypes: ["RESIDENTIAL", "COMMERCIAL", "INDUSTRIAL", "MIXED_USE"],
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const catHousekeeping = await prisma.ticketCategory.upsert({
    where: { tenantId_code: { tenantId, code: "HOUSEKEEPING" } },
    update: {},
    create: {
      tenantId,
      code: "HOUSEKEEPING",
      name: "Housekeeping & Cleanliness",
      description: "Common area cleaning, residential cleaning, waste disposal, pest control",
      domain: "TENANT_HELPDESK",
      applicableTypes: ["SERVICE_REQUEST", "COMPLAINT"],
      defaultPriority: "NORMAL",
      applicablePropertyTypes: ["RESIDENTIAL", "COMMERCIAL", "HOSPITALITY"],
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const catProperty = await prisma.ticketCategory.upsert({
    where: { tenantId_code: { tenantId, code: "PROPERTY_COMMUNITY" } },
    update: {},
    create: {
      tenantId,
      code: "PROPERTY_COMMUNITY",
      name: "Property & Community",
      description: "Parking, noise, water supply, drainage, landscaping, amenities",
      domain: "TENANT_HELPDESK",
      applicableTypes: ["COMPLAINT", "SERVICE_REQUEST"],
      defaultPriority: "NORMAL",
      applicablePropertyTypes: ["RESIDENTIAL", "MIXED_USE"],
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const catSecurity = await prisma.ticketCategory.upsert({
    where: { tenantId_code: { tenantId, code: "SECURITY" } },
    update: {},
    create: {
      tenantId,
      code: "SECURITY",
      name: "Security & Access",
      description: "Access control, gate operations, visitor management, guard services",
      domain: "TENANT_HELPDESK",
      applicableTypes: ["SERVICE_REQUEST", "COMPLAINT", "INCIDENT"],
      defaultPriority: "HIGH",
      applicablePropertyTypes: ["RESIDENTIAL", "COMMERCIAL", "INDUSTRIAL", "MIXED_USE"],
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const catOffice = await prisma.ticketCategory.upsert({
    where: { tenantId_code: { tenantId, code: "OFFICE_WORKPLACE" } },
    update: {},
    create: {
      tenantId,
      code: "OFFICE_WORKPLACE",
      name: "Office & Workplace",
      description: "IT support, desk requests, meeting rooms, pantry, office equipment",
      domain: "TENANT_HELPDESK",
      applicableTypes: ["SERVICE_REQUEST", "SUPPORT_TICKET"],
      defaultPriority: "NORMAL",
      applicablePropertyTypes: ["COMMERCIAL", "OFFICE_CAMPUS"],
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const catFinance = await prisma.ticketCategory.upsert({
    where: { tenantId_code: { tenantId, code: "FINANCE_BILLING" } },
    update: {},
    create: {
      tenantId,
      code: "FINANCE_BILLING",
      name: "Finance & Billing",
      description: "Maintenance billing, invoice clarification, payment queries, receipts",
      domain: "TENANT_HELPDESK",
      applicableTypes: ["SUPPORT_TICKET", "QUESTION"],
      defaultPriority: "NORMAL",
      applicablePropertyTypes: ["RESIDENTIAL", "COMMERCIAL"],
      isActive: true,
    },
  });

  // Create Subcategories
  await prisma.ticketSubcategory.upsert({
    where: { tenantId_categoryId_code: { tenantId, categoryId: catTechnical.id, code: "PLUMBING" } },
    update: {},
    create: {
      tenantId,
      categoryId: catTechnical.id,
      code: "PLUMBING",
      name: "Plumbing",
      description: "Leaks, blockages, pipe repairs, fixture replacement",
      defaultPriority: "HIGH",
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.ticketSubcategory.upsert({
    where: { tenantId_categoryId_code: { tenantId, categoryId: catTechnical.id, code: "ELECTRICAL" } },
    update: {},
    create: {
      tenantId,
      categoryId: catTechnical.id,
      code: "ELECTRICAL",
      name: "Electrical",
      description: "Power outages, wiring, lighting, switchgear",
      defaultPriority: "HIGH",
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.ticketSubcategory.upsert({
    where: { tenantId_categoryId_code: { tenantId, categoryId: catTechnical.id, code: "HVAC" } },
    update: {},
    create: {
      tenantId,
      categoryId: catTechnical.id,
      code: "HVAC",
      name: "HVAC & Air Conditioning",
      description: "AC servicing, cooling issues, ventilation",
      defaultPriority: "NORMAL",
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.ticketSubcategory.upsert({
    where: { tenantId_categoryId_code: { tenantId, categoryId: catTechnical.id, code: "LIFT" } },
    update: {},
    create: {
      tenantId,
      categoryId: catTechnical.id,
      code: "LIFT",
      name: "Lift & Elevator",
      description: "Breakdowns, maintenance, entrapment",
      defaultPriority: "URGENT",
      isActive: true,
    },
  });

  // Create Support Teams
  const techTeam = await prisma.supportTeam.upsert({
    where: { tenantId_code: { tenantId, code: "TECH-TEAM" } },
    update: {},
    create: {
      tenantId,
      name: "Technical Maintenance Team",
      code: "TECH-TEAM",
      type: "TECHNICAL",
      description: "Plumbing, Electrical, HVAC, Lift, Civil maintenance",
      queueName: "Technical Maintenance Queue",
      assignmentMode: "SKILL_BASED",
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const hkTeam = await prisma.supportTeam.upsert({
    where: { tenantId_code: { tenantId, code: "HK-TEAM" } },
    update: {},
    create: {
      tenantId,
      name: "Housekeeping Team",
      code: "HK-TEAM",
      type: "HOUSEKEEPING",
      description: "Cleaning, waste management, pest control",
      queueName: "Housekeeping Queue",
      assignmentMode: "ROUND_ROBIN",
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const securityTeam = await prisma.supportTeam.upsert({
    where: { tenantId_code: { tenantId, code: "SEC-TEAM" } },
    update: {},
    create: {
      tenantId,
      name: "Security Operations Team",
      code: "SEC-TEAM",
      type: "SECURITY",
      description: "Access control, guard management, patrols, incidents",
      queueName: "Security Queue",
      assignmentMode: "PROPERTY_BASED",
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const itTeam = await prisma.supportTeam.upsert({
    where: { tenantId_code: { tenantId, code: "IT-TEAM" } },
    update: {},
    create: {
      tenantId,
      name: "IT Support Team",
      code: "IT-TEAM",
      type: "IT_SUPPORT",
      description: "Office IT, network, software, hardware support",
      queueName: "IT Support Queue",
      assignmentMode: "SKILL_BASED",
      isActive: true,
    },
  });

  // Create Service Catalogue Items
  await prisma.serviceCatalogueItem.upsert({
    where: { tenantId_code: { tenantId, code: "PLUMBING_REPAIR" } },
    update: {},
    create: {
      tenantId,
      categoryId: catTechnical.id,
      subcategoryId: (await prisma.ticketSubcategory.findFirst({ where: { tenantId, categoryId: catTechnical.id, code: "PLUMBING" } }))?.id,
      code: "PLUMBING_REPAIR",
      name: "Plumbing Repair Request",
      description: "Request plumbing repair for leaks, blockages, or fixture issues",
      defaultPriority: "HIGH",
      defaultSlaPolicyId: (await prisma.slaPolicy.findFirst({ where: { tenantId, code: "SLA-HIGH" } }))?.id,
      assignmentTeamId: techTeam.id,
      approvalRequired: false,
      estimatedWindowMinutes: 240,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.serviceCatalogueItem.upsert({
    where: { tenantId_code: { tenantId, code: "AC_SERVICING" } },
    update: {},
    create: {
      tenantId,
      categoryId: catTechnical.id,
      subcategoryId: (await prisma.ticketSubcategory.findFirst({ where: { tenantId, categoryId: catTechnical.id, code: "HVAC" } }))?.id,
      code: "AC_SERVICING",
      name: "AC Servicing & Maintenance",
      description: "Scheduled or on-demand AC servicing and gas refilling",
      defaultPriority: "NORMAL",
      defaultSlaPolicyId: (await prisma.slaPolicy.findFirst({ where: { tenantId, code: "SLA-NORMAL" } }))?.id,
      assignmentTeamId: techTeam.id,
      approvalRequired: false,
      estimatedWindowMinutes: 480,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.serviceCatalogueItem.upsert({
    where: { tenantId_code: { tenantId, code: "LIFT_BREAKDOWN" } },
    update: {},
    create: {
      tenantId,
      categoryId: catTechnical.id,
      subcategoryId: (await prisma.ticketSubcategory.findFirst({ where: { tenantId, categoryId: catTechnical.id, code: "LIFT" } }))?.id,
      code: "LIFT_BREAKDOWN",
      name: "Lift Breakdown Emergency",
      description: "Report lift breakdown or passenger entrapment",
      defaultPriority: "URGENT",
      defaultSlaPolicyId: (await prisma.slaPolicy.findFirst({ where: { tenantId, code: "SLA-URGENT" } }))?.id,
      assignmentTeamId: techTeam.id,
      approvalRequired: false,
      estimatedWindowMinutes: 60,
      isActive: true,
    },
  });

  // Create Knowledge Categories
  const kbGeneral = await prisma.knowledgeCategory.upsert({
    where: { tenantId_code: { tenantId, code: "GENERAL" } },
    update: {},
    create: {
      tenantId,
      code: "GENERAL",
      name: "General Information",
      description: "General facility information and policies",
      visibility: "AUTHENTICATED",
      applicableDomains: [TicketDomain.TENANT_HELPDESK],
      sortOrder: 1,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  const kbTechnical = await prisma.knowledgeCategory.upsert({
    where: { tenantId_code: { tenantId, code: "TECHNICAL_GUIDES" } },
    update: {},
    create: {
      tenantId,
      code: "TECHNICAL_GUIDES",
      name: "Technical Guides",
      description: "Step-by-step troubleshooting guides for common issues",
      visibility: "AUTHENTICATED",
      applicableDomains: [TicketDomain.TENANT_HELPDESK],
      sortOrder: 2,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.knowledgeCategory.upsert({
    where: { tenantId_code: { tenantId, code: "POLICIES" } },
    update: {},
    create: {
      tenantId,
      code: "POLICIES",
      name: "Policies & Procedures",
      description: "Facility policies, SOPs, and compliance documents",
      visibility: "AUTHENTICATED",
      applicableDomains: [TicketDomain.TENANT_HELPDESK],
      sortOrder: 3,
      isActive: true,
    },
  });

  // Create CSAT Survey
  await prisma.csatSurvey.upsert({
    where: { id: "aaaaaaaa-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "aaaaaaaa-0000-4000-8000-000000000001",
      tenantId,
      name: "Standard CSAT Survey",

      ratingScale: "SCALE_1_TO_5",
      questionsJson: {
        overall: "How satisfied are you with the overall service?",
        responseQuality: "How would you rate the quality of the response?",
        resolutionQuality: "How satisfied are you with the resolution?",
        communication: "How would you rate the communication?",
        timeliness: "How satisfied are you with the timeliness?",
      },
      triggerConditionsJson: {
        onTicketClosed: true,
        onTicketResolved: true,
        delayHours: 2,
      },
      reminderPolicyJson: {
        maxReminders: 2,
        reminderIntervalHours: 24,
      },
      isActive: true,
    },
  });

  // Create default Automation Rules
  await prisma.automationRule.upsert({
    where: { id: "bbbbbbbb-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "bbbbbbbb-0000-4000-8000-000000000001",
      tenantId,
      name: "Auto-assign Technical Tickets",

      description: "Automatically assign technical tickets to the Technical Maintenance Team",
      trigger: "TICKET_CREATED",
      conditionsJson: {
        categoryCode: "TECHNICAL",
        status: "SUBMITTED",
      },
      actionsJson: {
        action: "ASSIGN_TO_TEAM",
        teamCode: "TECH-TEAM",
      },
      priority: 10,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.automationRule.upsert({
    where: { id: "bbbbbbbb-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "bbbbbbbb-0000-4000-8000-000000000001",
      tenantId,
      name: "Auto-assign Security Tickets",

      description: "Automatically assign security tickets to the Security Operations Team",
      trigger: "TICKET_CREATED",
      conditionsJson: {
        categoryCode: "SECURITY",
        status: "SUBMITTED",
      },
      actionsJson: {
        action: "ASSIGN_TO_TEAM",
        teamCode: "SEC-TEAM",
      },
      priority: 10,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.automationRule.upsert({
    where: { id: "bbbbbbbb-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "bbbbbbbb-0000-4000-8000-000000000001",
      tenantId,
      name: "SLA Warning at 75%",

      description: "Send warning notification when SLA reaches 75% of allowance",
      trigger: "SLA_APPROACHING",
      conditionsJson: {
        threshold: 0.75,
      },
      actionsJson: {
        action: "SEND_NOTIFICATION",
        template: "SLA_WARNING",
        recipients: ["ASSIGNED_AGENT", "SUPERVISOR"],
      },
      priority: 5,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.automationRule.upsert({
    where: { id: "bbbbbbbb-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "bbbbbbbb-0000-4000-8000-000000000001",
      tenantId,
      name: "SLA Breach Escalation",

      description: "Escalate to supervisor when SLA is breached",
      trigger: "SLA_BREACHED",
      conditionsJson: {},
      actionsJson: {
        action: "ESCALATE",
        level: "LEVEL_1",
      },
      priority: 5,
      isActive: true,
      createdBy: kbAuthorId,
    },
  });

  await prisma.automationRule.upsert({
    where: { id: "bbbbbbbb-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "bbbbbbbb-0000-4000-8000-000000000001",
      tenantId,
      name: "Auto-create Work Order from Technical Ticket",

      description: "Create a work order when a technical ticket is assigned",
      trigger: "ASSIGNMENT_CHANGED",
      conditionsJson: {
        categoryCode: "TECHNICAL",
        assignedTeamCode: "TECH-TEAM",
      },
      actionsJson: {
        action: "CREATE_WORK_ORDER",
        type: "CORRECTIVE",
        priority: "INHERIT",
      },
      priority: 8,
      isActive: true,
    },
  });

  // Create sample Knowledge Articles
  await prisma.knowledgeArticle.upsert({
    where: { tenantId_slug: { tenantId, slug: "how-to-report-water-leak" } },
    update: {},
    create: {
      tenantId,
      categoryId: (await prisma.knowledgeCategory.findFirst({ where: { tenantId, code: "TECHNICAL_GUIDES" } }))!.id,
      title: "How to Report a Water Leak",
      slug: "how-to-report-water-leak",
      summary: "Step-by-step guide for reporting water leaks in your unit",
      body: `
# How to Report a Water Leak

If you notice a water leak in your unit or common area, follow these steps:

## Immediate Actions
1. **Shut off the water supply** if you can locate the isolation valve
2. **Contain the water** using towels or buckets to prevent damage
3. **Take photos** of the leak for documentation

## Submit a Ticket
1. Open the FACILITY360 portal or mobile app
2. Navigate to **My Complaints** or **Service Requests**
3. Click **Raise Service Request / Complaint**
4. Select **Technical Maintenance** → **Plumbing**
5. Fill in the details:
   - Title: "Water leak in [Unit/Location]"
   - Description: Include location, severity, and any immediate actions taken
   - Priority: **HIGH** (for active leaks) or **NORMAL** (for minor seepage)
   - Attach photos if available

## What Happens Next
- The ticket is automatically assigned to the Technical Maintenance Team
- You will receive a ticket number (e.g., TKT-2026-000123)
- A technician will be dispatched based on priority
- You can track progress in the portal

## Emergency Situations
For major flooding or risk to electrical systems:
- Call the emergency number displayed in your lobby
- Use the **SOS** button in the mobile app
- Contact security at the main gate
      `,
      tags: ["plumbing", "water-leak", "emergency", "troubleshooting"],
      language: "en",
      status: "PUBLISHED",
      visibility: "AUTHENTICATED",
      applicableDomains: [TicketDomain.TENANT_HELPDESK],
      authorId: kbAuthorId!,
      publishedAt: new Date(),
    },
  });

  await prisma.knowledgeArticle.upsert({
    where: { tenantId_slug: { tenantId, slug: "ac-not-cooling-troubleshooting" } },
    update: {},
    create: {
      tenantId,
      categoryId: (await prisma.knowledgeCategory.findFirst({ where: { tenantId, code: "TECHNICAL_GUIDES" } }))!.id,
      title: "AC Not Cooling - Troubleshooting Guide",
      slug: "ac-not-cooling-troubleshooting",
      summary: "Common causes and solutions for AC not cooling properly",
      body: `
# AC Not Cooling - Troubleshooting Guide

Before raising a ticket, try these basic checks:

## Quick Checks
1. **Check the thermostat** - Ensure it's set to "Cool" mode and temperature is below room temperature
2. **Check the filters** - Dirty filters restrict airflow; clean or replace if needed
3. **Check the outdoor unit** - Ensure it's not blocked by debris, plants, or objects
4. **Check the circuit breaker** - Ensure the AC breaker hasn't tripped

## When to Raise a Ticket
If the above checks don't resolve the issue, raise a ticket with:
- **Category**: Technical Maintenance → HVAC
- **Priority**: NORMAL (unless it's a health/safety issue)
- **Details**: Include AC brand/model if known, when the issue started, and any error codes displayed

## Information to Include
- Unit/Room number
- AC type (Split, Window, Central, Cassette)
- Age of the unit (if known)
- Last servicing date
- Any unusual noises or smells
- Error codes on display (if any)

## What the Technician Will Check
- Refrigerant levels
- Compressor operation
- Coil condition
- Electrical connections
- Drainage system
      `,
      tags: ["hvac", "ac", "troubleshooting", "cooling"],
      language: "en",
      status: "PUBLISHED",
      visibility: "AUTHENTICATED",
      applicableDomains: [TicketDomain.TENANT_HELPDESK],
      authorId: kbAuthorId!,
      publishedAt: new Date(),
    },
  });

  console.log("Helpdesk defaults seeded successfully.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
