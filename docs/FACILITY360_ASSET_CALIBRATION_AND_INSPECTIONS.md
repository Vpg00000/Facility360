# FACILITY360 — Asset Calibration and Inspections

- **Calibration**: `POST /api/v1/assets/:id/calibrations` and `POST /api/v1/assets/:id/calibrations/:calibrationId/records` track pass/fail outcomes, tolerances, and next due dates.
- **Automation**: `runAssetExpirySweep` flags past-due scheduled calibrations as `OVERDUE`.
- **Condition Assessments**: `POST /api/v1/assets/:id/condition-assessments` appends historical `AssetConditionAssessment` records.
