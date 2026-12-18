# FACILITY360 — Attendance and Geofencing

- **Geolocation Check-In/Out**: `WorkforceService` validates real coordinates against property/shift geofences (`geofenceLat`, `geofenceLng`, `geofenceRadiusMeters`).
- **Attendance Corrections**: `AttendanceCorrectionRequest` (`SUBMITTED` -> `APPROVED` / `REJECTED`) preserves original `AttendanceRecord` timestamps, blocks self-approval, and records an audit log entry.
