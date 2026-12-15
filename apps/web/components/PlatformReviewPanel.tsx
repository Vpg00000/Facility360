"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Download, Eye, Globe, ShieldAlert, XCircle } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";

interface ApplicationRow {
  id: string;
  name: string;
  displayName: string | null;
  slug: string;
  orgType: string;
  status: string;
  kycStatus: string;
  officialEmail: string | null;
  gstin: string | null;
  createdAt: string;
  kycDocuments: Array<{ id: string; docType: string; status: string; title: string }>;
  _count: { members: number; properties: number };
}

interface OrgDetailPayload {
  id: string;
  name: string;
  displayName: string | null;
  legalName: string | null;
  slug: string;
  orgType: string;
  status: string;
  kycStatus: string;
  gstin: string | null;
  pan: string | null;
  officialEmail: string | null;
  closureReason: string | null;
  retentionUntil: string | null;
  domains: Array<{
    id: string;
    domain: string;
    domainType: string;
    verificationStatus: string;
    sslStatus: string;
    isPrimary: boolean;
  }>;
  kycDocuments: Array<{
    id: string;
    docType: string;
    title: string;
    fileName: string;
    status: string;
    reviewNotes: string | null;
  }>;
  lifecycleEvents: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    referenceCode: string | null;
    createdAt: string;
  }>;
}

export function PlatformReviewPanel({ onMutated }: { onMutated?: () => void }) {
  const { token } = useSession();
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [allOrgs, setAllOrgs] = useState<Array<{ id: string; name: string; slug: string; status: string }>>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [detail, setDetail] = useState<OrgDetailPayload | null>(null);
  const [reason, setReason] = useState("");
  const [referenceCode, setReferenceCode] = useState("");
  const [trialDays, setTrialDays] = useState(14);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadQueue = async () => {
    if (!token) return;
    setError(null);
    try {
      const [apps, orgList] = await Promise.all([
        apiRequest<ApplicationRow[]>("/platform/applications", { token }),
        apiRequest<Array<{ id: string; name: string; slug: string; status: string }>>("/platform/organisations", { token }),
      ]);
      setApplications(apps);
      setAllOrgs(orgList);
      if (!selectedOrgId && (apps[0] || orgList[0])) {
        setSelectedOrgId((apps[0] ?? orgList[0]).id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load review queue");
    }
  };

  const loadDetail = async (id: string) => {
    if (!token || !id) return;
    try {
      const d = await apiRequest<OrgDetailPayload>(`/platform/organisations/${id}`, { token });
      setDetail(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load organisation details");
    }
  };

  useEffect(() => {
    void loadQueue();
  }, [token]);

  useEffect(() => {
    if (selectedOrgId) void loadDetail(selectedOrgId);
  }, [selectedOrgId, token]);

  const handleLifecycleAction = async (
    action: "APPROVE" | "REQUEST_INFO" | "REJECT" | "SUSPEND" | "REACTIVATE" | "CLOSE"
  ) => {
    if (!token || !detail) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/platform/organisations/${detail.id}/lifecycle`, {
        method: "POST",
        token,
        body: {
          action,
          reason: reason.trim() || undefined,
          referenceCode: referenceCode.trim() || undefined,
          ...(action === "APPROVE" ? { activateTrialDays: Number(trialDays) || 14 } : {}),
        },
      });
      setReason("");
      setReferenceCode("");
      setNotice(`Executed ${action} on ${detail.name}.`);
      await loadQueue();
      await loadDetail(detail.id);
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lifecycle action failed");
    } finally {
      setBusy(false);
    }
  };

  const handleReviewDoc = async (docId: string, status: "APPROVED" | "ACTION_REQUIRED" | "REJECTED") => {
    if (!token || !detail) return;
    setError(null);
    try {
      await apiRequest(`/platform/kyc-documents/${docId}/review`, {
        method: "POST",
        token,
        body: { status, reviewNotes: reason.trim() || `Marked ${status} by Platform Reviewer` },
      });
      setNotice(`KYC document marked ${status}.`);
      await loadDetail(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Document review failed");
    }
  };

  const handleViewDoc = async (docId: string) => {
    if (!token) return;
    try {
      const res = await apiRequest<{ url: string }>(`/platform/kyc-documents/${docId}/download`, { token });
      window.open(res.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not fetch signed URL");
    }
  };

  const handleDomainStatus = async (domainId: string, status: "ACTIVE" | "DISABLED" | "BLOCKED") => {
    if (!token || !detail) return;
    try {
      await apiRequest(`/platform/domains/${domainId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      setNotice(`Domain updated to ${status}.`);
      await loadDetail(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Domain update failed");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pending Onboarding &amp; Closure Queue ({applications.length})</h3>
          {applications.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 14 }}>
              No pending verification or closure applications. Select any organisation below to inspect KYC, domains &amp; lifecycle.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
              {applications.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  className="card"
                  style={{
                    textAlign: "left",
                    padding: 10,
                    background: selectedOrgId === app.id ? "var(--accent-soft, var(--bg))" : "var(--bg)",
                    borderColor: selectedOrgId === app.id ? "var(--accent)" : "var(--border)",
                  }}
                  onClick={() => setSelectedOrgId(app.id)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>{app.displayName || app.name}</strong>
                    <span className="badge badge-trial">{app.status}</span>
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                    {app.orgType} • KYC: {app.kycStatus} ({app.kycDocuments.length} docs)
                  </div>
                </button>
              ))}
            </div>
          )}

          <label className="label">Inspect Any Tenant Organisation</label>
          <select className="select" value={selectedOrgId} onChange={(e) => setSelectedOrgId(e.target.value)}>
            {allOrgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.slug}) — {o.status}
              </option>
            ))}
          </select>
        </div>

        {detail && (
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div>
                <h3 style={{ margin: 0 }}>{detail.displayName || detail.name}</h3>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {detail.orgType} • Slug: <code>{detail.slug}</code> • GSTIN: {detail.gstin || "—"}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <span className="badge badge-trial">{detail.status}</span>
                <span className="badge">{detail.kycStatus}</span>
              </div>
            </div>

            {detail.closureReason && (
              <div className="error-box" style={{ fontSize: 12 }}>
                <strong>Closure Requested:</strong> {detail.closureReason} (Retention until {detail.retentionUntil?.slice(0, 10) || "N/A"})
              </div>
            )}

            <div className="grid-3">
              <input className="input" placeholder="Decision Reason / Audit Note" value={reason} onChange={(e) => setReason(e.target.value)} />
              <input className="input" placeholder="Support / Ticket Ref" value={referenceCode} onChange={(e) => setReferenceCode(e.target.value)} />
              <input className="input" type="number" min={1} max={90} value={trialDays} onChange={(e) => setTrialDays(Number(e.target.value))} title="Trial days on Approve" />
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => handleLifecycleAction("APPROVE")}>
                <CheckCircle2 size={13} /> Approve
              </button>
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => handleLifecycleAction("REQUEST_INFO")}>
                <ShieldAlert size={13} /> Request Info
              </button>
              <button type="button" className="btn btn-sm" disabled={busy} onClick={() => handleLifecycleAction("REACTIVATE")}>
                Reactivate
              </button>
              <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => handleLifecycleAction("SUSPEND")}>
                Suspend
              </button>
              <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => handleLifecycleAction("REJECT")}>
                <XCircle size={13} /> Reject
              </button>
              <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => handleLifecycleAction("CLOSE")}>
                Close Tenant
              </button>
            </div>
          </div>
        )}
      </div>

      {detail && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>KYC Documents ({detail.kycDocuments.length})</h3>
            {detail.kycDocuments.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No KYC documents uploaded by this tenant.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {detail.kycDocuments.map((doc) => (
                  <div key={doc.id} style={{ padding: 10, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>{doc.title}</strong>
                      <span className="badge badge-trial">{doc.status}</span>
                    </div>
                    <div style={{ color: "var(--text-muted)", marginBottom: 6 }}>
                      {doc.docType} • {doc.fileName}
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-sm" onClick={() => handleViewDoc(doc.id)}>
                        <Eye size={12} /> <Download size={12} /> Inspect File
                      </button>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => handleReviewDoc(doc.id, "APPROVED")}>
                        Approve
                      </button>
                      <button type="button" className="btn btn-sm" onClick={() => handleReviewDoc(doc.id, "ACTION_REQUIRED")}>
                        Request Re-upload
                      </button>
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => handleReviewDoc(doc.id, "REJECTED")}>
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}><Globe size={15} /> Tenant Domains &amp; Lifecycle Trail</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
              {detail.domains.map((dom) => (
                <div key={dom.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 8, border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}>
                  <div>
                    <strong>{dom.domain}</strong> ({dom.domainType})
                    <div style={{ color: "var(--text-muted)" }}>{dom.verificationStatus} • SSL: {dom.sslStatus}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {dom.verificationStatus === "VERIFIED" && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => handleDomainStatus(dom.id, "ACTIVE")}>
                        Activate
                      </button>
                    )}
                    {dom.verificationStatus === "ACTIVE" && (
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDomainStatus(dom.id, "DISABLED")}>
                        Disable
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Lifecycle History</div>
            {detail.lifecycleEvents.slice(0, 6).map((ev) => (
              <div key={ev.id} style={{ fontSize: 12, borderBottom: "1px solid var(--border)", padding: "4px 0", display: "flex", justifyContent: "space-between" }}>
                <span>{ev.fromStatus ? `${ev.fromStatus} → ${ev.toStatus}` : ev.toStatus}{ev.reason ? ` — ${ev.reason}` : ""}</span>
                <span style={{ color: "var(--text-muted)" }}>{new Date(ev.createdAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
