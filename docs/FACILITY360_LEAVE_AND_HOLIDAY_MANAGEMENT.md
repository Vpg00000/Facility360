# FACILITY360 — Leave and Holiday Management

- **Holiday Calendars**: `HolidayCalendar` supports organisation-wide (`propertyId: null`) and property-specific holidays (`PUBLIC`, `ORGANISATION`, `PROPERTY`, `WEEKLY_OFF`).
- **Leave Balance Ledger**: `LeaveBalanceLedger` tracks `openingDays`, `accruedDays`, `usedDays`, `adjustedDays`, and `closingDays` with `Decimal(6,2)` precision.
- **Leave Requests**: `LeaveRequest` enforces property/self scope and manager approval.
