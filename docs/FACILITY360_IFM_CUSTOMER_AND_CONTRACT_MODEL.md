# FACILITY360 — IFM Customer & Contract Model

- **Contract Service Matrix (`contract_service_scopes`):** Configures `serviceCategory`, `slaTargetMins`, `responsibleTeam`, `chargeTreatment` (`CONTRACTED | ADDITIONAL_CHARGEABLE | EXCLUDED`), and `rateInr` per `ServiceContract`.
- **Additional Work Approval:** `POST /enterprise/service-requests/:id/approve-additional` enforces customer approval before chargeable additional work proceeds.
