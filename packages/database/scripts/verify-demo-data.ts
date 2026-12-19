import { PrismaClient } from "@prisma/client";

async function main() {
  const dbUrl = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!dbUrl) throw new Error("DATABASE_URL or MIGRATION_DATABASE_URL must be set.");
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
  await prisma.$connect();

  try {
    await prisma.$executeRawUnsafe(`SELECT set_config('app.rls_bypass', 'true', false)`);

    const uvg = await prisma.organisation.findUniqueOrThrow({ where: { slug: "uvg" } });
    const horizon = await prisma.organisation.findUniqueOrThrow({ where: { slug: "horizon" } });

    const counts = {
      uvgProperties: await prisma.property.count({ where: { tenantId: uvg.id } }),
      horizonProperties: await prisma.property.count({ where: { tenantId: horizon.id } }),
      uvgBuildings: await prisma.building.count({ where: { tenantId: uvg.id } }),
      horizonBuildings: await prisma.building.count({ where: { tenantId: horizon.id } }),
      uvgFloors: await prisma.floor.count({ where: { tenantId: uvg.id } }),
      horizonFloors: await prisma.floor.count({ where: { tenantId: horizon.id } }),
      uvgUnits: await prisma.unit.count({ where: { tenantId: uvg.id } }),
      horizonUnits: await prisma.unit.count({ where: { tenantId: horizon.id } }),
      uvgDepartments: await prisma.officeDepartment.count({ where: { tenantId: uvg.id } }),
      uvgGates: await prisma.gate.count({ where: { tenantId: uvg.id } }),
      uvgAmenities: await prisma.amenity.count({ where: { tenantId: uvg.id } }),
      uvgAssets: await prisma.asset.count({ where: { tenantId: uvg.id } }),
      uvgWorkOrders: await prisma.workOrder.count({ where: { tenantId: uvg.id } }),
      uvgPmSchedules: await prisma.maintenanceSchedule.count({ where: { tenantId: uvg.id } }),
      uvgHkZones: await prisma.housekeepingZone.count({ where: { tenantId: uvg.id } }),
      uvgComplaints: await prisma.complaint.count({ where: { tenantId: uvg.id } }),
      uvgVisitors: await prisma.visitorPass.count({ where: { tenantId: uvg.id } }),
      uvgDeliveries: await prisma.delivery.count({ where: { tenantId: uvg.id } }),
      uvgVehicles: await prisma.vehicle.count({ where: { tenantId: uvg.id } }),
      uvgAmenityBookings: await prisma.amenityBooking.count({ where: { tenantId: uvg.id } }),
      uvgAnnouncements: await prisma.announcementPost.count({ where: { tenantId: uvg.id } }),
      uvgWarehouses: await prisma.warehouse.count({ where: { tenantId: uvg.id } }),
      uvgInventoryItems: await prisma.inventoryItem.count({ where: { tenantId: uvg.id } }),
      uvgStockBalances: await prisma.stockBalance.count({ where: { tenantId: uvg.id } }),
      uvgVendors: await prisma.vendor.count({ where: { tenantId: uvg.id } }),
      uvgPurchaseOrders: await prisma.purchaseOrder.count({ where: { tenantId: uvg.id } }),
      demoTestUsers: await prisma.user.count({ where: { email: { endsWith: ".test" } } }),
      totalUsers: await prisma.user.count(),
      totalMemberships: await prisma.organisationMember.count(),
      totalRoleAssignments: await prisma.userRoleAssignment.count(),
      totalAccessScopes: await prisma.accessScope.count(),
    };

    console.table(counts);

    // Integrity checks: no orphaned floors/units/cross-tenant links
    const [orphans] = await prisma.$queryRawUnsafe<
      Array<{ orphan_floors: number; orphan_units: number; cross_tenant_buildings: number }>
    >(`
      SELECT
        (SELECT count(*)::int FROM floors f LEFT JOIN buildings b ON b.id = f.building_id WHERE b.id IS NULL) AS orphan_floors,
        (SELECT count(*)::int FROM units u LEFT JOIN floors f ON f.id = u.floor_id WHERE f.id IS NULL) AS orphan_units,
        (SELECT count(*)::int FROM buildings b JOIN properties p ON p.id = b.property_id WHERE b.tenant_id <> p.tenant_id) AS cross_tenant_buildings
    `);
    console.log("[db:verify-demo] Integrity:", orphans);
    if (orphans.orphan_floors > 0 || orphans.orphan_units > 0 || orphans.cross_tenant_buildings > 0) {
      throw new Error(`Integrity failure: ${JSON.stringify(orphans)}`);
    }

    const assertions: Array<[string, number, number]> = [
      ["uvgBuildings + horizonBuildings", counts.uvgBuildings + counts.horizonBuildings, 10],
      ["uvgDepartments", counts.uvgDepartments, 7],
      ["uvgGates", counts.uvgGates, 3],
      ["uvgAmenities", counts.uvgAmenities, 5],
      ["uvgAssets", counts.uvgAssets, 20],
      ["uvgWorkOrders", counts.uvgWorkOrders, 20],
      ["uvgPmSchedules", counts.uvgPmSchedules, 8],
      ["uvgHkZones", counts.uvgHkZones, 10],
      ["uvgComplaints", counts.uvgComplaints, 10],
      ["uvgVisitors", counts.uvgVisitors, 10],
      ["uvgDeliveries", counts.uvgDeliveries, 6],
      ["uvgVehicles", counts.uvgVehicles, 6],
      ["uvgAmenityBookings", counts.uvgAmenityBookings, 8],
      ["uvgAnnouncements", counts.uvgAnnouncements, 6],
      ["uvgInventoryItems", counts.uvgInventoryItems, 10],
      ["uvgVendors", counts.uvgVendors, 5],
      ["uvgPurchaseOrders", counts.uvgPurchaseOrders, 8],
      ["demoTestUsers", counts.demoTestUsers, 28],
    ];

    for (const [label, actual, min] of assertions) {
      if (actual < min) {
        throw new Error(`Minimum fixture target not met for ${label}: actual=${actual} < min=${min}`);
      }
    }

    console.log("[db:verify-demo] PASS: All demo fixture counts and relational integrity checks passed.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("[db:verify-demo] FAIL:", e);
  process.exit(1);
});
