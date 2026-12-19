import {
  AmenityBookingStatus,
  ComplaintPriority,
  ComplaintStatus,
  DeliveryCategory,
  DeliveryStatus,
  GateType,
  MaintenancePriority,
  OccupancyRole,
  OccupancyStatus,
  OwnershipType,
  PmFrequency,
  Prisma,
  PrismaClient,
  PropertyCategory,
  ScopeType,
  TenancyStatus,
  TenancyType,
  UnitType,
  VehicleCategory,
  VisitorCategory,
  VisitorStatus,
  WorkOrderStatus,
  WorkOrderType,
} from "@prisma/client";

export async function seedMultiBuildingExpansion(params: {
  prisma: PrismaClient;
  uvgId: string;
  uvgBusinessParkId: string;
  uvgSocietyId: string;
  horizonId: string;
  orgOwnerId: string;
  resA101Id: string;
  famA101Id: string;
  resB203Id: string;
  resC301Id: string;
}) {
  const {
    prisma,
    uvgId,
    uvgBusinessParkId,
    uvgSocietyId,
    horizonId,
    orgOwnerId,
    resA101Id,
    famA101Id,
    resB203Id,
    resC301Id,
  } = params;

  console.log("Seeding multi-building, multi-property demo expansion...");

  // =========================================================================
  // 1. UVG COMMERCIAL — APEX TECH BUSINESS PARK (3 BUILDINGS)
  // =========================================================================
  const apexBuildingsSpec = [
    { code: "APEX-TOWER-A", name: "Corporate Tower A", floors: 5, unitsPerFloor: 4, prefix: "A" },
    { code: "APEX-TOWER-B", name: "Operations Tower B", floors: 4, unitsPerFloor: 2, prefix: "B" },
    { code: "APEX-SERVICES-C", name: "Central Services Block", floors: 2, unitsPerFloor: 2, prefix: "C" },
  ];

  const apexBuildings = new Map<string, { id: string; code: string; units: Array<{ id: string; unitNumber: string }> }>();

  for (const bSpec of apexBuildingsSpec) {
    const b = await prisma.building.upsert({
      where: { tenantId_propertyId_code: { tenantId: uvgId, propertyId: uvgBusinessParkId, code: bSpec.code } },
      update: {},
      create: {
        tenantId: uvgId,
        propertyId: uvgBusinessParkId,
        name: bSpec.name,
        code: bSpec.code,
        totalFloors: bSpec.floors,
      },
    });
    const units: Array<{ id: string; unitNumber: string }> = [];
    for (let fl = 1; fl <= bSpec.floors; fl++) {
      const floor = await prisma.floor.upsert({
        where: { tenantId_buildingId_floorNumber: { tenantId: uvgId, buildingId: b.id, floorNumber: fl } },
        update: {},
        create: { tenantId: uvgId, buildingId: b.id, floorNumber: fl, label: `Floor ${fl}` },
      });
      for (let u = 1; u <= bSpec.unitsPerFloor; u++) {
        const unitNumber = `${bSpec.prefix}-${fl}0${u}`;
        const unit = await prisma.unit.upsert({
          where: { tenantId_floorId_unitNumber: { tenantId: uvgId, floorId: floor.id, unitNumber } },
          update: {},
          create: {
            tenantId: uvgId,
            floorId: floor.id,
            unitNumber,
            unitType: bSpec.code === "APEX-SERVICES-C" ? UnitType.UTILITY_ROOM : UnitType.OFFICE_SUITE,
            occupancyStatus: bSpec.code === "APEX-SERVICES-C" ? OccupancyStatus.OWNER_OCCUPIED : OccupancyStatus.LEASED_OFFICE,
            areaSqft: bSpec.code === "APEX-SERVICES-C" ? 1800 : 3200,
          },
        });
        units.push({ id: unit.id, unitNumber: unit.unitNumber });
      }
    }
    apexBuildings.set(bSpec.code, { id: b.id, code: bSpec.code, units });
  }

  // Office departments in Apex
  const deptDefs = [
    { code: "ADMIN-RECEP", name: "Administration & Reception" },
    { code: "FINANCE-ACC", name: "Finance & Accounts" },
    { code: "HR-MGMT", name: "Human Resources" },
    { code: "IT-TECH", name: "IT & Technology" },
    { code: "FACILITY-OPS", name: "Facility Operations" },
    { code: "TECH-DESK", name: "Technical Helpdesk" },
    { code: "SEC-CTRL", name: "Security Control Room" },
  ];
  for (const d of deptDefs) {
    await prisma.officeDepartment.upsert({
      where: { tenantId_propertyId_code: { tenantId: uvgId, propertyId: uvgBusinessParkId, code: d.code } },
      update: {},
      create: { tenantId: uvgId, propertyId: uvgBusinessParkId, code: d.code, name: d.name, isActive: true },
    });
  }

  // =========================================================================
  // 2. UVG RESIDENTIAL — EMERALD GREENS CO-OP HOUSING SOCIETY (3 BLOCKS x 6F x 4U = 72 UNITS)
  // =========================================================================
  const emeraldBlocksSpec = [
    { code: "EMERALD-A", name: "Emerald Block A", prefix: "A" },
    { code: "EMERALD-B", name: "Emerald Block B", prefix: "B" },
    { code: "EMERALD-C", name: "Emerald Block C", prefix: "C" },
  ];

  const emeraldUnits = new Map<string, { id: string; buildingId: string; unitNumber: string }>();

  for (const blk of emeraldBlocksSpec) {
    const b = await prisma.building.upsert({
      where: { tenantId_propertyId_code: { tenantId: uvgId, propertyId: uvgSocietyId, code: blk.code } },
      update: {},
      create: { tenantId: uvgId, propertyId: uvgSocietyId, name: blk.name, code: blk.code, totalFloors: 6 },
    });

    for (let fl = 1; fl <= 6; fl++) {
      const floor = await prisma.floor.upsert({
        where: { tenantId_buildingId_floorNumber: { tenantId: uvgId, buildingId: b.id, floorNumber: fl } },
        update: {},
        create: { tenantId: uvgId, buildingId: b.id, floorNumber: fl, label: `Floor ${fl}` },
      });
      for (let u = 1; u <= 4; u++) {
        const unitNumber = `${blk.prefix}-${fl}0${u}`;
        let occupancyStatus: OccupancyStatus = OccupancyStatus.OWNER_OCCUPIED;
        if (fl <= 2) {
          occupancyStatus = unitNumber === "B-203" ? OccupancyStatus.TENANT_OCCUPIED : OccupancyStatus.OWNER_OCCUPIED;
        } else if (fl <= 4) {
          occupancyStatus = unitNumber === "C-301" ? OccupancyStatus.OWNER_OCCUPIED : OccupancyStatus.TENANT_OCCUPIED;
        } else if (fl === 5) {
          occupancyStatus = OccupancyStatus.VACANT;
        } else {
          occupancyStatus = u <= 2 ? OccupancyStatus.UNDER_MAINTENANCE : OccupancyStatus.OWNER_OCCUPIED;
        }

        const unit = await prisma.unit.upsert({
          where: { tenantId_floorId_unitNumber: { tenantId: uvgId, floorId: floor.id, unitNumber } },
          update: { occupancyStatus },
          create: {
            tenantId: uvgId,
            floorId: floor.id,
            unitNumber,
            unitType: UnitType.APARTMENT,
            occupancyStatus,
            areaSqft: 1450,
          },
        });
        emeraldUnits.set(unitNumber, { id: unit.id, buildingId: b.id, unitNumber });
      }
    }
  }

  // Emerald Gates
  const gateDefs = [
    { code: "EMERALD-GATE-1", name: "Main Entrance Gate 1", gateType: GateType.MAIN },
    { code: "EMERALD-GATE-2", name: "Service Entrance Gate 2", gateType: GateType.SERVICE },
    { code: "EMERALD-GATE-PED", name: "Pedestrian Gate", gateType: GateType.PEDESTRIAN },
  ];
  for (const g of gateDefs) {
    await prisma.gate.upsert({
      where: { tenantId_propertyId_code: { tenantId: uvgId, propertyId: uvgSocietyId, code: g.code } },
      update: {},
      create: { tenantId: uvgId, propertyId: uvgSocietyId, code: g.code, name: g.name, gateType: g.gateType },
    });
  }

  // Emerald Common Facilities (Amenities)
  const amenityDefs = [
    { name: "Emerald Clubhouse", cat: "CLUBHOUSE", capacity: 120 },
    { name: "Emerald Community Hall", cat: "HALL", capacity: 200 },
    { name: "Emerald Gymnasium", cat: "GYM", capacity: 35 },
    { name: "Children's Play Area", cat: "PLAY_AREA", capacity: 40 },
    { name: "Multi-Sport Court", cat: "SPORTS", capacity: 24 },
  ];
  const emeraldAmenities: Array<{ id: string; name: string }> = [];
  for (const a of amenityDefs) {
    let am = await prisma.amenity.findFirst({ where: { tenantId: uvgId, propertyId: uvgSocietyId, name: a.name } });
    if (!am) {
      am = await prisma.amenity.create({
        data: {
          tenantId: uvgId,
          propertyId: uvgSocietyId,
          name: a.name,
          category: a.cat,
          capacity: a.capacity,
          requiresApproval: false,
          isActive: true,
        },
      });
    }
    emeraldAmenities.push({ id: am.id, name: am.name });
  }

  // =========================================================================
  // 3. UVG INDUSTRIAL & WAREHOUSE CAMPUS (2 BUILDINGS)
  // =========================================================================
  const whHierarchy = [
    { level: "WAREHOUSE", label: "Warehouse" },
    { level: "ZONE", label: "Zone" },
    { level: "AISLE", label: "Aisle" },
    { level: "RACK", label: "Rack" },
    { level: "BIN", label: "Bin" },
  ] as Prisma.InputJsonValue;

  const uvgWarehouseProp = await prisma.property.upsert({
    where: { tenantId_code: { tenantId: uvgId, code: "UVG-WH-CAMPUS" } },
    update: { hierarchyConfig: whHierarchy },
    create: {
      tenantId: uvgId,
      name: "UVG Logistics & Warehouse Campus",
      code: "UVG-WH-CAMPUS",
      category: PropertyCategory.WAREHOUSE_LOGISTICS,
      addressLine1: "Plot 42, Peenya Industrial Area",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      postalCode: "560058",
      hierarchyConfig: whHierarchy,
    },
  });

  const whASpec = { code: "UVG-WH-A", name: "Main Warehouse A", floors: 2, prefix: "WH-A" };
  const whBSpec = { code: "UVG-WH-B", name: "Engineering & Dispatch Block B", floors: 2, prefix: "WH-B" };
  const whBuildings = new Map<string, { id: string; units: Array<{ id: string; unitNumber: string }> }>();

  for (const wSpec of [whASpec, whBSpec]) {
    const wb = await prisma.building.upsert({
      where: { tenantId_propertyId_code: { tenantId: uvgId, propertyId: uvgWarehouseProp.id, code: wSpec.code } },
      update: {},
      create: { tenantId: uvgId, propertyId: uvgWarehouseProp.id, name: wSpec.name, code: wSpec.code, totalFloors: wSpec.floors },
    });
    const units: Array<{ id: string; unitNumber: string }> = [];
    for (let fl = 1; fl <= wSpec.floors; fl++) {
      const floor = await prisma.floor.upsert({
        where: { tenantId_buildingId_floorNumber: { tenantId: uvgId, buildingId: wb.id, floorNumber: fl } },
        update: {},
        create: { tenantId: uvgId, buildingId: wb.id, floorNumber: fl, label: `Level ${fl}` },
      });
      for (let u = 1; u <= 2; u++) {
        const unitNumber = `${wSpec.prefix}-${fl}0${u}`;
        const unit = await prisma.unit.upsert({
          where: { tenantId_floorId_unitNumber: { tenantId: uvgId, floorId: floor.id, unitNumber } },
          update: {},
          create: {
            tenantId: uvgId,
            floorId: floor.id,
            unitNumber,
            unitType: UnitType.WAREHOUSE_BAY,
            occupancyStatus: OccupancyStatus.OWNER_OCCUPIED,
            areaSqft: 6500,
          },
        });
        units.push({ id: unit.id, unitNumber });
      }
    }
    whBuildings.set(wSpec.code, { id: wb.id, units });
  }

  await prisma.warehouse.upsert({
    where: { tenantId_code: { tenantId: uvgId, code: "WH-APEX-MAIN" } },
    update: {},
    create: {
      tenantId: uvgId,
      propertyId: uvgWarehouseProp.id,
      code: "WH-APEX-MAIN",
      name: "UVG Central Logistics Warehouse",
      address: "Peenya Industrial Area, Bengaluru",
      isActive: true,
    },
  });

  const whStore = await prisma.inventoryStore.upsert({
    where: { tenantId_code: { tenantId: uvgId, code: "WH-STORE-A" } },
    update: {},
    create: {
      tenantId: uvgId,
      propertyId: uvgWarehouseProp.id,
      code: "WH-STORE-A",
      name: "Warehouse A Engineering & Spares Store",
    },
  });

  const whItemSpecs = [
    { sku: "SKU-WH-PALLET-01", name: "Heavy Duty Pallet Jack Seal Kit", cat: "MHE_SPARES", hsn: "8427", uom: "KIT", qty: 42 },
    { sku: "SKU-WH-BELT-02", name: "Conveyor Drive V-Belt 42in", cat: "MHE_SPARES", hsn: "4010", uom: "NOS", qty: 28 },
    { sku: "SKU-WH-DOCK-03", name: "Dock Leveler Hydraulic Hose", cat: "HYDRAULICS", hsn: "4009", uom: "NOS", qty: 16 },
    { sku: "SKU-WH-LED-04", name: "High-Bay LED Floodlight 150W", cat: "ELECTRICAL", hsn: "9405", uom: "NOS", qty: 35 },
    { sku: "SKU-WH-PPE-05", name: "Reflective Safety Vest XL", cat: "SAFETY_PPE", hsn: "6211", uom: "NOS", qty: 120 },
    { sku: "SKU-WH-FIRE-06", name: "ABC Dry Powder Extinguisher 6kg", cat: "FIRE_SAFETY", hsn: "8424", uom: "NOS", qty: 24 },
    { sku: "SKU-WH-HVAC-07", name: "AHU Pre-Filter Panel 24x24", cat: "HVAC", hsn: "8421", uom: "NOS", qty: 30 },
    { sku: "SKU-WH-PLMB-08", name: "Brass Gate Valve 50mm", cat: "PLUMBING", hsn: "8481", uom: "NOS", qty: 18 },
    { sku: "SKU-WH-LIFT-09", name: "Elevator Door Sensor Pair", cat: "ELEVATOR", hsn: "8536", uom: "SET", qty: 8 },
    { sku: "SKU-WH-CLEAN-10", name: "Industrial Floor Scrubber Detergent 20L", cat: "HOUSEKEEPING", hsn: "3402", uom: "CAN", qty: 22 },
  ];

  for (const it of whItemSpecs) {
    const item = await prisma.inventoryItem.upsert({
      where: { tenantId_sku: { tenantId: uvgId, sku: it.sku } },
      update: {},
      create: {
        tenantId: uvgId,
        sku: it.sku,
        name: it.name,
        category: it.cat,
        hsnCode: it.hsn,
        uom: it.uom,
        reorderLevel: 10,
      },
    });
    await prisma.stockBalance.upsert({
      where: { tenantId_storeId_itemId: { tenantId: uvgId, storeId: whStore.id, itemId: item.id } },
      update: {},
      create: { tenantId: uvgId, storeId: whStore.id, itemId: item.id, quantity: it.qty },
    });
  }

  // 5 Vendors + 8 Purchase Orders
  const vendorDefs = [
    { name: "Apex HVAC & Chillers Pvt Ltd", cat: "HVAC", email: "sales@apexhvac.example", contact: "Rakesh Gupta" },
    { name: "Schindler Elevator Services", cat: "ELEVATOR", email: "service@schindler-demo.example", contact: "Vikram Nair" },
    { name: "Peenya MHE & Hydraulics", cat: "MHE_SPARES", email: "orders@peenyamhe.example", contact: "Sandeep Rao" },
    { name: "SafeGuard Fire & Security Systems", cat: "FIRE_SAFETY", email: "support@safeguard-demo.example", contact: "Anil Kumar" },
    { name: "CleanPro Facility Consumables", cat: "HOUSEKEEPING", email: "dispatch@cleanpro-demo.example", contact: "Meenakshi Iyer" },
  ];
  const seededVendors: Array<{ id: string }> = [];
  for (const vd of vendorDefs) {
    let v = await prisma.vendor.findFirst({ where: { tenantId: uvgId, name: vd.name } });
    if (!v) {
      v = await prisma.vendor.create({
        data: {
          tenantId: uvgId,
          name: vd.name,
          category: vd.cat,
          contactName: vd.contact,
          contactEmail: vd.email,
        },
      });
    }
    seededVendors.push({ id: v.id });
  }

  for (let i = 1; i <= 8; i++) {
    const poNumber = `PO-EXP-${String(i).padStart(3, "0")}`;
    const v = seededVendors[(i - 1) % seededVendors.length];
    await prisma.purchaseOrder.upsert({
      where: { tenantId_poNumber: { tenantId: uvgId, poNumber } },
      update: {},
      create: {
        tenantId: uvgId,
        poNumber,
        vendorId: v.id,
        storeId: whStore.id,
        propertyId: i <= 4 ? uvgWarehouseProp.id : uvgBusinessParkId,
        subtotalInr: 15000 + i * 2500,
        taxInr: (15000 + i * 2500) * 0.18,
        totalInr: (15000 + i * 2500) * 1.18,
        status: i <= 3 ? "APPROVED" : i <= 6 ? "DRAFT" : "RECEIVED",
      },
    });
  }

  // =========================================================================
  // 4. HORIZON SECOND TENANT — HORIZON CORPORATE CAMPUS (2 BUILDINGS)
  // =========================================================================
  const hrzHierarchy = [
    { level: "TOWER", label: "Tower" },
    { level: "FLOOR", label: "Floor" },
    { level: "SUITE", label: "Suite" },
  ] as Prisma.InputJsonValue;

  const horizonCorpProp = await prisma.property.upsert({
    where: { tenantId_code: { tenantId: horizonId, code: "HRZ-CORP-PUN" } },
    update: { hierarchyConfig: hrzHierarchy },
    create: {
      tenantId: horizonId,
      name: "Horizon Corporate Campus",
      code: "HRZ-CORP-PUN",
      category: PropertyCategory.COMMERCIAL,
      addressLine1: "Hinjewadi Phase 2",
      city: "Pune",
      state: "Maharashtra",
      country: "India",
      postalCode: "411057",
      hierarchyConfig: hrzHierarchy,
    },
  });

  const horizonBuildingsSpec = [
    { code: "HORIZON-NORTH", name: "Horizon North Tower", prefix: "HN" },
    { code: "HORIZON-SOUTH", name: "Horizon South Tower", prefix: "HS" },
  ];

  for (const hbSpec of horizonBuildingsSpec) {
    const hb = await prisma.building.upsert({
      where: { tenantId_propertyId_code: { tenantId: horizonId, propertyId: horizonCorpProp.id, code: hbSpec.code } },
      update: {},
      create: { tenantId: horizonId, propertyId: horizonCorpProp.id, name: hbSpec.name, code: hbSpec.code, totalFloors: 3 },
    });
    for (let fl = 1; fl <= 3; fl++) {
      const floor = await prisma.floor.upsert({
        where: { tenantId_buildingId_floorNumber: { tenantId: horizonId, buildingId: hb.id, floorNumber: fl } },
        update: {},
        create: { tenantId: horizonId, buildingId: hb.id, floorNumber: fl, label: `Floor ${fl}` },
      });
      for (let u = 1; u <= 2; u++) {
        await prisma.unit.upsert({
          where: { tenantId_floorId_unitNumber: { tenantId: horizonId, floorId: floor.id, unitNumber: `${hbSpec.prefix}-${fl}0${u}` } },
          update: {},
          create: {
            tenantId: horizonId,
            floorId: floor.id,
            unitNumber: `${hbSpec.prefix}-${fl}0${u}`,
            unitType: UnitType.OFFICE_SUITE,
            occupancyStatus: OccupancyStatus.LEASED_OFFICE,
            areaSqft: 3000,
          },
        });
      }
    }
  }

  // =========================================================================
  // 5. RESIDENT HOUSEHOLDS (LINKED TO .test ACCOUNTS FROM seed-demo.ts)
  // =========================================================================
  const unitA101 = emeraldUnits.get("A-101")!;
  const unitB203 = emeraldUnits.get("B-203")!;
  const unitC301 = emeraldUnits.get("C-301")!;

  const householdDefs = [
    { userId: resA101Id, unitId: unitA101.id, name: "Verma Household (A-101)", role: OccupancyRole.OWNER },
    { userId: resB203Id, unitId: unitB203.id, name: "Rao Household (B-203)", role: OccupancyRole.TENANT },
    { userId: resC301Id, unitId: unitC301.id, name: "Deshmukh Household (C-301)", role: OccupancyRole.OWNER },
  ];

  for (const hd of householdDefs) {
    await prisma.propertyOccupancy.upsert({
      where: { tenantId_unitId_userId_isActive: { tenantId: uvgId, unitId: hd.unitId, userId: hd.userId, isActive: true } },
      update: {},
      create: {
        tenantId: uvgId,
        propertyId: uvgSocietyId,
        unitId: hd.unitId,
        userId: hd.userId,
        occupancyRole: hd.role,
        isActive: true,
      },
    });

    const fullName = hd.name.split(" Household")[0];
    let person = await prisma.person.findFirst({ where: { tenantId: uvgId, fullName } });
    if (!person) {
      person = await prisma.person.create({
        data: { tenantId: uvgId, fullName },
      });
    }

    const household = await prisma.household.upsert({
      where: { tenantId_unitId_name: { tenantId: uvgId, unitId: hd.unitId, name: hd.name } },
      update: {},
      create: { tenantId: uvgId, propertyId: uvgSocietyId, unitId: hd.unitId, name: hd.name },
    });

    await prisma.householdMember.upsert({
      where: { householdId_personId: { householdId: household.id, personId: person.id } },
      update: {},
      create: {
        tenantId: uvgId,
        householdId: household.id,
        personId: person.id,
        relationship: "SELF",
        memberType: "PRIMARY",
        canInviteVisitors: true,
      },
    });

    if (hd.role === OccupancyRole.OWNER) {
      const existingOwn = await prisma.ownership.findFirst({ where: { tenantId: uvgId, unitId: hd.unitId, personId: person.id } });
      if (!existingOwn) {
        await prisma.ownership.create({
          data: {
            tenantId: uvgId,
            propertyId: uvgSocietyId,
            unitId: hd.unitId,
            personId: person.id,
            ownershipType: OwnershipType.SOLE,
            sharePercentage: 100,
            startDate: new Date("2025-01-01T00:00:00Z"),
            isCurrent: true,
          },
        });
      }
    } else {
      const existingTen = await prisma.tenancy.findFirst({ where: { tenantId: uvgId, unitId: hd.unitId } });
      if (!existingTen) {
        await prisma.tenancy.create({
          data: {
            tenantId: uvgId,
            propertyId: uvgSocietyId,
            unitId: hd.unitId,
            tenancyType: TenancyType.RESIDENTIAL,
            startDate: new Date("2025-06-01T00:00:00Z"),
            rentAmount: 42000,
            status: TenancyStatus.ACTIVE,
          },
        });
      }
    }

    if (hd.unitId === unitA101.id) {
      await prisma.propertyOccupancy.upsert({
        where: { tenantId_unitId_userId_isActive: { tenantId: uvgId, unitId: hd.unitId, userId: famA101Id, isActive: true } },
        update: {},
        create: {
          tenantId: uvgId,
          propertyId: uvgSocietyId,
          unitId: hd.unitId,
          userId: famA101Id,
          occupancyRole: OccupancyRole.FAMILY_MEMBER,
          isActive: true,
        },
      });
      let famPerson = await prisma.person.findFirst({ where: { tenantId: uvgId, fullName: "Meera Verma" } });
      if (!famPerson) {
        famPerson = await prisma.person.create({
          data: { tenantId: uvgId, fullName: "Meera Verma" },
        });
      }
      await prisma.householdMember.upsert({
        where: { householdId_personId: { householdId: household.id, personId: famPerson.id } },
        update: {},
        create: {
          tenantId: uvgId,
          householdId: household.id,
          personId: famPerson.id,
          relationship: "SPOUSE",
          memberType: "ADULT",
          canInviteVisitors: true,
        },
      });
    }
  }

  // =========================================================================
  // 6. OPERATIONAL FIXTURES (ASSETS >=15, WO >=15, PM >=8, HK >=10, COMPLAINTS >=8, VISITORS >=10)
  // =========================================================================
  const assetSpecs = [
    { code: "AST-APEX-A-01", propId: uvgBusinessParkId, name: "Tower A Chiller Unit 1", cat: "HVAC", loc: "APEX-TOWER-A Roof" },
    { code: "AST-APEX-A-02", propId: uvgBusinessParkId, name: "Tower A Passenger Lift 1", cat: "ELEVATOR", loc: "APEX-TOWER-A Core" },
    { code: "AST-APEX-A-03", propId: uvgBusinessParkId, name: "Tower A Main LT Panel", cat: "ELECTRICAL", loc: "APEX-TOWER-A Basement" },
    { code: "AST-APEX-B-01", propId: uvgBusinessParkId, name: "Tower B BMS Controller", cat: "SECURITY", loc: "APEX-TOWER-B Floor 4" },
    { code: "AST-APEX-B-02", propId: uvgBusinessParkId, name: "Tower B Fire Jockey Pump", cat: "FIRE_SAFETY", loc: "APEX-TOWER-B Pump Room" },
    { code: "AST-APEX-C-01", propId: uvgBusinessParkId, name: "Central Services DG Set 1000kVA", cat: "GENERATOR", loc: "APEX-SERVICES-C Yard" },
    { code: "AST-APEX-C-02", propId: uvgBusinessParkId, name: "Central Services Hydro Pump", cat: "PLUMBING", loc: "APEX-SERVICES-C Floor 2" },
    { code: "AST-EMR-A-01", propId: uvgSocietyId, name: "Emerald Block A Lift 1", cat: "ELEVATOR", loc: "EMERALD-A Lobby" },
    { code: "AST-EMR-B-01", propId: uvgSocietyId, name: "Emerald Block B Lift 1", cat: "ELEVATOR", loc: "EMERALD-B Lobby" },
    { code: "AST-EMR-C-01", propId: uvgSocietyId, name: "Emerald Block C Lift 1", cat: "ELEVATOR", loc: "EMERALD-C Lobby" },
    { code: "AST-EMR-WTP-01", propId: uvgSocietyId, name: "Emerald STP & Water Treatment", cat: "PLUMBING", loc: "Emerald Utility Yard" },
    { code: "AST-EMR-SEC-01", propId: uvgSocietyId, name: "Emerald Gate 1 Boom Barrier", cat: "SECURITY", loc: "EMERALD-GATE-1" },
    { code: "AST-WH-A-01", propId: uvgWarehouseProp.id, name: "Warehouse A Dock Leveler 1", cat: "MHE", loc: "UVG-WH-A Bay 1" },
    { code: "AST-WH-A-02", propId: uvgWarehouseProp.id, name: "Warehouse A Reach Truck #1", cat: "MHE", loc: "UVG-WH-A Aisle 2" },
    { code: "AST-WH-B-01", propId: uvgWarehouseProp.id, name: "Warehouse B Air Compressor", cat: "HVAC", loc: "UVG-WH-B Workshop" },
    { code: "AST-WH-B-02", propId: uvgWarehouseProp.id, name: "Warehouse B Fire Hydrant Pump", cat: "FIRE_SAFETY", loc: "UVG-WH-B Pump Bay" },
    { code: "AST-APEX-A-04", propId: uvgBusinessParkId, name: "Tower A AHU Floor 3", cat: "HVAC", loc: "APEX-TOWER-A Floor 3" },
    { code: "AST-APEX-B-03", propId: uvgBusinessParkId, name: "Tower B UPS 250kVA", cat: "ELECTRICAL", loc: "APEX-TOWER-B Level 1" },
    { code: "AST-EMR-A-02", propId: uvgSocietyId, name: "Emerald Block A Fire Panel", cat: "FIRE_SAFETY", loc: "EMERALD-A Ground" },
    { code: "AST-EMR-B-02", propId: uvgSocietyId, name: "Emerald Block B Booster Pump", cat: "PLUMBING", loc: "EMERALD-B Terrace" },
  ];

  const seededAssets: Array<{ id: string; propertyId: string; name: string }> = [];
  for (const a of assetSpecs) {
    const asset = await prisma.asset.upsert({
      where: { tenantId_assetCode: { tenantId: uvgId, assetCode: a.code } },
      update: {},
      create: {
        tenantId: uvgId,
        propertyId: a.propId,
        assetCode: a.code,
        name: a.name,
        category: a.cat,
        qrToken: `QR-${a.code}`,
        locationLabel: a.loc,
      },
    });
    seededAssets.push({ id: asset.id, propertyId: a.propId, name: a.name });
  }

  // Horizon separate asset
  await prisma.asset.upsert({
    where: { tenantId_assetCode: { tenantId: horizonId, assetCode: "AST-HRZ-N-01" } },
    update: {},
    create: {
      tenantId: horizonId,
      propertyId: horizonCorpProp.id,
      assetCode: "AST-HRZ-N-01",
      name: "Horizon North Chiller",
      category: "HVAC",
      qrToken: "QR-AST-HRZ-N-01",
      locationLabel: "HORIZON-NORTH Roof",
    },
  });

  // 20 Work Orders across Apex, Emerald, and Warehouse
  const woStatuses: WorkOrderStatus[] = [
    WorkOrderStatus.SUBMITTED,
    WorkOrderStatus.ASSIGNED,
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.COMPLETED,
    WorkOrderStatus.CLOSED,
  ];
  for (let i = 1; i <= 20; i++) {
    const targetAsset = seededAssets[(i - 1) % seededAssets.length];
    const woNumber = `WO-EXP-${String(i).padStart(3, "0")}`;
    await prisma.workOrder.upsert({
      where: { tenantId_woNumber: { tenantId: uvgId, woNumber } },
      update: {},
      create: {
        tenantId: uvgId,
        propertyId: targetAsset.propertyId,
        assetId: targetAsset.id,
        woNumber,
        title: `Inspection & Servicing — ${targetAsset.name} (#${i})`,
        description: `Scheduled operational maintenance for ${targetAsset.name}`,
        type: i % 2 === 0 ? WorkOrderType.PREVENTIVE : WorkOrderType.CORRECTIVE,
        priority: i % 3 === 0 ? MaintenancePriority.HIGH : MaintenancePriority.NORMAL,
        status: woStatuses[(i - 1) % woStatuses.length],
      },
    });
  }

  // 8 PM Schedules
  for (let i = 1; i <= 8; i++) {
    const targetAsset = seededAssets[i - 1];
    const title = `PM Plan ${i}: ${targetAsset.name}`;
    const existing = await prisma.maintenanceSchedule.findFirst({ where: { tenantId: uvgId, title } });
    if (!existing) {
      await prisma.maintenanceSchedule.create({
        data: {
          tenantId: uvgId,
          propertyId: targetAsset.propertyId,
          assetId: targetAsset.id,
          title,
          frequency: i % 2 === 0 ? PmFrequency.MONTHLY : PmFrequency.WEEKLY,
          checklistTemplateJson: ["Inspect physical condition", "Log operating parameters", "Verify safety interlocks"],
          nextDueAt: new Date(Date.now() + i * 86400000),
          isActive: true,
        },
      });
    }
  }

  // 10 Housekeeping Zones across Apex & Emerald
  for (let i = 1; i <= 10; i++) {
    const isApex = i <= 5;
    const name = isApex ? `Apex Zone ${i} — Lobby & Corridors` : `Emerald Zone ${i - 5} — Block Common Area`;
    const propId = isApex ? uvgBusinessParkId : uvgSocietyId;
    const qrToken = `QR-HK-EXP-${i}`;
    await prisma.housekeepingZone.upsert({
      where: { qrToken },
      update: {},
      create: {
        tenantId: uvgId,
        propertyId: propId,
        name,
        floorLabel: `Floor ${((i - 1) % 3) + 1}`,
        checklistTemplateJson: ["Sweep & mop floor", "Sanitize touchpoints", "Check lighting"],
        qrToken,
      },
    });
  }

  // 10 Residential Complaints across Emerald blocks
  for (let i = 1; i <= 10; i++) {
    const ticketNumber = `CMP-EMR-${String(i).padStart(3, "0")}`;
    await prisma.complaint.upsert({
      where: { tenantId_ticketNumber: { tenantId: uvgId, ticketNumber } },
      update: {
        unitId: i <= 3 ? unitA101.id : i <= 6 ? unitB203.id : unitC301.id,
        reportedById: i <= 3 ? resA101Id : i <= 6 ? resB203Id : resC301Id,
      },
      create: {
        tenantId: uvgId,
        propertyId: uvgSocietyId,
        unitId: i <= 3 ? unitA101.id : i <= 6 ? unitB203.id : unitC301.id,
        reportedById: i <= 3 ? resA101Id : i <= 6 ? resB203Id : resC301Id,
        ticketNumber,
        title: `Emerald Block ${i <= 3 ? "A" : i <= 6 ? "B" : "C"} Maintenance Request #${i}`,
        description: `Fixture complaint #${i} across residential block`,
        priority: i % 3 === 0 ? ComplaintPriority.HIGH : ComplaintPriority.MEDIUM,
        status: i % 2 === 0 ? ComplaintStatus.IN_PROGRESS : ComplaintStatus.OPEN,
      },
    });
  }

  // 10 Visitor Passes
  for (let i = 1; i <= 10; i++) {
    const qrToken = `QR-VIS-EMR-${String(i).padStart(3, "0")}`;
    await prisma.visitorPass.upsert({
      where: { tenantId_qrToken: { tenantId: uvgId, qrToken } },
      update: {
        unitId: i % 2 === 0 ? unitA101.id : unitB203.id,
        hostUserId: i % 2 === 0 ? resA101Id : resB203Id,
      },
      create: {
        tenantId: uvgId,
        propertyId: uvgSocietyId,
        unitId: i % 2 === 0 ? unitA101.id : unitB203.id,
        hostUserId: i % 2 === 0 ? resA101Id : resB203Id,
        visitorName: `Guest Visitor ${i}`,
        visitorPhone: `+9198000100${String(i).padStart(2, "0")}`,
        visitorCategory: VisitorCategory.PERSONAL_GUEST,
        purpose: "Resident visit",
        qrToken,
        validFrom: new Date(Date.now() - 3600000),
        validTo: new Date(Date.now() + 86400000),
        status:
          i <= 4
            ? VisitorStatus.CHECKED_IN
            : i <= 7
            ? VisitorStatus.APPROVED
            : VisitorStatus.CHECKED_OUT,
      },
    });
  }

  // 6 Deliveries
  for (let i = 1; i <= 6; i++) {
    const tracking = `TRK-EMR-DEL-${i}`;
    const exists = await prisma.delivery.findFirst({ where: { tenantId: uvgId, referenceNumber: tracking } });
    if (!exists) {
      await prisma.delivery.create({
        data: {
          tenantId: uvgId,
          propertyId: uvgSocietyId,
          unitId: i % 2 === 0 ? unitA101.id : unitB203.id,
          deliveryCategory: i % 2 === 0 ? DeliveryCategory.COURIER : DeliveryCategory.GROCERY,
          referenceNumber: tracking,
          deliveryPersonName: i % 2 === 0 ? "Courier Partner A" : "Grocery Partner B",
          status: i <= 3 ? DeliveryStatus.ARRIVED : DeliveryStatus.HANDED_OVER,
        },
      });
    }
  }

  // 6 Vehicles
  for (let i = 1; i <= 6; i++) {
    const reg = `MH02F360${i}`;
    await prisma.vehicle.upsert({
      where: { tenantId_registrationNumber: { tenantId: uvgId, registrationNumber: reg } },
      update: {},
      create: {
        tenantId: uvgId,
        propertyId: uvgSocietyId,
        unitId: i <= 2 ? unitA101.id : i <= 4 ? unitB203.id : unitC301.id,
        registrationNumber: reg,
        vehicleCategory: i % 2 === 0 ? VehicleCategory.OWNER : VehicleCategory.RESIDENT,
        make: i % 3 === 0 ? "Honda" : "Tata",
        model: i % 3 === 0 ? "Activa" : "Nexon EV",
        isActive: true,
      },
    });
  }

  // 8 Amenity Bookings
  for (let i = 1; i <= 8; i++) {
    const am = emeraldAmenities[(i - 1) % emeraldAmenities.length];
    const startsAt = new Date(Date.now() + (10 + i) * 86400000);
    startsAt.setUTCHours(9, 0, 0, 0);
    const endsAt = new Date(startsAt.getTime() + 2 * 3600000);
    const qrToken = `QR-AMN-EXP-${i}`;
    await prisma.amenityBooking.upsert({
      where: { qrToken },
      update: { userId: i % 2 === 0 ? resA101Id : resC301Id },
      create: {
        tenantId: uvgId,
        propertyId: uvgSocietyId,
        amenityId: am.id,
        userId: i % 2 === 0 ? resA101Id : resC301Id,
        startsAt,
        endsAt,
        qrToken,
        purpose: `Community Fixture Booking #${i}`,
        status:
          i <= 4
            ? AmenityBookingStatus.CONFIRMED
            : i <= 6
            ? AmenityBookingStatus.PENDING_APPROVAL
            : AmenityBookingStatus.CANCELLED,
      },
    });
  }

  // 6 Community Announcements / Notices
  for (let i = 1; i <= 6; i++) {
    const title = `Emerald Notice #${i}: Society Operational Update`;
    const exists = await prisma.announcementPost.findFirst({ where: { tenantId: uvgId, propertyId: uvgSocietyId, title } });
    if (!exists) {
      await prisma.announcementPost.create({
        data: {
          tenantId: uvgId,
          propertyId: uvgSocietyId,
          authorId: orgOwnerId,
          title,
          body: `Official society notice #${i} for Emerald Greens blocks A, B, and C.`,
          isPinned: i === 1,
        },
      });
    }
  }

  console.log("Multi-building, multi-property demo expansion seeded successfully.");
}
