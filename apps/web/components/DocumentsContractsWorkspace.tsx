"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";
import { ResponsiveTable } from "./ui";

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}>
      <div className="card" style={{ width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function DocumentsContractsWorkspace({ activeSection }: { activeSection: string }) {
  const { token, tenantId } = useSession();
  const [docSummary, setDocSummary] = useState<any>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [contractSummary, setContractSummary] = useState<any>(null);
  const [contracts, setContracts] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [sigProviders, setSigProviders] = useState<any[]>([]);
  const [sigRequests, setSigRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    title: "",
    categoryCode: "ORG_KYC",
    fileName: "policy.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 102400,
    securityClassification: "INTERNAL",
    expiryDate: "",
  });

  const [ctrModal, setCtrModal] = useState(false);
  const [ctrForm, setCtrForm] = useState({
    title: "",
    category: "ORGANISATION_COMMERCIAL",
    contractType: "SERVICE_AGREEMENT",
    counterpartyName: "",
    counterpartyEmail: "",
    contractValueInr: 120000,
    expiryDate: "",
  });

  const [tplModal, setTplModal] = useState(false);
  const [tplForm, setTplForm] = useState({
    code: "MSA-STD",
    name: "Standard Service Agreement",
    category: "ORGANISATION_COMMERCIAL",
    bodyTemplate: "Agreement between {{orgName}} and {{counterparty}} effective {{effectiveDate}}.",
    variables: "orgName,counterparty,effectiveDate",
  });

  const [provModal, setProvModal] = useState(false);
  const [provForm, setProvForm] = useState({
    providerKey: "SANDBOX_HMAC",
    displayName: "Sandbox HMAC eSign Adapter",
    mode: "SANDBOX",
    webhookSecret: "",
  });

  const [sigModal, setSigModal] = useState(false);
  const [sigForm, setSigForm] = useState({
    documentId: "",
    contractId: "",
    providerKey: "SANDBOX_HMAC",
    signerName: "",
    signerEmail: "",
  });

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [ds, dl, cats, cs, cl, tpls, sps, srs] = await Promise.all([
        apiRequest<any>("/documents/summary", { token, tenantId }).catch(() => null),
        apiRequest<any[]>("/documents", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/documents/categories", { token, tenantId }).catch(() => []),
        apiRequest<any>("/contracts/summary", { token, tenantId }).catch(() => null),
        apiRequest<any[]>("/contracts", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/contracts/templates", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/contracts/signatures/providers", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/contracts/signatures/requests", { token, tenantId }).catch(() => []),
      ]);
      setDocSummary(ds);
      setDocs(dl ?? []);
      setCategories(cats ?? []);
      setContractSummary(cs);
      setContracts(cl ?? []);
      setTemplates(tpls ?? []);
      setSigProviders(sps ?? []);
      setSigRequests(srs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents & contracts");
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setError(null);
    setStatusMessage(null);
    try {
      await fn();
      setStatusMessage(successText);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  if (loading) {
    return <div className="card">Loading enterprise documents &amp; contracts...</div>;
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {error && <div className="card" style={{ borderColor: "#ef4444", color: "#b91c1c" }}>{error}</div>}
      {statusMessage && <div className="card" style={{ borderColor: "#10b981", color: "#047857" }}>{statusMessage}</div>}

      {activeSection === "documents" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
            <div className="card"><div className="text-muted">Total Documents</div><div style={{ fontSize: 24, fontWeight: 700 }}>{docSummary?.total ?? 0}</div></div>
            <div className="card"><div className="text-muted">Pending Review</div><div style={{ fontSize: 24, fontWeight: 700 }}>{docSummary?.pendingReview ?? 0}</div></div>
            <div className="card"><div className="text-muted">Expiring (30d)</div><div style={{ fontSize: 24, fontWeight: 700 }}>{docSummary?.expiringSoon ?? 0}</div></div>
            <div className="card"><div className="text-muted">Legal Hold Active</div><div style={{ fontSize: 24, fontWeight: 700 }}>{docSummary?.legalHeld ?? 0}</div></div>
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Unified Document Register ({docs.length})</h3>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setDocModal(true)}>+ Register Document</button>
            </div>
            <ResponsiveTable<any>
              rows={docs}
              rowKey={(r) => r.id}
              emptyMessage="No documents registered yet."
              columns={[
                { key: "number", label: "Doc #", render: (r) => r.documentNumber },
                { key: "title", label: "Title", render: (r) => r.title },
                { key: "cat", label: "Category", render: (r) => r.categoryCode },
                { key: "ver", label: "Ver", render: (r) => `v${r.currentVersion}` },
                { key: "scan", label: "Scan", render: (r) => r.scanStatus },
                { key: "status", label: "Status", render: (r) => `${r.status}${r.legalHoldActive ? " (HOLD)" : ""}` },
                {
                  key: "actions",
                  label: "Actions",
                  render: (r) => (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          void runAction(async () => {
                            await apiRequest(`/documents/${r.id}/verify`, { method: "POST", token, tenantId, body: { note: "Verified in console" } });
                          }, `Verified ${r.documentNumber}`)
                        }
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          void runAction(async () => {
                            await apiRequest(`/documents/${r.id}/decide`, { method: "POST", token, tenantId, body: { decision: "APPROVED" } });
                          }, `Approved ${r.documentNumber}`)
                        }
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          void runAction(async () => {
                            const dl = await apiRequest<any>(`/documents/${r.id}/download`, { token, tenantId });
                            setStatusMessage(`Download mode: ${dl.storageMode} (${dl.objectKey})`);
                          }, `Checked private download access for ${r.documentNumber}`)
                        }
                      >
                        Access
                      </button>
                      {!r.legalHoldActive && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/documents/${r.id}/legal-holds`, { method: "POST", token, tenantId, body: { reason: "Compliance legal hold" } }).then(() => undefined),
                              `Placed legal hold on ${r.documentNumber}`,
                            )
                          }
                        >
                          Hold
                        </button>
                      )}
                      {r.status !== "ARCHIVED" && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/documents/${r.id}/archive`, { method: "POST", token, tenantId }).then(() => undefined),
                              `Archived ${r.documentNumber}`,
                            )
                          }
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {activeSection === "contracts" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
            <div className="card"><div className="text-muted">Total Contracts</div><div style={{ fontSize: 24, fontWeight: 700 }}>{contractSummary?.total ?? 0}</div></div>
            <div className="card"><div className="text-muted">Active</div><div style={{ fontSize: 24, fontWeight: 700 }}>{contractSummary?.active ?? 0}</div></div>
            <div className="card"><div className="text-muted">Pending Signature</div><div style={{ fontSize: 24, fontWeight: 700 }}>{contractSummary?.pendingSignature ?? 0}</div></div>
            <div className="card"><div className="text-muted">Overdue Obligations</div><div style={{ fontSize: 24, fontWeight: 700 }}>{contractSummary?.overdueObligations ?? 0}</div></div>
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Contract Lifecycle Register ({contracts.length})</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTplModal(true)}>+ New Template ({templates.length})</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setCtrModal(true)}>+ New Contract</button>
              </div>
            </div>
            <ResponsiveTable<any>
              rows={contracts}
              rowKey={(r) => r.id}
              emptyMessage="No contracts created yet."
              columns={[
                { key: "num", label: "Contract #", render: (r) => r.contractNumber },
                { key: "title", label: "Title", render: (r) => r.title },
                { key: "party", label: "Counterparty", render: (r) => r.counterpartyName },
                { key: "sig", label: "Signature", render: (r) => r.signatureStatus },
                { key: "status", label: "Status", render: (r) => r.status },
                {
                  key: "actions",
                  label: "Workflow",
                  render: (r) => (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {r.status === "DRAFT" && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction(() => apiRequest(`/contracts/${r.id}/transition`, { method: "POST", token, tenantId, body: { targetStatus: "UNDER_REVIEW" } }).then(() => undefined), "Submitted for review")}>
                          Submit Review
                        </button>
                      )}
                      {r.status === "UNDER_REVIEW" && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction(() => apiRequest(`/contracts/${r.id}/transition`, { method: "POST", token, tenantId, body: { targetStatus: "PENDING_APPROVAL" } }).then(() => undefined), "Sent for approval")}>
                          Send Approval
                        </button>
                      )}
                      {r.status === "PENDING_APPROVAL" && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction(() => apiRequest(`/contracts/${r.id}/transition`, { method: "POST", token, tenantId, body: { targetStatus: "APPROVED" } }).then(() => undefined), "Contract approved")}>
                          Approve
                        </button>
                      )}
                      {(r.status === "APPROVED" || r.status === "FULLY_SIGNED") && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction(() => apiRequest(`/contracts/${r.id}/transition`, { method: "POST", token, tenantId, body: { targetStatus: "ACTIVE", requireSignatureBeforeActive: false } }).then(() => undefined), "Contract activated")}>
                          Activate
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {activeSection === "signatures" && (
        <>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Digital Signature Providers ({sigProviders.length})</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setProvModal(true)}>+ Configure Provider</button>
            </div>
            <ResponsiveTable<any>
              rows={sigProviders}
              rowKey={(r) => r.id ?? r.providerKey}
              emptyMessage="No signature providers configured yet (CONFIGURATION_REQUIRED)."
              columns={[
                { key: "key", label: "Provider", render: (r) => r.providerKey },
                { key: "name", label: "Display Name", render: (r) => r.displayName },
                { key: "mode", label: "Mode", render: (r) => r.mode },
                { key: "webhook", label: "Webhook Secret", render: (r) => (r.webhookSecretConfigured ? "Configured" : "Not Set") },
              ]}
            />
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Signature Requests &amp; Envelopes ({sigRequests.length})</h3>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setSigModal(true)}>+ New Signature Request</button>
            </div>
            <ResponsiveTable<any>
              rows={sigRequests}
              rowKey={(r) => r.id}
              emptyMessage="No signature requests created yet."
              columns={[
                { key: "num", label: "Request #", render: (r) => r.requestNumber },
                { key: "prov", label: "Provider", render: (r) => r.providerKey },
                { key: "method", label: "Method", render: (r) => r.signingMethod },
                { key: "status", label: "Status", render: (r) => r.status },
                {
                  key: "actions",
                  label: "Actions",
                  render: (r) => (
                    <div style={{ display: "flex", gap: 6 }}>
                      {r.status === "READY" && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction(() => apiRequest(`/contracts/signatures/requests/${r.id}/send`, { method: "POST", token, tenantId }).then(() => undefined), "Signature envelope sent")}>
                          Send
                        </button>
                      )}
                      {(r.status === "SENT" || r.status === "PARTIALLY_SIGNED") && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction(() => apiRequest(`/contracts/signatures/requests/${r.id}/remind`, { method: "POST", token, tenantId }).then(() => undefined), "Reminder queued")}>
                          Remind
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {docModal && (
        <Modal title="Register Enterprise Document" onClose={() => setDocModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/documents", { method: "POST", token, tenantId, body: { ...docForm, fileSizeBytes: Number(docForm.fileSizeBytes), expiryDate: docForm.expiryDate || undefined } });
              setDocModal(false);
            }, "Document registered securely");
          }}>
            <input className="input" placeholder="Document Title" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} required />
            <select className="input" value={docForm.categoryCode} onChange={(e) => setDocForm({ ...docForm, categoryCode: e.target.value })}>
              {categories.length > 0 ? categories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>) : <option value="ORG_KYC">ORG_KYC</option>}
            </select>
            <input className="input" placeholder="Filename (e.g. agreement.pdf)" value={docForm.fileName} onChange={(e) => setDocForm({ ...docForm, fileName: e.target.value })} required />
            <select className="input" value={docForm.securityClassification} onChange={(e) => setDocForm({ ...docForm, securityClassification: e.target.value })}>
              <option value="INTERNAL">INTERNAL</option>
              <option value="CONFIDENTIAL">CONFIDENTIAL</option>
              <option value="RESTRICTED">RESTRICTED</option>
            </select>
            <input className="input" type="date" value={docForm.expiryDate} onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })} />
            <button type="submit" className="btn btn-primary">Register Document</button>
          </form>
        </Modal>
      )}

      {ctrModal && (
        <Modal title="Create Contract" onClose={() => setCtrModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/contracts", { method: "POST", token, tenantId, body: { ...ctrForm, contractValueInr: Number(ctrForm.contractValueInr), expiryDate: ctrForm.expiryDate || undefined } });
              setCtrModal(false);
            }, "Contract draft created");
          }}>
            <input className="input" placeholder="Contract Title" value={ctrForm.title} onChange={(e) => setCtrForm({ ...ctrForm, title: e.target.value })} required />
            <input className="input" placeholder="Counterparty Name" value={ctrForm.counterpartyName} onChange={(e) => setCtrForm({ ...ctrForm, counterpartyName: e.target.value })} required />
            <input className="input" type="email" placeholder="Counterparty Email" value={ctrForm.counterpartyEmail} onChange={(e) => setCtrForm({ ...ctrForm, counterpartyEmail: e.target.value })} />
            <input className="input" type="number" placeholder="Contract Value (INR)" value={ctrForm.contractValueInr} onChange={(e) => setCtrForm({ ...ctrForm, contractValueInr: Number(e.target.value) })} />
            <input className="input" type="date" value={ctrForm.expiryDate} onChange={(e) => setCtrForm({ ...ctrForm, expiryDate: e.target.value })} />
            <button type="submit" className="btn btn-primary">Create Contract Draft</button>
          </form>
        </Modal>
      )}

      {tplModal && (
        <Modal title="Create Contract Template" onClose={() => setTplModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/contracts/templates", {
                method: "POST",
                token,
                tenantId,
                body: { ...tplForm, variables: tplForm.variables.split(",").map((v) => v.trim()).filter(Boolean) },
              });
              setTplModal(false);
            }, "Contract template saved");
          }}>
            <input className="input" placeholder="Template Code" value={tplForm.code} onChange={(e) => setTplForm({ ...tplForm, code: e.target.value })} required />
            <input className="input" placeholder="Template Name" value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} required />
            <textarea className="input" rows={3} value={tplForm.bodyTemplate} onChange={(e) => setTplForm({ ...tplForm, bodyTemplate: e.target.value })} required />
            <input className="input" placeholder="Variables (comma-separated)" value={tplForm.variables} onChange={(e) => setTplForm({ ...tplForm, variables: e.target.value })} />
            <button type="submit" className="btn btn-primary">Save Template</button>
          </form>
        </Modal>
      )}

      {provModal && (
        <Modal title="Configure Signature Provider" onClose={() => setProvModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/contracts/signatures/providers", { method: "POST", token, tenantId, body: provForm });
              setProvModal(false);
            }, "Signature provider saved");
          }}>
            <select className="input" value={provForm.providerKey} onChange={(e) => setProvForm({ ...provForm, providerKey: e.target.value })}>
              <option value="SANDBOX_HMAC">SANDBOX_HMAC</option>
              <option value="AADHAAR_ESIGN">AADHAAR_ESIGN</option>
              <option value="DOCUSIGN">DOCUSIGN</option>
              <option value="ZOHO_SIGN">ZOHO_SIGN</option>
            </select>
            <input className="input" placeholder="Display Name" value={provForm.displayName} onChange={(e) => setProvForm({ ...provForm, displayName: e.target.value })} required />
            <select className="input" value={provForm.mode} onChange={(e) => setProvForm({ ...provForm, mode: e.target.value })}>
              <option value="SANDBOX">SANDBOX</option>
              <option value="LIVE">LIVE</option>
              <option value="CONFIGURATION_REQUIRED">CONFIGURATION_REQUIRED</option>
            </select>
            <input className="input" type="password" placeholder="Webhook Secret" value={provForm.webhookSecret} onChange={(e) => setProvForm({ ...provForm, webhookSecret: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Save Provider</button>
          </form>
        </Modal>
      )}

      {sigModal && (
        <Modal title="Create Signature Request" onClose={() => setSigModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/contracts/signatures/requests", {
                method: "POST",
                token,
                tenantId,
                body: {
                  documentId: sigForm.documentId,
                  contractId: sigForm.contractId || undefined,
                  providerKey: sigForm.providerKey,
                  participants: [{ name: sigForm.signerName, email: sigForm.signerEmail }],
                },
              });
              setSigModal(false);
            }, "Signature request created");
          }}>
            <select className="input" value={sigForm.documentId} onChange={(e) => setSigForm({ ...sigForm, documentId: e.target.value })} required>
              <option value="">Select Document</option>
              {docs.map((d) => <option key={d.id} value={d.id}>{d.documentNumber} - {d.title}</option>)}
            </select>
            <select className="input" value={sigForm.contractId} onChange={(e) => setSigForm({ ...sigForm, contractId: e.target.value })}>
              <option value="">Optional Linked Contract</option>
              {contracts.map((c) => <option key={c.id} value={c.id}>{c.contractNumber} - {c.title}</option>)}
            </select>
            <input className="input" placeholder="Signer Name" value={sigForm.signerName} onChange={(e) => setSigForm({ ...sigForm, signerName: e.target.value })} required />
            <input className="input" type="email" placeholder="Signer Email" value={sigForm.signerEmail} onChange={(e) => setSigForm({ ...sigForm, signerEmail: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Create Signature Request</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
