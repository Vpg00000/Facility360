# FACILITY360 Security Evidence, Privacy & Immutability

**Models:** `IncidentTimelineEvent`, `IncidentEvidence`, `SecurityAuditEvent`, `Delivery`, `VisitorPass`, `AccessDevice`  
**Database Protection:** `FORCE ROW LEVEL SECURITY`, Role Privilege Revocations in `packages/database/scripts/rls-role.sql`

---

## 1. Evidence & Timeline Immutability

- Every incident creation and state transition appends an immutable `IncidentTimelineEvent` (`eventType`, `description`, `actorId`, `actorRole`, `createdAt`).
- Uploading evidence via `POST /api/v1/security/incidents/:id/evidence` attaches classified records (`STANDARD`, `CONFIDENTIAL`, `RESTRICTED`) backed by object-storage `MediaAttachment` keys and optional SHA-256 `fileHash`, while appending an `EVIDENCE_ADDED` timeline record.
- **Database Enforcement (`rls-role.sql`):** `UPDATE` and `DELETE` privileges are explicitly revoked from runtime role `facility360_app` on `security_audit_events` and `incident_timeline`.

---

## 2. Data Minimisation & Secret Protection

- **Visitor Minimal Capture:** Identity documents are not collected unconditionally for ordinary residential guests; `VisitorPass` requires only name, category, purpose, and time bounds.
- **Delivery OTP Redaction:** One-time handover codes are visible to `recipientUserId` only; gate listings mask `handoverOtp` as `"OTP_PROTECTED"` (`"REQUIRED"` at creation) to eliminate guard-side leakage.
- **Own-Incident Isolation:** Residents without `INCIDENT_READ` / `INCIDENT_INVESTIGATE` cannot enumerate or inspect neighbours' reported incidents.
- **Hardware Credential Protection:** Device provisioning secrets are encrypted at rest via AES-256-GCM inside `credentialsEncrypted` (`webhookHmacEnc`) with SHA-256 hash stored in `webhookSecretHash` and omitted from all list responses.
