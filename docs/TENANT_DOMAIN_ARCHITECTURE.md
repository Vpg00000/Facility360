# FACILITY360 — Domain, Subdomain & Tenant Resolution Architecture

## 1. Domain Configuration

The primary platform domain is environment-driven (`APP_BASE_DOMAIN`, defaulting to `360facility.com` in `.env.example`), never hardcoded across application routes.

Supported `TenantDomainType` modes stored in `tenant_domains`:
1. `PLATFORM`: Shared platform entrypoints (`360facility.com`, `app.360facility.com`, `admin.360facility.com`, `api.360facility.com`, `localhost` in dev).
2. `TENANT_SUBDOMAIN`: Auto-provisioned on organisation creation (`<slug>.<APP_BASE_DOMAIN>`, e.g., `uvg.360facility.com`). When an organisation updates its `slug`, old `TENANT_SUBDOMAIN` records are deactivated (`DISABLED`) and the new subdomain is provisioned transactionally.
3. `CUSTOM_DOMAIN`: Organisation-owned hostname (`portal.customer-domain.com`) verified via DNS TXT ownership challenge.

---

## 2. Reserved Slugs & Spoof Protection

- `RESERVED_SLUGS` (`packages/tenancy/src/index.ts`) and `RESERVED_TENANT_SLUGS` (`packages/validation/src/index.ts`) block system/infrastructure names: `www`, `api`, `admin`, `app`, `login`, `register`, `portal`, `platform`, `super-admin`, `org-admin`, `property-admin`, `workforce`, `settings`, `support`, `billing`, `assets`, `static`, `cdn`, `docs`, `mail`, `status`, `auth`, `webhook`, `webhooks`, `localhost`, `internal`, `root`, `system`, `smtp`, `ftp`, `ns1`, `ns2`.
- `isReservedDomain()` prevents organisations from registering the platform domain or subdomains under `*.360facility.com` / `*.localhost` as custom domains.
- `normalizeHost()` strips port numbers and rejects headers with whitespace, slashes, `@`, `?`, `#`, `..`, or invalid DNS hostname syntax (`400 INVALID_HOST_HEADER`).

---

## 3. Custom Domain DNS TXT Verification & Honest TLS State

```
1. POST /organisations/domains
   ├── Generates 24-byte random challenge `rawToken`
   ├── Persists SHA-256 hash in `verification_token_hash` (never plaintext)
   └── Returns one-time TXT instructions:
         Name:  _facility360.<domain>
         Type:  TXT
         Value: f360-verify=<rawToken>

2. POST /organisations/domains/:domainId/verify
   ├── Calls Node `dns/promises` `resolveTxt("_facility360.<domain>")`
   ├── Hashes candidate TXT values & compares via `crypto.timingSafeEqual`
   ├── On DNS failure/mismatch → status = FAILED, records `lastError` & `lastCheckedAt`
   └── On DNS match:
         ├── If DOMAIN_TLS_MODE=PROXY_MANAGED → status = ACTIVE, sslStatus = ACTIVE
         └── Otherwise (no edge SSL provider configured) →
               status = VERIFIED (not yet ACTIVE!), sslStatus = TLS_PROVIDER_UNCONFIGURED
```

**No Fake Activation:** A custom domain is never marked `ACTIVE` merely on form submission or without passing real DNS TXT resolution and SSL readiness (either `DOMAIN_TLS_MODE=PROXY_MANAGED` or explicit platform administrator activation after external certificate provisioning via `PATCH /api/v1/platform/domains/:domainId/status`).

---

## 4. Runtime Request Resolution (`JwtAuthGuard` & `/auth/tenant-context`)

- Unknown non-platform hostnames return `403 UNKNOWN_TENANT_HOST` on protected endpoints and `{ mode: "UNKNOWN_HOST", organisation: null }` on `GET /auth/tenant-context`.
- Unverified, failed, blocked, or disabled custom domains return `403 UNVERIFIED_TENANT_DOMAIN`.
- Verified active tenant domains enforce membership (`403 TENANT_ACCESS_DENIED`) and cross-check any supplied `X-Tenant-Id` header (`403 TENANT_HOST_MISMATCH`).
- Local development supports `<slug>.localhost` only when `NODE_ENV !== "production"`; production enforces verified `tenant_domains` rows exclusively.
