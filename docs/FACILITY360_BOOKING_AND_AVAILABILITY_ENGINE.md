# FACILITY360 — Booking & Availability Engine

- **Concurrency Control (`AmenitiesService.bookSlot`):** Uses `SELECT id FROM amenities ... FOR UPDATE` inside a tenant-scoped transaction to prevent overlapping double-bookings.
- **Approval & QR Check-In:** Supports `POST /amenities/bookings/:id/approve` and `POST /amenities/bookings/check-in/:qrToken` with duplicate check-in protection and pending-payment guard.
