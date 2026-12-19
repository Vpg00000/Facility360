# FACILITY360 — Industrial Facility Operations

- **Scope Boundary:** Manages facility infrastructure, utilities, critical assets, and Permit-to-Work (PTW) recordkeeping — not a manufacturing execution system (MES) or SCADA controller.
- **Permit-to-Work (`work_permits`):** `ELECTRICAL | HOT_WORK | HEIGHT | CONFINED_SPACE | ISOLATION` with `PTW-YYYY-NNNNNN` numbering and segregation of duties (`requestedById !== approvedById`).
