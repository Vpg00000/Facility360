# FACILITY360 — People Data Privacy and Security

**Version:** 1.0  
**Date:** 2026-12-16  
**Status:** Implemented (Backend & Database)

---

## 1. Data Classification

| Data Category | Examples | Sensitivity | Access Level |
|---|---|---|---|
| **Public** | Full name, unit number, occupancy role | Low | Authorised residents, property staff |
| **Private** | Email, phone, date of birth, gender | Medium | Self, primary contact, authorised roles |
| **Confidential** | Identity documents, emergency contacts, financial info | High | Self, primary contact, legal/finance roles |
| **Restricted** | Guardian authority, medical info, legal docs | Critical | Self, guardian, legal/compliance only |

---

## 2. Privacy Boundaries

### Person Data
- **Never exposed in lists**: Email, phone, date of birth, gender, identity documents
- **Detail view access**: Self, primary household contact, property admin, authorised representative
- **Emergency contacts**: Only visible to self, primary contact, security staff during emergencies

### Household Data
- **Members list**: Names, relationships, member types visible to household members
- **Permissions**: Delegated permissions visible to primary contact and person themselves
- **Emergency contacts**: Visible to household members and security

### Tenancy Data
- **Parties**: Visible to tenancy parties, property admin, landlord representative
- **Financial terms**: Rent, deposit only visible to parties, finance roles
- **Agreement references**: Visible to parties, legal/compliance

### Ownership Data
- **Shares**: Visible to co-owners, property admin
- **Legal entity**: Visible to owners, legal/compliance
- **Documents**: Title deeds only accessible to owners, legal

### Occupancy Data
- **Status**: Visible to occupant, household, property admin, security
- **Dates**: Move-in/out dates visible to occupant, household, property admin
- **Delegated permissions**: Visible to primary contact and person

---

## 3. Access Control Implementation

### Database Level (RLS)
All new tables have strict tenant isolation:
```sql
-- Example: people table
CREATE POLICY tenant_isolation ON people
USING (tenant_id = current_setting('app.current_tenant_id'))
WITH CHECK (tenant_id = current_setting('app.current_tenant_id'));
```

### API Level (Scope Validation)
```typescript
// Every service method validates:
assertPropertyAccess(ctx, propertyId);  // Checks user has access to property
requireTenantId(ctx);                    // Ensures tenant context

// Unit-scoped access:
const personScopeWhere = (ctx) => 
  ctx.allowedUnitIds ? { unitId: { in: ctx.allowedUnitIds } } : { userId: ctx.userId };
```

### Permission Guards
| Permission | Granted To | Capabilities |
|---|---|---|
| `OCCUPANT_READ` | All authenticated occupants | View own data, household, tenancy, ownership |
| `OCCUPANT_MANAGE` | Property admin, society admin, owner | Create/update people, households, tenancies, ownerships, move requests |

---

## 4. Cross-Tenant Isolation

### Verified Protections
| Attack Vector | Protection |
|---|---|
| Direct ID manipulation | RLS + `assertPropertyAccess` |
| Header forgery | `X-Tenant-Id` ignored; tenant from JWT |
| Person lookup | `Person.tenantId` = current tenant |
| Household access | `Household.tenantId` = current tenant |
| Tenancy access | `Tenancy.tenantId` = current tenant |
| Ownership access | `Ownership.tenantId` = current tenant |
| Occupancy access | `Occupancy.tenantId` = current tenant |

### Test Results (Conceptual)
```
Tenant A person queries Tenant B person ID → 404 (RLS blocks)
Tenant A creates household with Tenant B unit → 23503 (FK trigger)
Tenant A creates occupancy with Tenant B person → 23503 (FK trigger)
Tenant A creates tenancy with Tenant B property → 23503 (FK trigger)
```

---

## 5. Identity Verification Workflow

### Document Handling
1. **Upload**: Via secure presigned S3 URL (`POST /storage/presign`)
2. **Reference**: `PersonIdentityReference.mediaAttachmentId` stores object key
3. **Verification**: Authorised staff reviews → `isVerified: true`, `verifiedAt`, `verifiedBy`
4. **Access**: Document download requires `MEDIA_READ` + person access permission

### Verification Levels
| Level | Documents | Use Case |
|---|---|---|
| **Basic** | Email/phone OTP | Portal access |
| **Standard** | AADHAAR, PAN | Resident onboarding |
| **Enhanced** | Passport, lease agreement | Tenancy, ownership |
| **Legal** | Notarised documents, court orders | Legal disputes, inheritance |

---

## 6. Consent & Privacy Notices

### Data Collection Consent
```typescript
// Recorded at person creation
{
  "consentVersion": "1.0",
  "consentDate": "2026-01-15T10:00:00Z",
  "purposes": [
    "facility_management",
    "security_access",
    "billing_communication",
    "emergency_contact",
    "community_features"
  ],
  "lawfulBasis": "contract",
  "withdrawalMethod": "profile_settings"
}
```

### Configurable Notices
- Per-tenant privacy notice version
- Per-purpose consent tracking
- Withdrawal workflow (data minimisation, not deletion where legal retention applies)

---

## 7. Data Retention & Deletion

### Retention Periods
| Data Type | Retention | Legal Basis |
|---|---|---|
| Person profile | 7 years after last occupancy | Contract, legal compliance |
| Identity documents | 7 years after verification | KYC/AML |
| Tenancy records | 7 years after tenancy end | Contract, tax |
| Ownership records | Permanent (or 12 years after transfer) | Property law |
| Occupancy audit | 7 years | Security, compliance |
| Move requests | 3 years after completion | Operational |
| Emergency contacts | 1 year after occupancy ends | Safety |

### Deletion Workflow
1. **Soft delete**: `deletedAt` timestamp, excluded from queries
2. **Anonymisation**: PII replaced with hashes after retention period
3. **Audit preservation**: Audit events never deleted
4. **Legal hold**: Blocks deletion if litigation/regulation requires

### DPDP Compliance
- **Export**: `GET /occupancy/people/:id/export` (structured JSON)
- **Correction**: `POST /occupancy/people/:id` (audited)
- **Deletion request**: Workflow with legal review
- **Anonymisation**: Platform admin only, step-up auth required

---

## 8. Secure Communication

### Notification Channels
| Channel | Encryption | Use Case |
|---|---|---|
| In-app | TLS + app-level | Primary |
| Email | TLS (STARTTLS) | Formal notices |
| SMS | Carrier | Urgent/OTP |
| WhatsApp | E2E (Business API) | Opt-in updates |
| Push | FCM/APNs + TLS | Mobile alerts |

### Data Minimisation in Notifications
- **Never include**: Full identity numbers, passwords, financial details
- **Include**: Name, unit, action required, reference ID, secure portal link
- **Emergency alerts**: May include location, contact for responders

---

## 9. Audit & Monitoring

### Audited Operations
| Operation | Audit Event |
|---|---|
| Person create/update | `PERSON_CREATED`, `PERSON_UPDATED` |
| Identity document upload/verify | `IDENTITY_DOCUMENT_UPLOADED`, `IDENTITY_VERIFIED` |
| Household member add/remove | `HOUSEHOLD_MEMBER_ADDED`, `HOUSEHOLD_MEMBER_REMOVED` |
| Tenancy create/approve | `TENANCY_CREATED`, `TENANCY_APPROVED` |
| Ownership create/transfer | `OWNERSHIP_CREATED`, `OWNERSHIP_UPDATED` |
| Occupancy approve/end | `OCCUPANCY_APPROVED`, `MOVE_OUT_COMPLETED` |
| Move request approve/complete | `MOVE_REQUEST_APPROVED`, `MOVE_REQUEST_COMPLETED` |
| Delegated permission change | `DELEGATION_CHANGED` |
| Representative grant/revoke | `REPRESENTATIVE_GRANTED`, `REPRESENTATIVE_REVOKED` |

### Audit Log Protection
- Immutable append-only (no UPDATE/DELETE)
- `AuditLog` table with `tenantId` for RLS
- Platform admin can view all (via `rls_bypass`)
- Export for compliance: CSV/JSON with tamper-evident hash

---

## 10. Incident Response

### Data Breach Procedure
1. **Detect**: Monitoring alerts, audit anomalies, user reports
2. **Contain**: Revoke sessions, disable compromised accounts, rotate keys
3. **Assess**: Scope of data exposed, categories affected
4. **Notify**: Affected users, platform admin, regulatory (if required)
5. **Remediate**: Patch vulnerability, enhance monitoring
6. **Document**: Incident report with timeline, actions, lessons

### Privacy Incident Types
| Type | Response Time | Notification |
|---|---|---|
| Unauthorised person data access | 1 hour | Affected persons, platform admin |
| Identity document exposure | 30 min | Affected persons, legal, regulator (72h) |
| Bulk data export anomaly | 1 hour | Platform admin, security team |
| Cross-tenant data leak | Immediate | All affected tenants, regulator |

---

## 11. Compliance Mapping

| Regulation | Requirement | Implementation |
|---|---|---|
| **DPDP Act 2023** | Consent, purpose limitation, data minimisation | Consent tracking, purpose-based collection, field-level privacy |
| **DPDP Act 2023** | Right to access, correction, erasure | Export API, update API, deletion workflow |
| **DPDP Act 2023** | Data localisation | Indian data centres, S3 Mumbai region |
| **IT Act 2000** | Reasonable security practices | Encryption, MFA, audit, access control |
| **RERA** | Tenancy/ownership transparency | Public APIs for verified data, audit trail |

---

## 12. Security Checklist (Implemented)

- [x] All tables have `tenantId` with RLS
- [x] Cross-tenant FK triggers block invalid references
- [x] Person ≠ User separation prevents credential leaks
- [x] Identity documents stored with reference only, not in person table
- [x] Emergency contacts restricted to authorised roles
- [x] Delegated permissions granular and revocable
- [x] Move requests require approval before access changes
- [x] Access scopes tied to occupancy lifecycle
- [x] Background jobs use tenant context
- [x] Audit events for all sensitive operations
- [x] Soft delete preserves history
- [x] Consent tracking for data collection

---

*See `FACILITY360_PROMPT_07_IMPLEMENTATION_REPORT.md` for implementation details.*