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
      where: { userId: emp.userId },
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
      targetType: "WORK_ORDER",
      priority: "URGENT",
      responseMinutes: 30,
      resolutionMinutes: 240,
      escalationRoleCode: "PROPERTY_MANAGER",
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
