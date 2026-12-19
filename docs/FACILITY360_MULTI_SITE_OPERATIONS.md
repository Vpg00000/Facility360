# FACILITY360 — Multi-Site Operations

- **Model:** `EnterpriseSiteProfile` (`enterprise_site_profiles`) linking `region`, `cluster`, `customerId`, `contractId`, `propertyId`, `industryType`, `criticality`, and `siteManagerId`.
- **Filtering:** `GET /enterprise/sites?region=...&industryType=...` respects tenant and property scope.
