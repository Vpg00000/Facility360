# FACILITY360 — Workplace Management

- **Existing Module Reused:** `WorkplaceModule` (`apps/api/src/modules/workplace/`) provides `/workplace/workstations`, `/workstations/book`, `/meeting-rooms`, `/meeting-rooms/book`, `/parking`, `/parking/reserve`, `/requests`, and `/analytics`.
- **Overlap & Capacity Guards:** Concurrency-safe workstation, meeting-room, and parking reservations.
