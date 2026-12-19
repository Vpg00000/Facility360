# FACILITY360 — Enterprise Facility Architecture

- **Unified Operations Layer:** Extends Phase 02 (`Client`, `ServiceContract`), Phase 06 (`Property`), Phase 09/10 (`Ticket`, `WorkOrder`), Phase 12 (`Workforce`, `Housekeeping`), and Phase 13/14 (`Procurement`, `Finance`).
- **Modular Services:** `IfmOperationsService` & `IndustryOperationsService` under `apps/api/src/modules/enterprise/`.
- **Control Room:** `GET /enterprise/control-room` aggregates real persisted site, contract, work-order, permit, environmental alert, and hospitality hold counts with `lastUpdatedAt`.
