"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, FileCheck2, ShieldCheck, Trash2, Upload } from "lucide-react";
import { KycDocumentType } from "@facility360/shared-types";
import { apiRequest } from "../../lib/api";
import { uploadMedia } from "../../lib/media";
import { useSession } from "../../lib/session";
import { PageLoader } from "../../components/ui";
import { resolvePostLoginRoute } from "../../lib/auth-routing";
import { PortalGuard, canViewOnboardingStatus } from "../../components/PortalGuard";

interface KycDocRow {
  id: string;
  docType: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  reviewNotes: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

interface OnboardingStatusPayload {
  organisation: {
    id: string;
    name: string;
    displayName: string | null;
    slug: string;
    orgType: string;
    status: string;
    kycStatus: string;
    verifiedAt: string | null;
    closureRequestedAt: string | null;
    retentionUntil: string | null;
  };
  recommendedKycDocs: string[];
  kycDocuments: KycDocRow[];
  lifecycleEvents: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    referenceCode: string | null;
    createdAt: string;
  }>;
  domains: Array<{
    id: string;
    domain: string;
    domainType: string;
    verificationStatus: string;
    sslStatus: string;
    isPrimary: boolean;
  }>;
}

export default function OnboardingStatusPage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [data, setData] = useState<OnboardingStatusPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [docType, setDocType] = useState<string>(KycDocumentType.CERTIFICATE_OF_INCORPORATION);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const res = await apiRequest<OnboardingStatusPayload>("/organisations/current/onboarding-status", {
        token,
        tenantId,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load onboarding status");
    }
  };

  useEffect(() => {
    if (!loading && !token) {
      router.push("/login");
    } else if (token && tenantId) {
      void load();
    }
  }, [loading, token, tenantId]);

  const handleUploadKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId || !file) return;
    setError(null);
    setNotice(null);
    setUploading(true);
    try {
      const uploaded = await uploadMedia(
        file,
        { token, tenantId },
        {
          category: "ORG_KYC_DOCUMENT",
          entityType: "organisation_kyc_documents",
          entityId: tenantId,
        }
      );
      await apiRequest("/organisations/kyc-documents", {
        method: "POST",
        token,
        tenantId,
        body: {
          docType,
          title: title.trim() || file.name,
          mediaAttachmentId: uploaded.mediaAttachmentId,
          objectKey: uploaded.objectKey,
          fileName: file.name,
          mimeType: file.type || "application/pdf",
          sizeBytes: file.size,
        },
      });
      setTitle("");
      setFile(null);
      setNotice("KYC document uploaded & submitted for review.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "KYC upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (docId: string) => {
    if (!token || !tenantId) return;
    try {
      const res = await apiRequest<{ url: string }>(`/organisations/kyc-documents/${docId}/download`, {
        token,
        tenantId,
      });
      window.open(res.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate download link");
    }
  };

  const handleDelete = async (docId: string) => {
    if (!token || !tenantId) return;
    try {
      await apiRequest(`/organisations/kyc-documents/${docId}`, {
        method: "DELETE",
        token,
        tenantId,
      });
      setNotice("KYC document removed.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  if (loading || !me) return <PageLoader label="Loading onboarding status..." />;

  const homeRoute = resolvePostLoginRoute({
    isPlatformUser: me.user.isPlatformUser,
    roles: me.roles,
  });

  if (!canViewOnboardingStatus(me)) {
    return (
      <PortalGuard
        requiredAnyPermissions={[
          "org:kyc:manage",
          "org:profile:read",
          "org:settings:manage",
          "org:subscription:read",
          "org:members:manage",
        ]}
        title="Onboarding status is for administrators"
        description="Organisation onboarding and KYC status is restricted to organisation and platform administrators."
      >
        <div />
      </PortalGuard>
    );
  }

  return (
    <main className="shell" style={{ maxWidth: 960 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <Link href={homeRoute} className="btn btn-sm">
          <ArrowLeft size={14} /> {me.user.isPlatformUser ? "Back to Super Admin" : "Back to Workspace"}
        </Link>
        <span className="badge badge-trial">{data?.organisation.status ?? (tenantId ? "LOADING" : "NO ACTIVE TENANT")}</span>
      </div>

      {!tenantId && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3 style={{ marginTop: 0 }}>No Organisation Selected</h3>
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>
            {me.user.isPlatformUser
              ? "Platform accounts do not belong to a customer organisation. Use Super Admin → Applications & KYC to inspect tenant onboarding applications."
              : "You do not currently have an active organisation selected."}
          </p>
        </div>
      )}

      {error && <div className="error-box" style={{ marginBottom: 14 }}>{error}</div>}
      {notice && <div className="success-box" style={{ marginBottom: 14 }}>{notice}</div>}

      {data && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div>
                <h2 style={{ margin: 0 }}>{data.organisation.displayName || data.organisation.name}</h2>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
                  Type: {data.organisation.orgType} • Slug: <code>{data.organisation.slug}</code>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="badge badge-active">
                  <ShieldCheck size={12} /> Org: {data.organisation.status}
                </span>
                <span className="badge badge-trial">KYC: {data.organisation.kycStatus}</span>
              </div>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 12 }}>
              Recommended verification documents: <strong>{data.recommendedKycDocs.join(", ") || "Registration Proof"}</strong>
            </div>
          </div>

          <div className="grid-2">
            <form className="card" onSubmit={handleUploadKyc} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h3 style={{ margin: 0 }}><Upload size={15} /> Submit KYC Document</h3>
              <select className="select" value={docType} onChange={(e) => setDocType(e.target.value)}>
                {Object.values(KycDocumentType).map((dt) => (
                  <option key={dt} value={dt}>{dt.replace(/_/g, " ")}</option>
                ))}
              </select>
              <input
                className="input"
                placeholder="Document title (e.g. Certificate of Incorporation)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <input
                className="input"
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={uploading || !file}>
                {uploading ? "Uploading & Verifying..." : "Upload Encrypted KYC Document"}
              </button>
            </form>

            <div className="card">
              <h3 style={{ marginTop: 0 }}><FileCheck2 size={15} /> Submitted Documents</h3>
              {data.kycDocuments.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--text-muted)" }}>No KYC documents uploaded yet.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {data.kycDocuments.map((doc) => (
                    <div key={doc.id} className="card" style={{ padding: 10, background: "var(--bg)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{doc.title}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {doc.docType} • {doc.fileName} • {Math.round(doc.sizeBytes / 1024)} KB
                          </div>
                        </div>
                        <span className={`badge ${doc.status === "APPROVED" ? "badge-active" : "badge-trial"}`}>
                          {doc.status}
                        </span>
                      </div>
                      {(doc.reviewNotes || doc.rejectionReason) && (
                        <div style={{ fontSize: 12, marginTop: 6, color: "var(--warning)" }}>
                          {doc.rejectionReason || doc.reviewNotes}
                        </div>
                      )}
                      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                        <button type="button" className="btn btn-sm" onClick={() => handleDownload(doc.id)}>
                          <Download size={12} /> View Signed URL
                        </button>
                        {doc.status !== "APPROVED" && (
                          <button type="button" className="btn btn-sm" onClick={() => handleDelete(doc.id)}>
                            <Trash2 size={12} /> Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Lifecycle &amp; Verification History</h3>
            {data.lifecycleEvents.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>No lifecycle events recorded yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {data.lifecycleEvents.map((ev) => (
                  <div key={ev.id} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border)", paddingBottom: 8, fontSize: 13 }}>
                    <div>
                      <strong>{ev.fromStatus ? `${ev.fromStatus} → ${ev.toStatus}` : ev.toStatus}</strong>
                      {ev.reason && <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{ev.reason}</div>}
                    </div>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
