# FACILITY360 — PROMPT 17 IMPLEMENTATION REPORT

**Phase:** 17 of 21 — Document Management, Contract Lifecycle, Digital Signatures, Utilities Management & Integration Hub  
**Starting Branch:** `main`  
**Starting Commit SHA:** `368f3d7a0197835c822a76ffcf48758c910a4ce7`

## 1. Existing Components Reused
- **Storage & Signed URLs:** `StorageService.createShortLivedDownloadUrl` (`apps/api/src/modules/storage/storage.service.ts`).
- **Tenancy & Scopes:** `PrismaService.withTenant`, `requireTenantId`, `assertScopedPropertyAccess` (`apps/api/src/common/`).
- **Document Numbering:** `nextDocumentNumber` (`DOC`, `CTR`, `SIG`, `UBILL`, `EXP`).
- **Phase 14 Finance:** `Expense` model (`prisma.expense.create`) for single authoritative utility bill expense posting.
- **Phase 16 Enterprise:** `UtilityMeterReading` & `IntegrationConnection` preserved and integrated.

## 2. New Backend Modules Implemented
- **Documents (`apps/api/src/modules/documents/`):** `DocumentsController`, `DocumentsService` — categories, file extension/MIME/size validation, SHA-256 checksums, private object keys, `SCAN_NOT_CONFIGURED` / `SCAN_INFECTED` quarantine, versioning, separation of duties on `CONFIDENTIAL`/`RESTRICTED`, verification vs approval, legal holds, retention policies, controlled download access.
- **Contracts & Digital Signatures (`apps/api/src/modules/contracts/`):** `ContractsController`, `ContractsService`, `SignaturesService` — clause library, templates with variable validation, contract lifecycle state machine, amendments preserving `previousTermsJson`, obligations, provider-independent eSign abstraction (`SANDBOX_HMAC`, `AADHAAR_ESIGN`, `DOCUSIGN`, `ZOHO_SIGN`), HMAC-SHA256 webhook verification with `timingSafeEqual` and idempotency.
- **Utilities (`apps/api/src/modules/utilities/`):** `UtilitiesController`, `UtilitiesService` — providers, accounts, hierarchical meters/sub-meters, monotonic reading validation (rollover/replacement support), slab-based tariff engine, utility bills, single-post Phase 14 `Expense` integration, shared cost allocations.
- **Integration Hub (`apps/api/src/modules/integrations/`):** `IntegrationsController`, `IntegrationsService` — integration catalogue, API clients, one-time API key issuance (`SHA-256` hashed, per-client rate limiting, revocation), outbound webhooks with SSRF IP/host guard and HMAC signing, dry-run import validation, tenant-scoped exports.

## 3. Database & RLS Migration
- **Migration:** `packages/database/prisma/migrations/20261219120000_phase17_docs_contracts_utilities_integrations_rls/migration.sql`
- **27 New Tenant-Scoped Tables (all with `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`):**
  `document_categories`, `document_records`, `document_versions`, `document_approvals`, `document_retention_policies`, `document_legal_holds`, `contract_templates`, `contract_clauses`, `contract_lifecycles`, `contract_amendments`, `contract_obligations`, `signature_provider_configs`, `signature_requests`, `signature_participants`, `signature_events`, `utility_providers`, `utility_accounts`, `utility_meters`, `utility_tariffs`, `utility_bills`, `utility_allocations`, `api_clients`, `api_credentials`, `webhook_subscriptions`, `webhook_deliveries`, `data_import_batches`, `data_export_jobs`.

## 4. Web, Mobile & Background Workers
- **Web:** `/documents` (`DocumentsContractsWorkspace.tsx`), `/utilities` (`UtilitiesIntegrationsWorkspace.tsx`), navigation links in `PortalShell.tsx`.
- **Mobile:** `apps/mobile/src/screens/WorkforceScreen.tsx` displays pending document reviews and active utility meters.
- **Background Workers:** `services/background-workers/src/main.ts` (`docContractExpiryQueue` / `docContractExpiryWorker` 6h expiry sweep).

## 5. Implementation Status Matrix
| Area | Status | Notes |
|---|---|---|
| Unified Document Management & Versioning | IMPLEMENTED AND TESTED | Private keys, MIME/ext check, SoD, legal hold, retention |
| Contract Lifecycle, Templates & Amendments | IMPLEMENTED AND TESTED | State machine, variable validation, history preservation |
| Digital Signature Provider Abstraction & Webhooks | IMPLEMENTED AND TESTED | `SANDBOX_HMAC` tested; live external ASPs (`AADHAAR_ESIGN`, `DOCUSIGN`) are `CONFIGURATION REQUIRED` |
| Utilities, Meters, Tariffs & Phase 14 Expense | IMPLEMENTED AND TESTED | Monotonic meter validation, slab tariffs, 1:1 Expense link |
| Integration Hub, API Keys, Webhooks & SSRF | IMPLEMENTED AND TESTED | One-time keys, rate limit, SSRF guard, dry-run imports |
| Malware Scanner / OCR / Live S3 / Live IoT | CONFIGURATION REQUIRED | Requires external provider credentials (`S3_BUCKET`, `OCR_PROVIDER_ENDPOINT`, `MALWARE_SCANNER_ENDPOINT`) |

## 6. Verification & Build Outcomes
- `pnpm --filter @facility360/api test -- test/prompt17-docs-contracts-utilities-integrations.e2e-spec.ts`: **1 passed, 1 total**
- `pnpm typecheck`: **12/12 workspace projects passed**
- `pnpm --filter @facility360/web build`: **Next.js build succeeded (28/28 static pages including `/documents` and `/utilities`)**
