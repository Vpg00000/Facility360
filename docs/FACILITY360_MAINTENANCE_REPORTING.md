# FACILITY360 — Maintenance Reporting & Dashboards

## Endpoint

`GET /work-orders/dashboard?propertyId=<uuid>` (optional — tenant-wide when omitted) → `getMaintenanceDashboard`.

## Response shape

```jsonc
{
  "generatedAt": "…",
  "scope": { "propertyId" | "tenantId" },
  "workOrders": {
    "openByStatus": { "IN_PROGRESS": 4, … },
    "totalOpen": 12,
    "overdue": 3,                      // slaDueAt < now, non-terminal
    "pendingVerification": 2,
    "completedLast30d": 18,
    "avgCompletionHours": 5.4          // actualStartAt→actualEndAt mean, null if none
  },
  "preventiveMaintenance": {
    "dueOccurrences": 5,
    "overdueOccurrences": 2,           // dueAt < now-24h, still PENDING
    "generatedLast30d": 14,
    "compliancePercent": 87            // generated/(generated+overdue); null if none
  },
  "operations": {
    "pendingDispatches": 4,
    "pendingMaterialApprovals": 1,
    "pendingSafetyPermits": 2,
    "breakdownsLast30d": 6,
    "downtimeMinutesLast30d": 540,
    "downtimeEventsLast30d": 4
  },
  "meters": { "tracked": 9, "alerting": 2 }
}
```

## KPI definitions (shown, not fabricated)

- **PM compliance %** = GENERATED / (GENERATED + overdue PENDING) occurrences in window — null when denominator is 0.
- **Avg completion hours** = mean(actualEndAt − actualStartAt) over COMPLETED WOs in last 30d — null when no data.
- **Overdue WOs** = `slaDueAt < now` excluding COMPLETED/CLOSED/CANCELLED/VERIFIED.
- Non-manager users are scoped to own-assigned WOs where the permission set lacks manage/assign/approve/close.

## Dashboard surfaces

- **Web:** `MaintenanceWorkspace` → Dashboard sub-tab renders all 13 KPIs + open-by-status badges.
- **Role variants** (supervisor/technician/PM-specific views from §25) are served by the same endpoint + list filters (`GET /work-orders?assignedToId=`, `/dispatches?technicianId=`) — dedicated composed views are a UI follow-up, not separate APIs.

## Not implemented (honest gaps)

- MTBF (needs operating-hours history — meter data exists but MTBF job not built).
- Age-bucketed backlog report, team workload heatmap, scheduled CSV/PDF exports.
- Repeat-failure *rate* KPI — raw breakdown/FA records exist; aggregation view pending.
