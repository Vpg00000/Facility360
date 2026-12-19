# FACILITY360 — Event Registration & Capacity

- **Concurrency Control:** Transaction-safe capacity enforcement (`maxCapacity`) in `CommunityService` with waitlist/hold fields (`waitlistEnabled`, `holdMinutes`, `waitlisted`, `holdExpiresAt`).
- **Payment Integration:** Paid registrations route through Phase 14 payment verification (`PAYMENT_GATEWAY_REQUIRED` / `/finance/payments/manual-declare`).
