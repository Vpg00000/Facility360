# FACILITY360 Security Patrol & Checkpoint Management

**Service:** `apps/api/src/modules/security-operations/guard-patrol.service.ts`  
**Schema Models:** `Patrol`, `PatrolRouteCheckpoint`, `PatrolExecution`, `PatrolCheckpointEvent` (preserving legacy `PatrolCheckpoint`, `PatrolLog`)

---

## 1. Patrol Routes & Ordered Checkpoints

- Supervisors create patrol routes (`PERIMETER`, `INTERNAL`, `RESIDENTIAL_BLOCK`, `PARKING`, `OFFICE_FLOOR`, `INDUSTRIAL_PERIMETER`, `WAREHOUSE`, `FIRE_SAFETY`, `RESTRICTED_AREA`, `CUSTOM`) with ordered `PatrolRouteCheckpoint` stops (`sequenceOrder`, optional coordinates, location label).
- Each route checkpoint receives a unique immutable cryptographic QR token (`F360CP-<HEX>`).

---

## 2. Patrol Execution & Offline Anti-Replay

1. Starting a patrol via `POST /api/v1/security/patrols/:id/start` creates a `PatrolExecution` session (`status = IN_PROGRESS`) and returns ordered checkpoints.
2. Scanning via `POST /api/v1/security/patrols/checkpoints/scan`:
   - Checks `idempotencyKey` uniqueness (`409 OFFLINE_EVENT_REPLAY_BLOCKED` on duplicate sync).
   - Verifies checkpoint token belongs to authorised property (`404 CHECKPOINT_QR_NOT_FOUND`).
   - Enforces one scan per checkpoint per execution (`409 DUPLICATE_CHECKPOINT_SCAN`).
   - When `offlineCaptured: true`, marks `verified = false` until reconciled while storing `localTimestamp` and optional evidence link.
3. Completing a patrol via `POST /api/v1/security/patrols/executions/:executionId/complete` computes and returns `totalCheckpoints`, `completedCheckpoints`, and explicit `missedCheckpoints` list (`PatrolStatus.COMPLETED`).

---

## 3. Guard Mobile Camera Integration

`apps/mobile/src/screens/WorkforceScreen.tsx` embeds `expo-camera` `CameraView` configured for `qr` barcodes (`onBarcodeScanned`) and syncs scans directly or via `mobileOfflineQueue` (`AsyncStorage`) when offline capture mode is enabled.
