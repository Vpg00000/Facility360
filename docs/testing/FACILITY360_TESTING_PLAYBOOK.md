# FACILITY360 — Testing Playbook & Building Directory

**Product:** FACILITY360 (*One Platform. Every Property. Complete Facility Management.*)  
**Local Demo Credentials File (Gitignored):** `.local/FACILITY360_DEMO_CREDENTIALS.md` *(never committed)*

### Running & Rotating Opt-In Demo Seed (`non-production` only)
```bash
pnpm --filter @facility360/database db:seed
FACILITY360_ENABLE_DEMO_SEED=true pnpm --filter @facility360/database db:seed:demo
pnpm --filter @facility360/database db:verify-demo
# Rotate all .test demo passwords:
FACILITY360_ENABLE_DEMO_SEED=true FACILITY360_DEMO_ROTATE=true pnpm --filter @facility360/database db:seed:demo
```

### Provisioned `.test` Demo Accounts (28 Accounts)
- **Platform:** `platform.superadmin@facility360.test` (`PLATFORM_SUPER_ADMIN`, `PLATFORM`)
- **UVG Org:** `owner@uvg.test` (`ORG_OWNER`), `finance.manager@uvg.test` (`ORG_FINANCE_MANAGER`), `procurement.manager@uvg.test` (`ORG_PROCUREMENT_MANAGER`)
- **Apex Business Park:** `property.manager.apex@uvg.test`, `office.admin.apex@uvg.test`, `office.employee.apex@uvg.test`, `supervisor.tower.a@uvg.test`, `supervisor.tower.b@uvg.test`, `technician.tower.a@uvg.test`, `technician.services.c@uvg.test`, `housekeeping.tower.a@uvg.test`, `housekeeping.tower.b@uvg.test`
- **Emerald Greens:** `society.admin@uvg.test`, `guard.gate1@uvg.test`, `guard.gate2@uvg.test`, `security.supervisor@uvg.test`, `resident.a101@uvg.test`, `family.a101@uvg.test`, `tenant.b203@uvg.test`, `resident.c301@uvg.test`
- **UVG Warehouse:** `warehouse.manager@uvg.test`, `warehouse.supervisor@uvg.test`, `storekeeper@uvg.test`
- **Horizon Tenant 2:** `owner@horizon.test`, `manager@horizon.test`, `supervisor.north@horizon.test`, `technician.south@horizon.test`

---

## 1. Complete Building Directory

| Organisation | Property (Code) | Building Name | Building Code | Floors | Units | Assigned Test Accounts | Main Features to Test |
|---|---|---|---|---|---|---|---|
| **UVG** | Apex Tech Business Park (`UVG-APEX-BLR`) | Corporate Tower A | `APEX-TOWER-A` | 5 | 20 (`A-101`..`A-504`) | `supervisor-tower-a@uvg.example`, `tech-tower-a@uvg.example`, `hk-tower-a@uvg.example`, `officeadmin@uvg.example`, `employee@uvg.example` | Office suites, HRMS, attendance, leave, finance/HR depts, Tower A WOs & HK |
| **UVG** | Apex Tech Business Park (`UVG-APEX-BLR`) | Operations Tower B | `APEX-TOWER-B` | 4 | 8 (`B-101`..`B-402`) | `supervisor-tower-b@uvg.example`, `hk-tower-b@uvg.example` | Helpdesk, SLA, escalations, control room, Tower B HK |
| **UVG** | Apex Tech Business Park (`UVG-APEX-BLR`) | Central Services Block | `APEX-SERVICES-C` | 2 | 4 (`C-101`..`C-202`) | `tech-services-c@uvg.example` | DG set, hydro pump, asset QR, PM schedules, workshop/stores |
| **UVG** | Emerald Greens Co-op (`UVG-EMERALD-MUM`) | Emerald Block A | `EMERALD-A` | 6 | 24 (`A-101`..`A-604`) | `resident-a101@uvg.example`, `family-a101@uvg.example`, `societyadmin@uvg.example` | Owner household (`A-101`), family restrictions, complaints, visitors |
| **UVG** | Emerald Greens Co-op (`UVG-EMERALD-MUM`) | Emerald Block B | `EMERALD-B` | 6 | 24 (`B-101`..`B-604`) | `resident-b203@uvg.example`, `guard-gate1@uvg.example`, `guard-gate2@uvg.example` | Tenant household (`B-203`), Gate 1 & Gate 2 visitors, deliveries, vehicles |
| **UVG** | Emerald Greens Co-op (`UVG-EMERALD-MUM`) | Emerald Block C | `EMERALD-C` | 6 | 24 (`C-101`..`C-604`) | `resident-c301@uvg.example`, `sec-supervisor@uvg.example` | Independent owner (`C-301`), amenity bookings, notices, security ops |
| **UVG** | UVG Logistics & Warehouse (`UVG-WH-CAMPUS`) | Main Warehouse A | `UVG-WH-A` | 2 | 4 (`WH-A-101`..`202`) | `wh-manager@uvg.example`, `storekeeper@uvg.example` | Warehouse `WH-APEX-MAIN`, store `WH-STORE-A`, stock balances, MHE assets |
| **UVG** | UVG Logistics & Warehouse (`UVG-WH-CAMPUS`) | Engineering & Dispatch Block B | `UVG-WH-B` | 2 | 4 (`WH-B-101`..`202`) | `wh-supervisor@uvg.example` | Dispatch coordination, workshop, WOs, asset maintenance |
| **Horizon** | Horizon Corporate Campus (`HRZ-CORP-PUN`) | Horizon North Tower | `HORIZON-NORTH` | 3 | 6 (`HN-101`..`HN-302`) | `owner@horizon.example`, `pm@horizon.example` | Tenant 2 isolation, Horizon-only assets (`AST-HRZ-N-01`) & offices |
| **Horizon** | Horizon Corporate Campus (`HRZ-CORP-PUN`) | Horizon South Tower | `HORIZON-SOUTH` | 3 | 6 (`HS-101`..`HS-302`) | `owner@horizon.example`, `pm@horizon.example` | Tenant 2 operational/office spaces |

*(Note: Baseline `TOWER-A` in Apex and `WING-A` in Emerald remain preserved for backward compatibility with existing Phase 01–21 E2E suites.)*

---

## 2. Building-Specific Test Journeys

1. **Cross-Tenant Isolation:** Log in as `owner@horizon.example` and verify `UVG` properties/assets/work orders are completely inaccessible (`403`).
2. **Cross-Property Isolation:** Log in as `wh-manager@uvg.example` (`FACILITY_MANAGER` scoped to `UVG-WH-CAMPUS`) and verify `GET /api/v1/properties` returns only `UVG-WH-CAMPUS`, never `UVG-APEX-BLR` or `UVG-EMERALD-MUM`.
3. **Residential Unit Isolation:** Log in as `resident-a101@uvg.example` and verify `resident-b203@uvg.example` complaints (`CMP-EMR-004`) are excluded; log in as `family-a101@uvg.example` and verify finance/admin routes return `403`.
4. **Gate & Guard Operations:** Log in as `guard-gate1@uvg.example` / `guard-gate2@uvg.example` to verify visitor passes (`QR-VIS-EMR-001`..`010`), deliveries (`TRK-EMR-DEL-1`..`6`), and vehicles (`MH02F3601`..`6`) at `EMERALD-GATE-1` and `EMERALD-GATE-2`.
