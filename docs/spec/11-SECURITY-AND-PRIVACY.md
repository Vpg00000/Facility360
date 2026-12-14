# STEP 11: Security & Privacy Architecture

## 1. Authentication, Session & Credential Security

- **Password Hashing:** `Argon2id` (memory-hard, per-user salt) with minimum complexity & breached-password checks.
- **MFA (TOTP / Authenticator App + Recovery Codes):** Mandatory for all `PLATFORM_*` roles, `ORG_OWNER`, `ORG_FINANCE_MANAGER`, and configurable as org-wide policy for property admins.
- **Tokens & Sessions:** Short-lived JWT access tokens (15 min) + opaque HTTP-only Secure `SameSite=Lax` refresh tokens (stored as SHA-256 hash in `user_sessions`). Supports instant per-device revocation, "Log out all devices," and mobile biometric session unlock.
- **Brute-Force Protection:** Redis sliding-window rate limiting + exponential backoff + `login_audit_logs` on every attempt.

---

## 2. Multi-Tenant Isolation (Defense in Depth)

1. **Layer 1 — JWT & Membership Guard:** `JwtAuthGuard` verifies identity; `TenantGuard` verifies active `organisation_members` and `access_scopes` for the requested `X-Tenant-Id` / `X-Property-Id`.
2. **Layer 2 — RBAC & Permission Guard:** `PermissionGuard` asserts required `<domain>:<resource>:<action>` and scope.
3. **Layer 3 — PostgreSQL Row Level Security (RLS):** Every Prisma tenant query runs inside a transaction setting `SET LOCAL app.current_tenant_id = $tenantId`. Even if a developer forgets a `WHERE tenant_id = ?` clause, PostgreSQL rejects cross-tenant reads/writes.
4. **Layer 4 — Automated Cross-Tenant Security Tests:** CI suite spins up Tenant A (UVG) and Tenant B (TestCo) and verifies 403/404 across every endpoint when attempting IDOR or cross-tenant header spoofing.

---

## 3. Application, File & Secret Security

- **Input/Output:** Shared Zod validation pipelines (`ValidationPipe`) rejecting unknown fields (`whitelist: true, forbidNonWhitelisted: true`); React auto-escaping + strict Content-Security-Policy (CSP) + Helmet headers.
- **SQL Injection:** Parameterized Prisma queries only; any raw SQL must use tagged template parameters (`Prisma.sql`).
- **Private File Storage:** Zero public S3 ACLs for operational/KYC/resident files. Uploads use size/MIME allowlists, SHA-256 checksums, optional ClamAV/malware scan hook, and **short-lived (5–15 min) pre-signed URLs** issued only after backend permission verification.
- **Secrets Management:** `.env` locally (never committed); AWS Secrets Manager / SSM Parameter Store in staging & production. Sensitive DB columns (e.g., vendor bank details, MFA secrets, integration API tokens) encrypted at rest with envelope encryption (AES-256-GCM).
- **Platform Admin Privacy Rule:** Super Admins cannot browse tenant business records by default. Accessing a tenant for troubleshooting requires an explicit, time-boxed support consent token linked to a `support_tickets` ID and logged in `audit_logs`.

---

## 4. India Digital Personal Data Protection (DPDP) Act Alignment

- **Consent Management:** Explicit, versioned consent capture during registration, resident onboarding, WhatsApp opt-in, and biometric/geo attendance enrollment (`consent_records`).
- **Privacy Notice & Minimization:** Clear purpose limitation (English & Hindi); domestic helper/visitor data masked after retention window unless required for active security incidents.
- **Data Principal Rights:** Self-service portal workflows for:
  - Right to Access / Data Export (JSON/PDF bundle via `export_jobs`).
  - Right to Correction (profile & contact updates with verification).
  - Right to Erasure / Anonymisation (replaces personal PII with anonymized tokens while **preserving legally mandated retention records** such as issued GST invoices, financial ledger entries, employment/statutory records, and executed contracts).
- **Retention Policies:** Configurable per data category via `data_retention_policies` and enforced by scheduled BullMQ archival/anonymisation jobs.
