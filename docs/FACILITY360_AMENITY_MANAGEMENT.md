# FACILITY360 — Amenity Management

- **Operational Status (`Amenity.operationalStatus`):** `ACTIVE | UNDER_MAINTENANCE | TEMPORARILY_CLOSED | INACTIVE` via `PATCH /amenities/:id/status`.
- **Maintenance Closure:** Bookings are rejected (`400 AMENITY_UNAVAILABLE`) whenever `operationalStatus !== "ACTIVE"`.
