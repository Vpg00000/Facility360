# FACILITY360 — Technician Dispatch & Scheduling

## Models

- **`MaintenanceTeam`** — name, code (unique/tenant), `MaintenanceTeamType` (GENERAL, HVAC, PLUMBING, ELECTRICAL, LIFT, UTILITY, MULTI_SKILLED, VENDOR, BUILDING_AUTOMATION, SECURITY_SYSTEMS, FIRE_SAFETY, CLEANING…), skillTags, isActive.
- **`TechnicianProfile`** — userId (unique), tradeDiscipline, `TechnicianSkillLevel` (APPRENTICE/TECHNICIAN/SENIOR_TECHNICIAN/SPECIALIST/ENGINEER), skillTags, certificationsJson, assignedTeamId, assignedPropertiesJson, shiftAvailabilityJson, `maxConcurrentWorkOrders`, isActive. Extends workforce `User` — no duplicate employee identity.
- **`WorkOrderDispatch`** — workOrderId, technicianId (user), teamId?, assignedById, status (`DispatchStatus`: PENDING/ASSIGNED/ACCEPTED/DECLINED/IN_PROGRESS/ON_SITE/COMPLETED/REASSIGNED/CANCELLED), scheduledAt, assignedAt, respondedAt, declineReason.

## Dispatch flow

`POST /work-orders/dispatch {workOrderId, technicianId, teamId?, assignedById?, scheduledAt?}`:

1. WO + technician profile validated (same tenant, `isActive`).
2. **Capacity check** — active dispatches (PENDING/ACCEPTED/IN_PROGRESS/ON_SITE) must be `< maxConcurrentWorkOrders` → else `409 TECHNICIAN_AT_CAPACITY`.
3. Prior PENDING/ACCEPTED dispatches for the WO are superseded (DECLINED, "Superseded by new dispatch") — assignment history preserved, no silent replacement.
4. Dispatch created PENDING; WO → ASSIGNED; notification sent.

`PATCH /work-orders/dispatch/:id/respond {action: ACCEPT|DECLINE, declineReason?}` — assignee-only; ACCEPT → dispatch ACCEPTED + WO ACCEPTED; DECLINE → dispatch DECLINED + reason recorded.

## Scheduling

- `plannedStartAt`/`plannedEndAt`/`slaDueAt` on WorkOrder; PM occurrences carry scheduledAt/dueAt.
- Dashboard exposes `pendingDispatches`; `GET /work-orders/dispatches` filters by WO/technician/team/status.
- Web console: dispatch picker inside WO detail (technician + team selects).
- Mobile: dispatch accept/decline from WorkforceScreen.

## Honest limitations

- **No dispatch calendar UI** yet — schedule data exists (`plannedStartAt`, dispatch `scheduledAt`) but there is no drag-drop calendar; Phase work can add one on existing fields.
- **No double-booking/shift-conflict detection** — capacity count is the only workload guard; `shiftAvailabilityJson`/`assignedPropertiesJson` are stored but not evaluated at dispatch time.
- Skill matching is data-only (skillTags on profile/team) — no automated skill-based assignment engine.
