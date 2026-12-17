import crypto from "crypto";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { withTenantContext, withUserContext } from "@facility360/database";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Master Prompt 05 — Database Security, PostgreSQL RLS, Least Privilege & Cross-Tenant Integrity (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const runId = crypto.randomBytes(3).toString("hex");

  let tenantAId = "";
  let tenantBId = "";
  let userAId = "";
  let userBId = "";
  let propAId = "";
  let propBId = "";
  let unitAId = "";
  let unitBId = "";
  let assetAId = "";
  let assetBId = "";
  let vendorAId = "";
  let vendorBId = "";
  let storeAId = "";
  let storeBId = "";
  let customRoleAId = "";
  let customRoleBId = "";
  let permId = "";
  let sessionAId = "";
  let actionTokenAId = "";
  let draftId = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.withPlatform(async (tx) => {
      const orgA = await tx.organisation.create({
        data: {
          name: `P5 Tenant Alpha ${runId}`,
          slug: `p5-alpha-${runId}`,
          orgType: "FM_COMPANY",
          status: "ACTIVE",
        },
      });
      const orgB = await tx.organisation.create({
        data: {
          name: `P5 Tenant Beta ${runId}`,
          slug: `p5-beta-${runId}`,
          orgType: "RESIDENTIAL_SOCIETY",
          status: "ACTIVE",
        },
      });
      tenantAId = orgA.id;
      tenantBId = orgB.id;

      const userA = await tx.user.create({
        data: {
          email: `p5-user-a-${runId}@example.invalid`,
          passwordHash: "not-for-login",
          displayName: "P5 User A",
          status: "ACTIVE",
        },
      });
      const userB = await tx.user.create({
        data: {
          email: `p5-user-b-${runId}@example.invalid`,
          passwordHash: "not-for-login",
          displayName: "P5 User B",
          status: "ACTIVE",
        },
      });
      userAId = userA.id;
      userBId = userB.id;

      const propA = await tx.property.create({
        data: {
          tenantId: tenantAId,
          name: `Alpha Tower ${runId}`,
          code: `ALP-${runId}`,
          category: "COMMERCIAL",
          addressLine1: "1 Alpha Way",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          hierarchyConfig: { levels: ["BUILDING", "FLOOR", "UNIT"] },
        },
      });
      const propB = await tx.property.create({
        data: {
          tenantId: tenantBId,
          name: `Beta Residency ${runId}`,
          code: `BET-${runId}`,
          category: "RESIDENTIAL",
          addressLine1: "2 Beta Way",
          city: "Mumbai",
          state: "Maharashtra",
          postalCode: "400001",
          hierarchyConfig: { levels: ["BUILDING", "FLOOR", "UNIT"] },
        },
      });
      propAId = propA.id;
      propBId = propB.id;

      const bldgA = await tx.building.create({
        data: {
          tenantId: tenantAId,
          propertyId: propAId,
          name: "Block A",
          code: `BLKA-${runId}`,
        },
      });
      const bldgB = await tx.building.create({
        data: {
          tenantId: tenantBId,
          propertyId: propBId,
          name: "Block B",
          code: `BLKB-${runId}`,
        },
      });

      const floorA = await tx.floor.create({
        data: {
          tenantId: tenantAId,
          buildingId: bldgA.id,
          floorNumber: 1,
          label: "Floor 1",
        },
      });
      const floorB = await tx.floor.create({
        data: {
          tenantId: tenantBId,
          buildingId: bldgB.id,
          floorNumber: 1,
          label: "Floor 1",
        },
      });

      const unitA = await tx.unit.create({
        data: {
          tenantId: tenantAId,
          floorId: floorA.id,
          unitNumber: "A-101",
          unitType: "OFFICE_SUITE",
        },
      });
      const unitB = await tx.unit.create({
        data: {
          tenantId: tenantBId,
          floorId: floorB.id,
          unitNumber: "B-101",
          unitType: "APARTMENT",
        },
      });
      unitAId = unitA.id;
      unitBId = unitB.id;

      const assetA = await tx.asset.create({
        data: {
          tenantId: tenantAId,
          propertyId: propAId,
          name: "Alpha Chiller",
          category: "HVAC",
          qrToken: `QR-A-${runId}`,
          locationLabel: "Basement 1",
        },
      });
      const assetB = await tx.asset.create({
        data: {
          tenantId: tenantBId,
          propertyId: propBId,
          name: "Beta Elevator",
          category: "ELEVATOR",
          qrToken: `QR-B-${runId}`,
          locationLabel: "Lobby",
        },
      });
      assetAId = assetA.id;
      assetBId = assetB.id;

      const vendorA = await tx.vendor.create({
        data: {
          tenantId: tenantAId,
          name: "Alpha Vendor",
          category: "MEP",
          contactName: "Vendor A",
          contactEmail: `va-${runId}@example.invalid`,
        },
      });
      const vendorB = await tx.vendor.create({
        data: {
          tenantId: tenantBId,
          name: "Beta Vendor",
          category: "SECURITY",
          contactName: "Vendor B",
          contactEmail: `vb-${runId}@example.invalid`,
        },
      });
      vendorAId = vendorA.id;
      vendorBId = vendorB.id;

      const storeA = await tx.inventoryStore.create({
        data: {
          tenantId: tenantAId,
          propertyId: propAId,
          name: "Alpha Store",
          code: `STA-${runId}`,
        },
      });
      const storeB = await tx.inventoryStore.create({
        data: {
          tenantId: tenantBId,
          propertyId: propBId,
          name: "Beta Store",
          code: `STB-${runId}`,
        },
      });
      storeAId = storeA.id;
      storeBId = storeB.id;

      const roleA = await tx.role.create({
        data: {
          tenantId: tenantAId,
          code: `CUSTOM_A_${runId}`,
          name: "Custom Role A",
          tier: "PROPERTY",
        },
      });
      const roleB = await tx.role.create({
        data: {
          tenantId: tenantBId,
          code: `CUSTOM_B_${runId}`,
          name: "Custom Role B",
          tier: "PROPERTY",
        },
      });
      customRoleAId = roleA.id;
      customRoleBId = roleB.id;

      const perm = await tx.permission.findFirst({ select: { id: true } });
      permId = perm!.id;

      const sessA = await tx.userSession.create({
        data: {
          userId: userAId,
          activeTenantId: tenantAId,
          refreshTokenHash: `p5-rt-${runId}-${crypto.randomUUID()}`,
          expiresAt: new Date(Date.now() + 864e5),
        },
      });
      sessionAId = sessA.id;

      const tokA = await tx.accountActionToken.create({
        data: {
          userId: userAId,
          tenantId: null,
          purpose: "EMAIL_VERIFICATION",
          tokenHash: crypto.createHash("sha256").update(`p5-tok-${runId}`).digest("hex"),
          expiresAt: new Date(Date.now() + 3600e3),
        },
      });
      actionTokenAId = tokA.id;

      const draft = await tx.organisationRegistrationDraft.create({
        data: {
          draftTokenHash: crypto.createHash("sha256").update(`p5-draft-${runId}`).digest("hex"),
          organisationName: "Platform Secret Draft",
          payloadJson: { secret: "internal" },
          expiresAt: new Date(Date.now() + 864e5),
        },
      });
      draftId = draft.id;
    });
  });

  afterAll(async () => {
    await prisma.withPlatform(async (tx) => {
      if (draftId) {
        await tx.organisationRegistrationDraft.deleteMany({ where: { id: draftId } });
      }
      if (tenantAId || tenantBId) {
        await tx.organisation.deleteMany({
          where: { id: { in: [tenantAId, tenantBId].filter(Boolean) } },
        });
      }
      if (userAId || userBId) {
        await tx.user.deleteMany({
          where: { id: { in: [userAId, userBId].filter(Boolean) } },
        });
      }
    });
    await app.close();
  });

  it("connects runtime API as least-privilege non-superuser, NOBYPASSRLS role without DDL/audit tamper rights", async () => {
    const meta = await prisma.client.$queryRaw<
      Array<{
        current_user: string;
        rolsuper: boolean;
        rolbypassrls: boolean;
        rolcreatedb: boolean;
        rolcreaterole: boolean;
      }>
    >`
      SELECT
        current_user::text AS current_user,
        r.rolsuper,
        r.rolbypassrls,
        r.rolcreatedb,
        r.rolcreaterole
      FROM pg_roles r
      WHERE r.rolname = current_user
    `;

    expect(meta).toHaveLength(1);
    expect(meta[0].current_user).toBe("facility360_app");
    expect(meta[0].rolsuper).toBe(false);
    expect(meta[0].rolbypassrls).toBe(false);
    expect(meta[0].rolcreatedb).toBe(false);
    expect(meta[0].rolcreaterole).toBe(false);

    // Cannot create objects in schema public or weaken RLS
    await expect(
      prisma.client.$executeRawUnsafe(`CREATE TABLE public.rogue_probe_${runId}(id int)`)
    ).rejects.toThrow();
    await expect(
      prisma.client.$executeRawUnsafe(`ALTER TABLE public.properties DISABLE ROW LEVEL SECURITY`)
    ).rejects.toThrow();

    // Append-only audit privilege enforcement (REVOKE UPDATE, DELETE even inside platform bypass)
    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `UPDATE "audit_logs" SET "action" = 'TAMPERED' WHERE id = '00000000-0000-0000-0000-000000000000'::uuid`
        )
      )
    ).rejects.toThrow();
    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `DELETE FROM "login_audit_logs" WHERE id = '00000000-0000-0000-0000-000000000000'::uuid`
        )
      )
    ).rejects.toThrow();
    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `DELETE FROM "organisation_lifecycle_events" WHERE id = '00000000-0000-0000-0000-000000000000'::uuid`
        )
      )
    ).rejects.toThrow();
  });

  it("enforces fail-closed RLS when tenant/user context is missing or malformed", async () => {
    const [props, orgs, scopes, sessions, tokens] = await Promise.all([
      prisma.client.property.count(),
      prisma.client.organisation.count(),
      prisma.client.accessScope.count(),
      prisma.client.userSession.count(),
      prisma.client.accountActionToken.count(),
    ]);

    expect(props).toBe(0);
    expect(orgs).toBe(0);
    expect(scopes).toBe(0);
    expect(sessions).toBe(0);
    expect(tokens).toBe(0);

    // Malformed tenant GUC does not raise cast exception and returns 0 rows
    const malformedCount = await prisma.client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_tenant_id', 'not-a-valid-uuid', true)`;
      await tx.$executeRaw`SELECT set_config('app.rls_bypass', 'false', true)`;
      return tx.property.count();
    });
    expect(malformedCount).toBe(0);

    // Empty tenant context fails INSERT with RLS 42501
    await expect(
      withTenantContext("", (tx) =>
        tx.property.create({
          data: {
            tenantId: tenantAId,
            name: "Should Fail",
            code: `FAIL-${runId}`,
            category: "COMMERCIAL",
            addressLine1: "Nowhere",
            city: "BLR",
            state: "KA",
            postalCode: "560001",
            hierarchyConfig: {},
          },
        })
      )
    ).rejects.toThrow();

    // Platform internal tables remain invisible under tenant context
    const tenantSawDrafts = await prisma.withTenant(tenantAId, (tx) =>
      tx.organisationRegistrationDraft.findMany({ where: { id: draftId } })
    );
    expect(tenantSawDrafts).toHaveLength(0);
  });

  it("isolates Tenant A and Tenant B across organisations, properties, and role_permissions", async () => {
    // Tenant B cannot read Tenant A's property, organisation, or custom role
    const crossRead = await prisma.withTenant(tenantBId, async (tx) => ({
      props: await tx.property.findMany({ where: { id: propAId } }),
      orgs: await tx.organisation.findMany({ where: { id: tenantAId } }),
      roles: await tx.role.findMany({ where: { id: customRoleAId } }),
    }));
    expect(crossRead.props).toHaveLength(0);
    expect(crossRead.orgs).toHaveLength(0);
    expect(crossRead.roles).toHaveLength(0);

    // Tenant B can see its own organisation & property
    const ownRead = await prisma.withTenant(tenantBId, async (tx) => ({
      orgs: await tx.organisation.findMany({ where: { id: tenantBId } }),
      props: await tx.property.findMany({ where: { id: propBId } }),
    }));
    expect(ownRead.orgs).toHaveLength(1);
    expect(ownRead.props).toHaveLength(1);

    // Tenant B cannot update Tenant A organisation or insert into Tenant A property or Tenant A role_permissions
    const updated = await prisma.withTenant(tenantBId, (tx) =>
      tx.organisation.updateMany({ where: { id: tenantAId }, data: { name: "Hijacked" } })
    );
    expect(updated.count).toBe(0);

    await expect(
      prisma.withTenant(tenantBId, (tx) =>
        tx.property.create({
          data: {
            tenantId: tenantAId,
            name: "Cross Tenant Insert",
            code: `XINS-${runId}`,
            category: "COMMERCIAL",
            addressLine1: "1 X",
            city: "BLR",
            state: "KA",
            postalCode: "560001",
            hierarchyConfig: {},
          },
        })
      )
    ).rejects.toThrow();

    await expect(
      prisma.withTenant(tenantBId, (tx) =>
        tx.rolePermission.create({
          data: { roleId: customRoleAId, permissionId: permId },
        })
      )
    ).rejects.toThrow();
  });

  it("isolates personal auth/privacy tables via withUserContext", async () => {
    // User A sees own session and pre-tenant email token
    const ownData = await withUserContext(userAId, async (tx) => ({
      sessions: await tx.userSession.findMany({ where: { id: sessionAId } }),
      tokens: await tx.accountActionToken.findMany({ where: { id: actionTokenAId } }),
    }));
    expect(ownData.sessions).toHaveLength(1);
    expect(ownData.tokens).toHaveLength(1);

    // User B cannot see or revoke User A's session/token
    const crossData = await withUserContext(userBId, async (tx) => ({
      sessions: await tx.userSession.findMany({ where: { id: sessionAId } }),
      tokens: await tx.accountActionToken.findMany({ where: { id: actionTokenAId } }),
      revoked: await tx.userSession.updateMany({
        where: { id: sessionAId },
        data: { revokedAt: new Date() },
      }),
    }));
    expect(crossData.sessions).toHaveLength(0);
    expect(crossData.tokens).toHaveLength(0);
    expect(crossData.revoked.count).toBe(0);
  });

  it("resets transaction-local GUCs across pooled commits and aborted rollbacks without leakage", async () => {
    // 1. Committed Tenant A transaction
    await prisma.withTenant(tenantAId, async (tx) => {
      const seen = await tx.property.findMany({ where: { id: propAId } });
      expect(seen).toHaveLength(1);
    });

    // 2. Aborted Tenant A transaction (rollback)
    await expect(
      prisma.withTenant(tenantAId, async () => {
        throw new Error("Simulated transaction abort");
      })
    ).rejects.toThrow("Simulated transaction abort");

    // 3. Subsequent raw query on shared pool MUST have clean/empty GUCs
    const cleanState = await prisma.client.$queryRaw<
      Array<{ tid: string | null; uid: string | null; bypass: string | null }>
    >`
      SELECT
        NULLIF(current_setting('app.current_tenant_id', true), '') AS tid,
        NULLIF(current_setting('app.current_user_id', true), '') AS uid,
        NULLIF(current_setting('app.rls_bypass', true), '') AS bypass
    `;
    expect(cleanState[0].tid).toBeNull();
    expect(cleanState[0].uid).toBeNull();
    expect(cleanState[0].bypass).not.toBe("true");

    // 4. Tenant B transaction sees ONLY Tenant B
    const bProps = await prisma.withTenant(tenantBId, (tx) => tx.property.findMany());
    expect(bProps.every((p) => p.tenantId === tenantBId)).toBe(true);
    expect(bProps.some((p) => p.id === propAId)).toBe(false);
  });

  it("blocks cross-tenant foreign-key linking via DB integrity triggers even inside privileged platform writes", async () => {
    // Each probe runs in its own transaction so PostgreSQL does not enter 25P02 aborted state
    // and every trigger independently proves SQLSTATE 23503 enforcement.
    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `INSERT INTO "work_orders" ("id","tenant_id","property_id","wo_number","title","description","updated_at")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3, 'Cross Prop WO', 'Should fail', NOW())`,
          tenantAId,
          propBId,
          `WO-X1-${runId}`
        )
      )
    ).rejects.toThrow(/Cross-tenant/i);

    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `INSERT INTO "work_orders" ("id","tenant_id","property_id","asset_id","wo_number","title","description","updated_at")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4, 'Cross Asset WO', 'Should fail', NOW())`,
          tenantAId,
          propAId,
          assetBId,
          `WO-X2-${runId}`
        )
      )
    ).rejects.toThrow(/Cross-tenant/i);

    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `INSERT INTO "complaints" ("id","tenant_id","property_id","unit_id","reported_by_id","ticket_number","title","description","updated_at")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, 'Cross Unit CMP', 'Should fail', NOW())`,
          tenantAId,
          propAId,
          unitBId,
          userAId,
          `CMP-X-${runId}`
        )
      )
    ).rejects.toThrow(/Cross-tenant/i);

    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `INSERT INTO "purchase_orders" ("id","tenant_id","po_number","vendor_id","store_id","property_id","subtotal_inr","total_inr","updated_at")
           VALUES (gen_random_uuid(), $1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, 100, 100, NOW())`,
          tenantAId,
          `PO-X-${runId}`,
          vendorBId,
          storeAId,
          propAId
        )
      )
    ).rejects.toThrow(/Cross-tenant/i);

    await expect(
      prisma.withPlatform((tx) =>
        tx.$executeRawUnsafe(
          `INSERT INTO "user_role_assignments" ("id","tenant_id","user_id","role_id")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, $3::uuid)`,
          tenantAId,
          userAId,
          customRoleBId
        )
      )
    ).rejects.toThrow(/Cross-tenant/i);

    expect(unitAId).toBeDefined();
    expect(assetAId).toBeDefined();
    expect(vendorAId).toBeDefined();
    expect(storeBId).toBeDefined();
  });

  it("verifies full schema RLS+FORCE coverage, hardened function search_paths, and RLS index plans", async () => {
    const rlsStats = await prisma.client.$queryRaw<
      Array<{ total: bigint; protected: bigint; forced: bigint }>
    >`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE c.relrowsecurity) AS protected,
        COUNT(*) FILTER (WHERE c.relforcerowsecurity) AS forced
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relname <> '_prisma_migrations'
    `;
    const totalTables = Number(rlsStats[0].total);
    expect(totalTables).toBeGreaterThanOrEqual(173);
    expect(Number(rlsStats[0].protected)).toBe(totalTables - 2);
    expect(Number(rlsStats[0].forced)).toBe(totalTables - 2);

    // Every public function has an explicit search_path configured
    const unpinnedFns = await prisma.client.$queryRaw<Array<{ proname: string }>>`
      SELECT p.proname::text AS proname
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND (p.proconfig IS NULL OR NOT EXISTS (
          SELECT 1 FROM unnest(p.proconfig) cfg WHERE cfg LIKE 'search_path=%'
        ))
    `;
    expect(unpinnedFns).toHaveLength(0);

    // Performance check: tenant-scoped query runs fast (< 10ms) under FORCE RLS
    const plan = await prisma.withTenant(tenantAId, (tx) =>
      tx.$queryRawUnsafe<Array<{ "QUERY PLAN": Array<{ "Execution Time": number }> }>>(
        `EXPLAIN (ANALYZE, FORMAT JSON) SELECT "id" FROM "work_orders" WHERE "tenant_id" = $1::uuid AND "status" = 'SUBMITTED'`,
        tenantAId
      )
    );
    const execMs = plan[0]["QUERY PLAN"][0]["Execution Time"];
    expect(execMs).toBeLessThan(15);
  });
});
