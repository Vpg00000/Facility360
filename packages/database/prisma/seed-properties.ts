import {
  OwnershipPartyRole,
  Prisma,
  PrismaClient,
  PropertyCategory,
  PropertyStructureType,
  SpaceCategory,
} from "@prisma/client";
import { UNIVERSAL_PROPERTY_TYPE_CATALOGUE } from "@facility360/shared-types";

export const SYSTEM_PROPERTY_TEMPLATES = [
  {
    code: "APARTMENT_SOCIETY_DEFAULT",
    name: "Apartment Society & Condominium Blueprint",
    description: "Towers, residential floors, apartments, clubhouse, parking, and security cabin.",
    category: PropertyCategory.RESIDENTIAL,
    primaryTypeCode: "HOUSING_SOCIETY",
    structureBlueprintJson: [
      { code: "TWR-A", name: "Tower A", nodeType: PropertyStructureType.TOWER },
      { code: "TWR-A-F01", name: "Floor 01", nodeType: PropertyStructureType.FLOOR, parentCode: "TWR-A" },
      { code: "A-101", name: "Apartment A-101", nodeType: PropertyStructureType.UNIT, parentCode: "TWR-A-F01", areaValue: 1350 },
      { code: "CLB-01", name: "Clubhouse & Recreation Zone", nodeType: PropertyStructureType.COMMON_AREA },
      { code: "PRK-B1", name: "Basement Parking Zone", nodeType: PropertyStructureType.PARKING_ZONE },
      { code: "SEC-01", name: "Main Security Cabin", nodeType: PropertyStructureType.UTILITY_AREA },
    ],
    amenitiesBlueprintJson: [
      { name: "Society Clubhouse", category: "CLUBHOUSE", capacity: 120, feePerSlotInr: 1500 },
      { name: "Fitness Gymnasium", category: "GYM", capacity: 35, feePerSlotInr: 0 },
    ],
    modulesBlueprintJson: {
      mod_occupants: true,
      mod_visitors: true,
      mod_complaints: true,
      mod_billing: true,
      mod_amenities: true,
      mod_community: true,
    },
  },
  {
    code: "INDEPENDENT_HOUSE_DEFAULT",
    name: "Independent House & Villa Blueprint",
    description: "Main house structure, living rooms, garden, parking, and household utilities.",
    category: PropertyCategory.RESIDENTIAL,
    primaryTypeCode: "INDEPENDENT_HOUSE",
    structureBlueprintJson: [
      { code: "HSE-MAIN", name: "Main Residence", nodeType: PropertyStructureType.BUILDING },
      { code: "RM-LIV", name: "Living & Dining Area", nodeType: PropertyStructureType.ROOM, parentCode: "HSE-MAIN" },
      { code: "GRD-01", name: "Private Garden", nodeType: PropertyStructureType.COMMON_AREA },
      { code: "PRK-DRV", name: "Driveway Parking", nodeType: PropertyStructureType.PARKING_ZONE },
    ],
    amenitiesBlueprintJson: [],
    modulesBlueprintJson: { mod_work_orders: true, mod_visitors: true, mod_assets: true },
  },
  {
    code: "CORPORATE_OFFICE_DEFAULT",
    name: "Corporate Office & Workplace Blueprint",
    description: "Office floors, departmental work zones, meeting rooms, reception, and server room.",
    category: PropertyCategory.COMMERCIAL,
    primaryTypeCode: "CORPORATE_OFFICE",
    structureBlueprintJson: [
      { code: "BLD-HQ", name: "Main Corporate Building", nodeType: PropertyStructureType.BUILDING },
      { code: "FLR-01", name: "Floor 01 — Reception & Visitor Hub", nodeType: PropertyStructureType.FLOOR, parentCode: "BLD-HQ" },
      { code: "FLR-02", name: "Floor 02 — Operations & Engineering", nodeType: PropertyStructureType.FLOOR, parentCode: "BLD-HQ" },
      { code: "DEPT-ENG", name: "Engineering Workspace Zone", nodeType: PropertyStructureType.FLOOR_DEPARTMENT, parentCode: "FLR-02", capacity: 60 },
      { code: "SRV-01", name: "Core Server & IDF Room", nodeType: PropertyStructureType.UTILITY_AREA, parentCode: "FLR-02" },
    ],
    amenitiesBlueprintJson: [
      { name: "Executive Boardroom", category: "MEETING_ROOM", capacity: 16, feePerSlotInr: 0 },
    ],
    modulesBlueprintJson: { mod_workplace: true, mod_visitors: true, mod_work_orders: true, mod_assets: true },
  },
  {
    code: "HOTEL_RESORT_DEFAULT",
    name: "Hotel & Hospitality Wing Blueprint",
    description: "Guest blocks, guest floors, rooms/suites, restaurant, kitchen, and banquet hall.",
    category: PropertyCategory.HOSPITALITY,
    primaryTypeCode: "HOTEL",
    structureBlueprintJson: [
      { code: "BLK-GUEST", name: "Main Guest Block", nodeType: PropertyStructureType.BLOCK },
      { code: "GFLR-01", name: "Guest Floor 01", nodeType: PropertyStructureType.FLOOR, parentCode: "BLK-GUEST" },
      { code: "STE-101", name: "Deluxe Suite 101", nodeType: PropertyStructureType.SUITE, parentCode: "GFLR-01", areaValue: 550 },
      { code: "FNB-01", name: "All-Day Dining & Kitchen", nodeType: PropertyStructureType.COMMON_AREA },
      { code: "BNQ-01", name: "Grand Banquet Hall", nodeType: PropertyStructureType.COMMON_AREA, capacity: 250 },
    ],
    amenitiesBlueprintJson: [
      { name: "Wellness Spa & Pool", category: "SWIMMING_POOL", capacity: 40, feePerSlotInr: 500 },
    ],
    modulesBlueprintJson: { mod_housekeeping: true, mod_work_orders: true, mod_assets: true, mod_visitors: true },
  },
  {
    code: "HOSPITAL_CLINICAL_DEFAULT",
    name: "Hospital & Healthcare Wing Blueprint",
    description: "Clinical buildings, wings, floors, medical departments, wards, OT, and utilities.",
    category: PropertyCategory.HEALTHCARE,
    primaryTypeCode: "GENERAL_HOSPITAL",
    structureBlueprintJson: [
      { code: "BLD-CLINIC", name: "Main Clinical Block", nodeType: PropertyStructureType.BUILDING },
      { code: "WNG-SURG", name: "Surgical & Critical Wing", nodeType: PropertyStructureType.WING, parentCode: "BLD-CLINIC" },
      { code: "HFLR-01", name: "Clinical Floor 01", nodeType: PropertyStructureType.FLOOR, parentCode: "WNG-SURG" },
      { code: "DEPT-ICU", name: "Intensive Care Department", nodeType: PropertyStructureType.FLOOR_DEPARTMENT, parentCode: "HFLR-01", capacity: 24 },
      { code: "OT-01", name: "Modular Operation Theatre 01", nodeType: PropertyStructureType.ROOM, parentCode: "DEPT-ICU" },
    ],
    amenitiesBlueprintJson: [],
    modulesBlueprintJson: { mod_work_orders: true, mod_housekeeping: true, mod_assets: true, mod_security: true },
  },
  {
    code: "WAREHOUSE_LOGISTICS_DEFAULT",
    name: "Warehouse & Logistics Racking Blueprint",
    description: "Warehouse bays, storage zones, aisles, racks, bins, and loading docks.",
    category: PropertyCategory.WAREHOUSE_LOGISTICS,
    primaryTypeCode: "WAREHOUSE",
    structureBlueprintJson: [
      { code: "WH-01", name: "Main Fulfilment Warehouse", nodeType: PropertyStructureType.BUILDING },
      { code: "ZN-AMB", name: "Ambient High-Bay Zone", nodeType: PropertyStructureType.ZONE, parentCode: "WH-01" },
      { code: "AIS-01", name: "Aisle A1", nodeType: PropertyStructureType.AISLE, parentCode: "ZN-AMB" },
      { code: "RCK-01", name: "Rack A1-R01", nodeType: PropertyStructureType.RACK, parentCode: "AIS-01" },
      { code: "BIN-01", name: "Pallet Bin A1-R01-B01", nodeType: PropertyStructureType.BIN, parentCode: "RCK-01" },
      { code: "DOCK-01", name: "Inbound Loading Dock 01", nodeType: PropertyStructureType.DOCK, parentCode: "WH-01" },
    ],
    amenitiesBlueprintJson: [],
    modulesBlueprintJson: { mod_inventory: true, mod_assets: true, mod_work_orders: true, mod_workforce: true },
  },
  {
    code: "INDUSTRIAL_PLANT_DEFAULT",
    name: "Industrial & Manufacturing Plant Blueprint",
    description: "Production blocks, assembly bays, workshops, utility substation, and storage yards.",
    category: PropertyCategory.INDUSTRIAL,
    primaryTypeCode: "FACTORY",
    structureBlueprintJson: [
      { code: "PLT-01", name: "Production Site 01", nodeType: PropertyStructureType.SITE },
      { code: "BLK-PROD", name: "Assembly Production Block A", nodeType: PropertyStructureType.BLOCK, parentCode: "PLT-01" },
      { code: "BAY-01", name: "Heavy Machining Bay 01", nodeType: PropertyStructureType.BAY, parentCode: "BLK-PROD" },
      { code: "UTL-SUB", name: "HT Substation & Compressor House", nodeType: PropertyStructureType.UTILITY_AREA, parentCode: "PLT-01" },
    ],
    amenitiesBlueprintJson: [],
    modulesBlueprintJson: { mod_work_orders: true, mod_assets: true, mod_workforce: true, mod_inventory: true },
  },
  {
    code: "MIXED_USE_TOWNSHIP_DEFAULT",
    name: "Mixed-Use Complex & Township Blueprint",
    description: "Combined residential towers, retail podium, commercial office block, and common amenities.",
    category: PropertyCategory.MIXED_USE,
    primaryTypeCode: "MIXED_USE_DEVELOPMENT",
    structureBlueprintJson: [
      { code: "ZN-RES", name: "Residential Zone", nodeType: PropertyStructureType.ZONE },
      { code: "ZN-RET", name: "Retail Podium & Plaza", nodeType: PropertyStructureType.ZONE },
      { code: "TWR-RES1", name: "Residential Tower R1", nodeType: PropertyStructureType.TOWER, parentCode: "ZN-RES", propertyTypeOverrideCode: "MULTI_TOWER_COMPLEX" },
      { code: "BLD-OFC1", name: "Commercial Office Block", nodeType: PropertyStructureType.BUILDING, parentCode: "ZN-RET", propertyTypeOverrideCode: "OFFICE_BUILDING" },
    ],
    amenitiesBlueprintJson: [
      { name: "Central Mixed-Use Clubhouse", category: "CLUBHOUSE", capacity: 150, feePerSlotInr: 2000 },
    ],
    modulesBlueprintJson: { mod_occupants: true, mod_workplace: true, mod_visitors: true, mod_billing: true, mod_finance: true },
  },
];

export async function seedUniversalProperties(prisma: PrismaClient, uvgTenantId: string) {
  // 1. Seed 110 universal system property types
  for (const t of UNIVERSAL_PROPERTY_TYPE_CATALOGUE) {
    const existing = await prisma.propertyTypeDefinition.findFirst({
      where: { tenantId: null, code: t.code },
      select: { id: true },
    });
    if (existing) {
      await prisma.propertyTypeDefinition.update({
        where: { id: existing.id },
        data: {
          name: t.name,
          category: t.category as unknown as PropertyCategory,
          description: t.description,
          suggestedHierarchyJson: t.suggestedHierarchy as unknown as Prisma.InputJsonValue,
          supportedModulesJson: t.supportedModules as unknown as Prisma.InputJsonValue,
          defaultMeasurementUnit: t.defaultMeasurementUnit,
          facilityFeaturesJson: t.facilityFeatures as unknown as Prisma.InputJsonValue,
          isSystem: true,
          isActive: true,
        },
      });
    } else {
      await prisma.propertyTypeDefinition.create({
        data: {
          tenantId: null,
          code: t.code,
          name: t.name,
          category: t.category as unknown as PropertyCategory,
          description: t.description,
          suggestedHierarchyJson: t.suggestedHierarchy as unknown as Prisma.InputJsonValue,
          supportedModulesJson: t.supportedModules as unknown as Prisma.InputJsonValue,
          defaultMeasurementUnit: t.defaultMeasurementUnit,
          facilityFeaturesJson: t.facilityFeatures as unknown as Prisma.InputJsonValue,
          isSystem: true,
          isActive: true,
        },
      });
    }
  }

  // 2. Seed 8 system property templates
  for (const tpl of SYSTEM_PROPERTY_TEMPLATES) {
    const existing = await prisma.propertyTemplate.findFirst({
      where: { tenantId: null, code: tpl.code, version: 1 },
      select: { id: true },
    });
    if (!existing) {
      await prisma.propertyTemplate.create({
        data: {
          tenantId: null,
          code: tpl.code,
          name: tpl.name,
          description: tpl.description,
          category: tpl.category,
          primaryTypeCode: tpl.primaryTypeCode,
          version: 1,
          structureBlueprintJson: tpl.structureBlueprintJson as unknown as Prisma.InputJsonValue,
          amenitiesBlueprintJson: tpl.amenitiesBlueprintJson as unknown as Prisma.InputJsonValue,
          modulesBlueprintJson: tpl.modulesBlueprintJson as unknown as Prisma.InputJsonValue,
          isSystem: true,
          isActive: true,
        },
      });
    }
  }

  // 3. Seed sample Portfolios, Ownership History, Universal Structure Nodes & Spaces for UVG properties
  const existingPortfolio = await prisma.propertyPortfolio.findFirst({
    where: { tenantId: uvgTenantId, code: "UVG-WEST-COM" },
    select: { id: true },
  });
  const westPortfolio =
    existingPortfolio ??
    (await prisma.propertyPortfolio.create({
      data: {
        tenantId: uvgTenantId,
        name: "West & South India IFM Portfolio",
        code: "UVG-WEST-COM",
        region: "Maharashtra & Karnataka",
        description: "Multi-site commercial business parks and gated residential estates operated by UVG",
        status: "ACTIVE",
      },
    }));

  const uvgProps = await prisma.property.findMany({
    where: { tenantId: uvgTenantId, deletedAt: null },
    select: { id: true, code: true, name: true, category: true, portfolioId: true, clientId: true },
  });

  for (const p of uvgProps) {
    if (!p.portfolioId) {
      await prisma.property.update({
        where: { id: p.id },
        data: {
          portfolioId: westPortfolio.id,
          primaryTypeCode: p.category === "COMMERCIAL" ? "BUSINESS_PARK" : "HOUSING_SOCIETY",
          latitude: p.category === "COMMERCIAL" ? 12.9716 : 19.076,
          longitude: p.category === "COMMERCIAL" ? 77.5946 : 72.8777,
          geofenceRadiusMeters: 300,
          landAreaValue: 45000,
          landAreaUnit: "SQFT",
          builtUpAreaValue: 185000,
          constructionYear: 2021,
          condition: "EXCELLENT",
          usageStatus: "OCCUPIED",
        },
      });
    }

    const hasOwnership = await prisma.propertyOwnershipHistory.findFirst({
      where: { tenantId: uvgTenantId, propertyId: p.id },
      select: { id: true },
    });
    if (!hasOwnership) {
      await prisma.propertyOwnershipHistory.createMany({
        data: [
          {
            tenantId: uvgTenantId,
            propertyId: p.id,
            partyRole: p.clientId ? OwnershipPartyRole.CLIENT_ENTITY : OwnershipPartyRole.LEGAL_OWNER,
            partyName: p.clientId ? "Apex Realty Holdings Pvt. Ltd." : `${p.name} Association`,
            clientId: p.clientId ?? null,
            contractReference: `MSA-${p.code}`,
            effectiveFrom: new Date("2025-01-01T00:00:00Z"),
            isCurrent: true,
          },
          {
            tenantId: uvgTenantId,
            propertyId: p.id,
            partyRole: OwnershipPartyRole.FACILITY_OPERATOR,
            partyName: "Universal Venguard Group (UVG)",
            contractReference: `IFM-${p.code}`,
            effectiveFrom: new Date("2025-01-01T00:00:00Z"),
            isCurrent: true,
          },
        ],
      });
    }

    const hasNodes = await prisma.propertyStructureNode.findFirst({
      where: { tenantId: uvgTenantId, propertyId: p.id },
      select: { id: true },
    });
    if (!hasNodes) {
      const rootNode = await prisma.propertyStructureNode.create({
        data: {
          tenantId: uvgTenantId,
          propertyId: p.id,
          nodeType: PropertyStructureType.BUILDING,
          code: `${p.code}-MAIN`,
          name: `${p.name} Main Block`,
          displayOrder: 1,
          areaValue: 90000,
          areaUnit: "SQFT",
          status: "ACTIVE",
        },
      });

      const floorNode = await prisma.propertyStructureNode.create({
        data: {
          tenantId: uvgTenantId,
          propertyId: p.id,
          parentId: rootNode.id,
          nodeType: PropertyStructureType.FLOOR,
          code: `${p.code}-FLR01`,
          name: "Ground Lobby & Utility Floor",
          displayOrder: 1,
          areaValue: 18000,
          areaUnit: "SQFT",
          status: "ACTIVE",
        },
      });

      await prisma.propertySpace.createMany({
        data: [
          {
            tenantId: uvgTenantId,
            propertyId: p.id,
            structureNodeId: floorNode.id,
            spaceCode: `${p.code}-LOBBY`,
            name: "Main Reception Lobby",
            spaceCategory: SpaceCategory.COMMON_SHARED,
            spaceType: "LOBBY",
            areaValue: 2200,
            areaUnit: "SQFT",
            capacity: 60,
            usageClassification: "VISITOR_ACCESS",
            availabilityStatus: "AVAILABLE",
            isAccessible: true,
          },
          {
            tenantId: uvgTenantId,
            propertyId: p.id,
            structureNodeId: floorNode.id,
            spaceCode: `${p.code}-PUMP`,
            name: "Fire & Domestic Pump Room",
            spaceCategory: SpaceCategory.COMMON_SHARED,
            spaceType: "PUMP_ROOM",
            areaValue: 650,
            areaUnit: "SQFT",
            usageClassification: "RESTRICTED_UTILITY",
            availabilityStatus: "OCCUPIED",
          },
        ],
        skipDuplicates: true,
      });
    }
  }
}
