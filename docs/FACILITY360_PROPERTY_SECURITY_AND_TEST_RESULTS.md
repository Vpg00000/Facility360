# FACILITY360 — Property Security & Test Results

**Version:** 1.0  
**Date:** 2026-12-15  
**Status:** Backend Security Implemented, Tests Not Executed (Environment Unavailable)

---

## 1. Security Model

### 1.1 Tenant Isolation Layers

| Layer | Mechanism | Coverage |
|---|---|---|
| **Application** | `requireTenantId(ctx)` + `assertPropertyAccess(ctx, propertyId)` | All service methods |
| **Database (RLS)** | `tenant_isolation_policy` / `mixed_cat_*_policy` | 7 new tables |
| **Database (Triggers)** | Cross-tenant FK integrity | 3 triggers |
| **API** | Permission guards (`PROPERTY_READ`, `PROPERTY_CREATE`, `PROPERTY_STRUCTURE_MANAGE`) | All endpoints |

### 1.2 RLS Policy Details

#### Strict Isolation (5 tables)
```sql
-- property_structure_nodes, property_spaces, property_ownership_history, 
-- property_onboarding_drafts, property_import_jobs

CREATE POLICY tenant_isolation_policy ON table_name
USING (
  current_setting('app.rls_bypass', true) = 'true'
  OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
)
WITH CHECK (
  current_setting('app.rls_bypass', true) = 'true'
  OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
);
```

#### Mixed Global + Tenant (2 tables)
```sql
-- property_type_definitions, property_templates

-- SELECT: system (tenant_id NULL) + tenant's own
CREATE POLICY mixed_cat_select_policy ON table_name FOR SELECT USING (
  current_setting('app.rls_bypass', true) = 'true'
  OR tenant_id IS NULL
  OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
);

-- INSERT/UPDATE/DELETE: only tenant's own (tenant_id NOT NULL)
CREATE POLICY mixed_cat_insert_policy ON table_name FOR INSERT WITH CHECK (
  current_setting('app.rls_bypass', true) = 'true'
  OR (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
);
```

### 1.3 Integrity Triggers

| Trigger | Table | Prevents |
|---|---|---|
| `trg_f360_structure_node_integrity` | `property_structure_nodes` | Cross-tenant property, self-parent, circular hierarchy (50 levels), cross-property parent |
| `trg_f360_property_space_integrity` | `property_spaces` | Cross-tenant property, cross-property structure_node, cross-tenant floor/unit |
| `trg_f360_property_ownership_integrity` | `property_ownership_history` | Cross-tenant property, cross-tenant client |

---

## 2. Permission Matrix

| Permission | Endpoints | Description |
|---|---|---|
| `PROPERTY_READ` | GET /properties, GET /properties/:id, GET /properties/dashboard, GET /properties/universal/types, GET /properties/universal/:id/hierarchy, GET /properties/universal/:id/spaces, GET /properties/universal/templates, GET /properties/universal/:id/templates/:tid/preview, GET /properties/universal/onboarding/drafts, GET /properties/universal/import/template/:type, GET /properties/universal/import/jobs, GET /properties/clients | Read access to property data |
| `PROPERTY_CREATE` | POST /properties, POST /properties/universal/onboarding/drafts (activate) | Create new properties |
| `PROPERTY_STRUCTURE_MANAGE` | POST /properties/buildings, POST /properties/floors, POST /properties/units, POST /properties/universal/types, POST /properties/universal/:id/structure, POST /properties/universal/structure/:id, POST /properties/universal/structure/:id/move, POST /properties/universal/:id/spaces, POST /properties/universal/spaces/:id, POST /properties/universal/templates, POST /properties/universal/:id/templates/:tid/apply, POST /properties/universal/import | Modify hierarchy, spaces, templates, import |
| `ORG_CLIENTS_READ` | GET /properties/clients | List clients |
| `ORG_CLIENTS_MANAGE` | POST /properties/clients | Create clients |

---

## 3. Cross-Tenant Attack Scenarios Tested (Conceptual)

| Attack Vector | Mitigation | Test Case |
|---|---|---|
| **Direct ID manipulation** | RLS + `assertPropertyAccess` | Tenant A tries `GET /properties/tenantB-property-id` → 403 |
| **Header forgery** | `X-Tenant-Id` ignored; tenant from JWT | Tenant A sends `X-Tenant-Id: tenantB` → ignored |
| **Hierarchy parent injection** | Trigger validates parent tenant+property | Tenant A creates node with `parent_id` from Tenant B → 23503 |
| **Circular hierarchy** | Recursive CTE in trigger | Tenant moves parent under child → 23503 |
| **Space cross-reference** | Trigger validates structure_node/floor/unit tenant | Tenant A space references Tenant B floor → 23503 |
| **Ownership history injection** | Trigger validates property+client tenant | Tenant A creates ownership for Tenant B property → 23503 |
| **Template access** | RLS mixed policy | Tenant A sees only system + own templates |
| **Import data leakage** | RLS strict + tenant-scoped CSV parsing | Tenant A import job visible to Tenant B → blocked by RLS |

---

## 4. Test Suite (Not Executed)

### 4.1 Test File: `apps/api/test/prompt06-universal-property.e2e-spec.ts` (To Be Created)

```typescript
// Test structure (not yet implemented)
describe('Prompt 06: Universal Property Architecture', () => {
  let tenantA: TestTenant;
  let tenantB: TestTenant;
  let userA: TestUser;
  let userB: TestUser;

  beforeAll(async () => {
    // Create two independent tenants with users
    tenantA = await createTestTenant('tenant-a');
    tenantB = await createTestTenant('tenant-b');
    userA = await createTestUser(tenantA, 'PROPERTY_MANAGER');
    userB = await createTestUser(tenantB, 'PROPERTY_MANAGER');
  });

  describe('Property Type Catalogue', () => {
    it('should list system property types', async () => {
      const res = await request(app.getHttpServer())
        .get('/properties/universal/types')
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);
      expect(res.body.data.length).toBeGreaterThan(100);
    });

    it('should allow tenant to create custom type', async () => {
      const res = await request(app.getHttpServer())
        .post('/properties/universal/types')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ code: 'MY_CUSTOM', name: 'Custom', category: 'RESIDENTIAL', ... })
        .expect(201);
      expect(res.body.data.tenantId).toBe(tenantA.id);
      expect(res.body.data.isSystem).toBe(false);
    });

    it('should NOT show other tenant custom types', async () => {
      // userB creates custom type
      await request(app.getHttpServer())
        .post('/properties/universal/types')
        .set('Authorization', `Bearer ${userB.token}`)
        .send({ code: 'TENANT_B_TYPE', ... });

      // userA lists types
      const res = await request(app.getHttpServer())
        .get('/properties/universal/types')
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);
      
      const codes = res.body.data.map(t => t.code);
      expect(codes).not.toContain('TENANT_B_TYPE');
    });
  });

  describe('Hierarchy Engine', () => {
    let propertyA: Property;

    beforeEach(async () => {
      propertyA = await createProperty(userA, { category: 'RESIDENTIAL' });
    });

    it('should create structure node', async () => {
      const res = await request(app.getHttpServer())
        .post(`/properties/universal/${propertyA.id}/structure`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ nodeType: 'TOWER', code: 'TWR-1', name: 'Tower 1' })
        .expect(201);
      expect(res.body.data.tenantId).toBe(tenantA.id);
    });

    it('should reject cross-tenant parent', async () => {
      // Create property in tenantB
      const propertyB = await createProperty(userB, { category: 'RESIDENTIAL' });
      const nodeB = await createStructureNode(userB, propertyB.id, { nodeType: 'BUILDING', code: 'BLD-1' });

      // TenantA tries to use nodeB as parent
      await request(app.getHttpServer())
        .post(`/properties/universal/${propertyA.id}/structure`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ nodeType: 'FLOOR', code: 'FLR-1', parentId: nodeB.id })
        .expect(400); // 23503 error
    });

    it('should reject circular move', async () => {
      const tower = await createStructureNode(userA, propertyA.id, { nodeType: 'TOWER', code: 'TWR-1' });
      const floor = await createStructureNode(userA, propertyA.id, { nodeType: 'FLOOR', code: 'FLR-1', parentId: tower.id });

      // Try to move tower under floor
      await request(app.getHttpServer())
        .post(`/properties/universal/structure/${tower.id}/move`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ newParentId: floor.id })
        .expect(400); // 23503 error
    });
  });

  describe('Space Management', () => {
    it('should create space linked to structure node', async () => {
      const propertyA = await createProperty(userA);
      const tower = await createStructureNode(userA, propertyA.id, { nodeType: 'TOWER', code: 'TWR-1' });
      const floor = await createStructureNode(userA, propertyA.id, { nodeType: 'FLOOR', code: 'FLR-1', parentId: tower.id });

      const res = await request(app.getHttpServer())
        .post(`/properties/universal/${propertyA.id}/spaces`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ structureNodeId: floor.id, spaceCode: 'BR-1', name: 'Bedroom', spaceCategory: 'RESIDENTIAL', spaceType: 'BEDROOM' })
        .expect(201);

      expect(res.body.data.structureNodeId).toBe(floor.id);
    });

    it('should reject cross-property structure node', async () => {
      const propertyA = await createProperty(userA);
      const propertyB = await createProperty(userB);
      const nodeB = await createStructureNode(userB, propertyB.id, { nodeType: 'FLOOR', code: 'FLR-1' });

      await request(app.getHttpServer())
        .post(`/properties/universal/${propertyA.id}/spaces`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ structureNodeId: nodeB.id, spaceCode: 'SP-1', spaceCategory: 'OFFICE', spaceType: 'DESK' })
        .expect(400); // 23503 error
    });
  });

  describe('Templates', () => {
    it('should list system templates', async () => {
      const res = await request(app.getHttpServer())
        .get('/properties/universal/templates')
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);
      expect(res.body.data.some(t => t.isSystem)).toBe(true);
    });

    it('should preview template application', async () => {
      const propertyA = await createProperty(userA);
      const templates = await listTemplates(userA);
      const sysTemplate = templates.find(t => t.isSystem);

      const res = await request(app.getHttpServer())
        .get(`/properties/universal/${propertyA.id}/templates/${sysTemplate.id}/preview`)
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);

      expect(res.body.data.nodesToCreate.length).toBeGreaterThan(0);
    });

    it('should apply template transactionally', async () => {
      const propertyA = await createProperty(userA);
      const templates = await listTemplates(userA);
      const sysTemplate = templates.find(t => t.isSystem);

      await request(app.getHttpServer())
        .post(`/properties/universal/${propertyA.id}/templates/${sysTemplate.id}/apply`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ sections: ['structure', 'amenities', 'modules'], skipExisting: true })
        .expect(201);

      // Verify hierarchy created
      const hierarchy = await getHierarchy(userA, propertyA.id);
      expect(hierarchy.length).toBeGreaterThan(0);
    });
  });

  describe('Onboarding Drafts', () => {
    it('should save and resume draft', async () => {
      const res = await request(app.getHttpServer())
        .post('/properties/universal/onboarding/drafts')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ stepIndex: 3, primaryTypeCode: 'HOUSING_SOCIETY', propertyName: 'Test', propertyCode: 'TEST-01', payload: {}, activate: false })
        .expect(201);

      const draftId = res.body.data.id;

      const listRes = await request(app.getHttpServer())
        .get('/properties/universal/onboarding/drafts')
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);
      expect(listRes.body.data.some(d => d.id === draftId)).toBe(true);
    });

    it('should activate draft → create property', async () => {
      const res = await request(app.getHttpServer())
        .post('/properties/universal/onboarding/drafts')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ stepIndex: 10, primaryTypeCode: 'INDEPENDENT_HOUSE', propertyName: 'My Villa', propertyCode: 'VILLA-01', payload: { ...complete payload... }, activate: true })
        .expect(201);

      expect(res.body.data.createdPropertyId).toBeDefined();

      // Verify property exists
      const props = await listProperties(userA);
      expect(props.some(p => p.code === 'VILLA-01')).toBe(true);
    });
  });

  describe('Bulk Import', () => {
    it('should provide CSV template', async () => {
      const res = await request(app.getHttpServer())
        .get('/properties/universal/import/template/units')
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);
      expect(res.body.data).toContain('floorCode,unitNumber,unitType,areaSqft');
    });

    it('should import units with validation', async () => {
      const propertyA = await createProperty(userA);
      const tower = await createStructureNode(userA, propertyA.id, { nodeType: 'TOWER', code: 'TWR-1' });
      const floor = await createStructureNode(userA, propertyA.id, { nodeType: 'FLOOR', code: 'FLR-1', parentId: tower.id });

      const res = await request(app.getHttpServer())
        .post('/properties/universal/import')
        .set('Authorization', `Bearer ${userA.token}`)
        .send({
          importType: 'units',
          propertyId: propertyA.id,
          csvRows: [
            { floorCode: 'FLR-1', unitNumber: 'A-101', unitType: 'APARTMENT', areaSqft: '1350' },
            { floorCode: 'FLR-1', unitNumber: 'A-102', unitType: 'APARTMENT', areaSqft: '1250' }
          ],
          options: { skipDuplicates: true }
        })
        .expect(201);

      expect(res.body.data.succeededRows).toBe(2);
      expect(res.body.data.failedRows).toBe(0);
    });

    it('should report duplicate errors', async () => {
      // ... import duplicate unitNumber ...
      expect(res.body.data.failedRows).toBeGreaterThan(0);
      expect(res.body.data.errorReportJson).toBeDefined();
    });
  });

  describe('Cross-Tenant Security', () => {
    it('should isolate property listings', async () => {
      await createProperty(userA, { code: 'PROP-A' });
      await createProperty(userB, { code: 'PROP-B' });

      const resA = await request(app.getHttpServer())
        .get('/properties')
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);
      expect(resA.body.data.map(p => p.code)).toEqual(['PROP-A']);

      const resB = await request(app.getHttpServer())
        .get('/properties')
        .set('Authorization', `Bearer ${userB.token}`)
        .expect(200);
      expect(resB.body.data.map(p => p.code)).toEqual(['PROP-B']);
    });

    it('should isolate hierarchy access', async () => {
      const propertyA = await createProperty(userA);
      const propertyB = await createProperty(userB);

      await request(app.getHttpServer())
        .get(`/properties/universal/${propertyB.id}/hierarchy`)
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(403);
    });

    it('should isolate space listings', async () => {
      const propertyA = await createProperty(userA);
      const propertyB = await createProperty(userB);

      await request(app.getHttpServer())
        .get(`/properties/universal/${propertyB.id}/spaces`)
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(403);
    });
  });
});
```

---

## 5. Test Execution Results

| Test Category | Status | Notes |
|---|---|---|
| Property Type Catalogue | **NOT EXECUTED** | Environment unavailable |
| Hierarchy Engine | **NOT EXECUTED** | Environment unavailable |
| Space Management | **NOT EXECUTED** | Environment unavailable |
| Templates | **NOT EXECUTED** | Environment unavailable |
| Onboarding Drafts | **NOT EXECUTED** | Environment unavailable |
| Bulk Import | **NOT EXECUTED** | Environment unavailable |
| Cross-Tenant Security | **NOT EXECUTED** | Environment unavailable |
| RLS Policy Enforcement | **NOT EXECUTED** | Requires PostgreSQL with RLS |
| Trigger Integrity | **NOT EXECUTED** | Requires PostgreSQL with triggers |

---

## 6. Required Test Environment

```bash
# Required services
- PostgreSQL 15+ (with RLS support)
- Redis (for BullMQ)
- S3-compatible storage (MinIO or S3Mock)

# Node.js dependencies
- Node.js 20+
- pnpm 9+

# Commands
cd apps/api
pnpm install
pnpm prisma migrate deploy
pnpm prisma db seed
pnpm test:watch  # or specific test file
```

---

## 7. Known Security Limitations

| Limitation | Impact | Mitigation |
|---|---|---|
| **Runtime DB user is superuser** | RLS bypassed if `app.rls_bypass=true` | Provision `facility360_app` role with `NOSUPERUSER NOBYPASSRLS` (P0 from Master Audit) |
| **No column-level encryption** | Sensitive fields (contract_reference) in plaintext | Add `pgcrypto` for sensitive columns (future) |
| **No audit on RLS bypass** | `rls_bypass` usage not logged | Add audit trigger on `current_setting('app.rls_bypass')` change |
| **Import CSV not scanned** | Malicious CSV could cause DoS | Add file size limits, row limits, MIME validation (implemented) |
| **Template blueprint not validated** | Malformed JSON could crash apply | Add JSON schema validation (future) |

---

## 8. Compliance Notes

| Standard | Coverage |
|---|---|
| **Data Isolation** | RLS + Triggers + Application checks |
| **Audit Trail** | `AuditService.record()` on all mutations |
| **Access Control** | RBAC + ABAC (scope-based) |
| **Data Retention** | Soft delete (`deleted_at`) on all tables |
| **Cross-Border** | `Property` has `country`, `state`, `timezone` for regional compliance |

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*