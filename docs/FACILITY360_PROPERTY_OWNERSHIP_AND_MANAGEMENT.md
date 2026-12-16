# FACILITY360 — Property Ownership and Management Architecture

**Version:** 1.0  
**Date:** 2026-12-15  
**Status:** Implemented (Backend & Database)

---

## 1. Core Principle

**The organisation using FACILITY360 is not necessarily the legal owner of the property.**

Three distinct roles can exist simultaneously:
| Role | Description | Example |
|---|---|---|
| **Legal Owner** | Holds title deed | Apex Realty Holdings Pvt. Ltd. |
| **Management Org** | Property management company | GreenSpace Property Mgmt |
| **Facility Operator** | IFM service provider (day-to-day ops) | Universal Venguard Group (UVG) |

A single property can have all three roles active at once, each with different contractual relationships.

---

## 2. Database Model: PropertyOwnershipHistory

```sql
CREATE TABLE property_ownership_history (
    id                  UUID PRIMARY KEY,
    tenant_id           UUID NOT NULL REFERENCES organisations(id),
    property_id         UUID NOT NULL REFERENCES properties(id),
    party_role          OwnershipPartyRole NOT NULL,  -- enum
    party_name          VARCHAR(160) NOT NULL,
    client_id           UUID REFERENCES clients(id),  -- optional link to Client model
    contract_reference  VARCHAR(80),                  -- MSA, IFM contract, lease
    effective_from      TIMESTAMP NOT NULL,
    effective_to        TIMESTAMP,                    -- NULL = ongoing
    is_current          BOOLEAN DEFAULT true,
    notes               TEXT,
    created_by          UUID,
    created_at          TIMESTAMP DEFAULT NOW()
);
```

### OwnershipPartyRole Enum
| Value | Description | Typical Contract |
|---|---|---|
| LEGAL_OWNER | Title holder | Sale deed, title document |
| MANAGEMENT_ORG | Property management company | PMA (Property Management Agreement) |
| FACILITY_OPERATOR | IFM service provider | IFM Contract / MSA |
| CLIENT_ENTITY | Client organisation (for IFM) | Client MSA |
| TENANT_ORG | Occupying tenant organisation | Lease agreement |

---

## 3. Temporal History

- **Multiple concurrent roles:** A property can have LEGAL_OWNER + MANAGEMENT_ORG + FACILITY_OPERATOR all `is_current = true`
- **History preserved:** When a role changes, previous record gets `effective_to` = change date, `is_current = false`, new record created
- **Contract reference:** Links to external contract document (stored in Document module)
- **Client linkage:** `client_id` FK to `Client` model for CLIENT_ENTITY role

---

## 4. Client Model Integration

Existing `Client` model represents **external client organisations** (for IFM companies like UVG):

```sql
Client { id, tenant_id, name, gstin, contact_name, contact_email, contact_phone, created_by, created_at, updated_at, deleted_at }
```

Relationship:
- Property can have `client_id` (FK) for the primary client
- `PropertyOwnershipHistory.client_id` links ownership records to Client
- IFM company (tenant) manages multiple Client properties

---

## 5. Management vs Ownership Reporting

### Property List Filters
| Filter | Description | Implementation |
|---|---|---|
| Owned Properties | Tenant is LEGAL_OWNER | `ownership_history.party_role = LEGAL_OWNER AND is_current = true` |
| Managed Properties | Tenant is MANAGEMENT_ORG | `party_role = MANAGEMENT_ORG AND is_current = true` |
| Operated Properties | Tenant is FACILITY_OPERATOR | `party_role = FACILITY_OPERATOR AND is_current = true` |
| Client Properties | Tenant has CLIENT_ENTITY | `party_role = CLIENT_ENTITY AND is_current = true` |
| Contract-Managed | Has active IFM contract | `party_role = FACILITY_OPERATOR` with contract_reference |

### Dashboard KPIs (per role)
| Role | KPIs |
|---|---|
| **Legal Owner** | Asset value, rental yield, capital appreciation, tax liability |
| **Management Org** | Occupancy rate, maintenance cost, vendor performance, compliance |
| **Facility Operator** | SLA compliance, workforce utilisation, work order closure rate, client satisfaction |

---

## 6. API Surface

### Ownership History (via PropertyUniversalService)
```typescript
// Not yet exposed as separate endpoints - embedded in property onboarding/activation
// Future endpoints planned:
GET    /properties/:propertyId/ownership
POST   /properties/:propertyId/ownership           // Add new role record
PATCH  /properties/:propertyId/ownership/:id       // Update (end date, notes)
GET    /properties/:propertyId/ownership/current   // Current active roles
```

### Client Management (Existing)
```
GET    /properties/clients
POST   /properties/clients
```

---

## 7. Onboarding Integration

When creating a property via onboarding draft activation (`POST /properties/universal/onboarding/drafts` with `activate=true`):

1. Creates Property record
2. Creates/updates Portfolio assignment
3. Creates StructureNodes + Spaces from template
4. **Creates OwnershipHistory records** from draft payload:
   - LEGAL_OWNER (from `owner_name` or `client_id`)
   - MANAGEMENT_ORG (current tenant, if managing)
   - FACILITY_OPERATOR (current tenant, if operating)
   - CLIENT_ENTITY (if `client_id` provided)

---

## 8. UVG Example (IFM Service Provider)

```
Tenant: UVG (Facility360 organisation)
    │
    ├─ Portfolio: "West & South India IFM Portfolio"
    │
    ├─ Property: "ABC Residency" (client property)
    │   └─ OwnershipHistory:
    │       ├─ LEGAL_OWNER: "Apex Realty Holdings Pvt. Ltd." (client_id: Apex)
    │       ├─ FACILITY_OPERATOR: "Universal Venguard Group (UVG)" (contract: IFM-ABC)
    │       └─ MANAGEMENT_ORG: "GreenSpace Property Mgmt" (contract: PMA-ABC)
    │
    ├─ Property: "Green Valley Apartments" (client property)
    │   └─ OwnershipHistory:
    │       ├─ LEGAL_OWNER: "Valley Developers Ltd." (client_id: Valley)
    │       └─ FACILITY_OPERATOR: "Universal Venguard Group (UVG)" (contract: IFM-GVA)
    │
    └─ Property: "UVG Corporate Office" (owned property)
        └─ OwnershipHistory:
            ├─ LEGAL_OWNER: "Universal Venguard Group (UVG)"
            └─ MANAGEMENT_ORG: "Universal Venguard Group (UVG)"
```

**Key Points:**
- UVG tenant manages properties owned by **other legal entities**
- `Client` records represent those entities (Apex Realty, Valley Developers)
- OwnershipHistory tracks UVG's role as FACILITY_OPERATOR
- Reporting correctly distinguishes owned vs managed vs operated

---

## 9. Cross-Tenant Security

### RLS + Triggers
- `property_ownership_history` has strict tenant isolation RLS
- Trigger `trg_f360_property_ownership_integrity` prevents:
  - Cross-tenant property reference
  - Cross-tenant client reference

### API Authorization
- `PROPERTY_READ` required to view ownership history
- `PROPERTY_STRUCTURE_MANAGE` required to modify
- Platform Super Admin can view all (via `rls_bypass`)

---

## 10. Reporting Requirements

### For Legal Owners (Client Portal)
- Property portfolio value
- Rental income vs expenses
- Capital expenditure tracking
- Compliance certificates status

### For Management Orgs
- Occupancy trends
- Maintenance cost per unit
- Vendor SLA performance
- Lease expiry calendar

### For Facility Operators (IFM)
- Work order volume by property/type
- Workforce utilisation by site
- Client billing vs cost (site profitability)
- SLA breach analysis
- Asset downtime by property

### For Platform (Super Admin)
- Tenant property counts by role
- IFM contract coverage
- Cross-tenant ownership conflicts (should not exist)

---

## 11. Future Enhancements (Not Yet Implemented)

| Feature | Description |
|---|---|
| Ownership transfer workflow | Multi-step approval for LEGAL_OWNER change |
| Contract expiry alerts | Notify 90/60/30 days before contract_reference end date |
| Multi-party ownership | Percentage splits for joint ownership |
| Beneficial owner tracking | UBO (Ultimate Beneficial Owner) for compliance |
| Automated billing from contracts | Generate invoices from IFM contract terms |
| Lease management integration | Link TENANT_ORG to Lease module (Prompt 07) |

---

## 12. Frontend Integration (Pending)

### Required Components
| Component | Purpose |
|---|---|
| `OwnershipTimeline` | Visual timeline of role changes |
| `RoleAssignmentDialog` | Add/edit ownership roles |
| `ClientSelector` | Link to existing Client or create new |
| `ContractReferenceInput` | Link to Document module |
| `OwnershipDashboard` | Role-filtered KPIs |

### Data Flow
```
GET /properties/:propertyId/ownership
    → Transform to timeline (effective_from → effective_to)
    → OwnershipTimeline (click role → show details)
    → RoleAssignmentDialog (POST new record)
```

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*