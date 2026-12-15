"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Eye, ShieldCheck } from "lucide-react";
import { apiRequest } from "../lib/api";

interface OrgMember {
  id: string;
  user: {
    id: string;
    email: string;
    status: string;
    profile?: { fullName: string } | null;
  };
}

interface PrivacyRequest {
  id: string;
  subjectUserId: string;
  actorUserId: string;
  requestType: string;
  status: string;
  reason: string | null;
  retentionNote: string | null;
  createdAt: string;
}

/**
 * DPDP administration: lists privacy requests and executes user
 * anonymisation. Anonymisation is irreversible — the UI requires an
 * explicit reason, a confirmation checkbox, and a second confirm dialog.
 */
export function DpdpAdminPanel({
  token,
  tenantId,
  onNotice,
  onError,
}: {
  token: string;
  tenantId: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [requests, setRequests] = useState<PrivacyRequest[]>([]);
  const [targetUserId, setTargetUserId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [m, r] = await Promise.all([
      apiRequest<OrgMember[]>("/organisations/members", { token, tenantId }).catch(() => [] as OrgMember[]),
      apiRequest<PrivacyRequest[]>("/enterprise/dpdp/requests", { token, tenantId }).catch(() => [] as PrivacyRequest[]),
    ]);
    setMembers(m);
    setRequests(r);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, tenantId]);

  const handleAnonymise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId || !reason.trim() || !confirmed) return;
    if (!window.confirm("Anonymise this user permanently? Personal identifiers will be irreversibly removed. Statutory records are retained.")) return;
    setBusy(true);
    onError("");
    try {
      await apiRequest(`/enterprise/dpdp/anonymise-user/${targetUserId}`, {
        method: "POST",
        token,
        tenantId,
        body: { reason: reason.trim() },
      });
      onNotice("User anonymised. A DPDP privacy request and audit entry were recorded.");
      setTargetUserId("");
      setReason("");
      setConfirmed(false);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Anonymisation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h3 style={{ marginTop: 0 }}>
        <ShieldCheck size={16} style={{ verticalAlign: "middle" }} /> DPDP Administration — Privacy Requests &amp; Anonymisation
      </h3>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
        <form onSubmit={handleAnonymise} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Subject member</label>
          <select className="select" required value={targetUserId} onChange={(e) => setTargetUserId(e.target.value)}>
            <option value="">Select a member…</option>
            {members.map((m) => (
              <option key={m.user.id} value={m.user.id}>
                {m.user.profile?.fullName ?? m.user.email} — {m.user.email}
              </option>
            ))}
          </select>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Reason / authority reference</label>
          <textarea
            className="input"
            rows={3}
            required
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. DPDP erasure request received via email on 2026-01-10, verified identity."
          />
          <label style={{ fontSize: 12, display: "flex", gap: 8, alignItems: "flex-start" }}>
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} style={{ marginTop: 3 }} />
            <span>
              I understand anonymisation is <strong>irreversible</strong>. Personal identifiers (email, phone,
              name, sessions) will be permanently removed; statutory invoices, tax snapshots and audit trails are retained.
            </span>
          </label>
          <button type="submit" className="btn btn-sm btn-danger" disabled={busy || !confirmed || !reason.trim() || !targetUserId}>
            {busy ? "Anonymising…" : "Anonymise User (Irreversible)"}
          </button>
        </form>

        <div>
          <h4 style={{ margin: "0 0 8px", fontSize: 13 }}>
            <Eye size={13} style={{ verticalAlign: "middle" }} /> Privacy request history ({requests.length})
          </h4>
          <div style={{ maxHeight: 260, overflowY: "auto" }}>
            {requests.length === 0 ? (
              <p style={{ fontSize: 12, color: "var(--text-muted)" }}>No privacy requests recorded yet.</p>
            ) : (
              requests.map((r) => (
                <div key={r.id} style={{ fontSize: 12, paddingBlock: 6, borderBottom: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong>{r.requestType}</strong>
                    <span className="badge badge-active">{r.status}</span>
                  </div>
                  <div style={{ color: "var(--text-muted)" }}>
                    Subject {r.subjectUserId.slice(0, 8)}… · {new Date(r.createdAt).toLocaleString("en-IN")}
                  </div>
                  {r.reason && <div>{r.reason}</div>}
                  {r.retentionNote && (
                    <div style={{ color: "var(--text-muted)", fontStyle: "italic" }}>
                      <AlertTriangle size={11} style={{ verticalAlign: "middle" }} /> {r.retentionNote}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
