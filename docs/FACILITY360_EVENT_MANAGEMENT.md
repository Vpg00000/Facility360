# FACILITY360 — Event Management

- **Model:** `CommunityEvent` (`DRAFT | PENDING_APPROVAL | APPROVED | PUBLISHED | COMPLETED | CANCELLED | REJECTED`).
- **UI:** `CommunityManager.tsx` uses inline modal confirmation for rejections/cancellations (zero `window.prompt()`).
- **QR Check-In:** `POST /community/events/check-in/:qrToken` validates active registration and prevents duplicate check-ins.
