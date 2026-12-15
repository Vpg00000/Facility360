"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Laptop, LogOut, MailCheck, PhoneCall, ShieldAlert, Trash2 } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";

interface SessionRow {
  id: string;
  deviceName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  authMethod: string;
  mfaCompletedAt: string | null;
  lastActivityAt: string;
  createdAt: string;
  status: string;
  isCurrent: boolean;
}

interface SecurityEventsPayload {
  audits: Array<{ id: string; action: string; entityType: string; ipAddress: string | null; createdAt: string }>;
  logins: Array<{ id: string; success: boolean; reason: string | null; ipAddress: string | null; createdAt: string }>;
}

export function AccountSecurityPanel() {
  const router = useRouter();
  const { token, tenantId, me, refreshMe, logoutAll } = useSession();

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [events, setEvents] = useState<SecurityEventsPayload | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deviceNameDraft, setDeviceNameDraft] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [pwdMsg, setPwdMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [secError, setSecError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadSecurity = async () => {
    if (!token) return;
    setSecError(null);
    try {
      const [sessList, evData] = await Promise.all([
        apiRequest<SessionRow[]>("/auth/sessions", { token, tenantId }),
        apiRequest<SecurityEventsPayload>("/auth/security-events", { token, tenantId }),
      ]);
      setSessions(sessList);
      setEvents(evData);
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Could not load sessions & security activity");
    }
  };

  useEffect(() => {
    if (token) void loadSecurity();
  }, [token]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPwdMsg(null);
    if (newPassword !== confirmPassword) {
      setPwdMsg({ ok: false, text: "New passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      await apiRequest("/auth/change-password", {
        method: "POST",
        token,
        tenantId,
        body: { currentPassword, newPassword, revokeOtherSessions: revokeOthers },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwdMsg({ ok: true, text: "Password updated cleanly." });
      await loadSecurity();
    } catch (err) {
      setPwdMsg({ ok: false, text: err instanceof Error ? err.message : "Password change failed" });
    } finally {
      setBusy(false);
    }
  };

  const handleStartEmailVerify = async () => {
    if (!token) return;
    setEmailMsg(null);
    setSecError(null);
    try {
      const res = await apiRequest<{
        alreadyVerified?: boolean;
        deliveryStatus?: string;
        devActionUrl?: string;
      }>("/auth/email-verification/start", {
        method: "POST",
        token,
        body: {},
      });
      if (res.alreadyVerified) {
        setEmailMsg("Your email is already verified.");
      } else {
        setEmailMsg(
          res.devActionUrl
            ? `SMTP unconfigured in dev. Verification link: ${res.devActionUrl}`
            : "Verification link sent to your email address."
        );
      }
      await refreshMe();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Email verification request failed");
    }
  };

  const handleSaveDeviceName = async (sessionId: string) => {
    if (!token || !deviceNameDraft.trim()) return;
    try {
      await apiRequest(`/auth/sessions/${sessionId}/device`, {
        method: "PATCH",
        token,
        body: { deviceName: deviceNameDraft.trim() },
      });
      setEditingId(null);
      setDeviceNameDraft("");
      await loadSecurity();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Could not rename device");
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    if (!token) return;
    try {
      await apiRequest(`/auth/sessions/${sessionId}`, { method: "DELETE", token });
      await loadSecurity();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Could not revoke session");
    }
  };

  const handleRevokeOtherSessions = async () => {
    if (!token) return;
    try {
      await apiRequest("/auth/sessions/revoke-other", { method: "POST", token, body: {} });
      await loadSecurity();
    } catch (err) {
      setSecError(err instanceof Error ? err.message : "Could not revoke other sessions");
    }
  };

  const handleLogoutAllDevices = async () => {
    await logoutAll();
    router.push("/login?reason=session_expired");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 24 }}>
      {secError && <div className="error-box">{secError}</div>}

      {/* Verification Status & Change Password */}
      <div className="grid-2">
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Identity Verification Status</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div>
                <div><strong>Email:</strong> {me?.user.email}</div>
                <div style={{ marginTop: 4 }}>
                  {me?.user.emailVerified ? (
                    <span className="badge badge-active"><CheckCircle2 size={12} /> Verified</span>
                  ) : (
                    <span className="badge badge-trial">Not Verified</span>
                  )}
                </div>
              </div>
              {!me?.user.emailVerified && (
                <button type="button" className="btn btn-sm" onClick={handleStartEmailVerify}>
                  <MailCheck size={13} /> Verify Email
                </button>
              )}
            </div>

            {emailMsg && <div className="success-box" style={{ fontSize: 12, wordBreak: "break-all" }}>{emailMsg}</div>}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, paddingTop: 10, borderTop: "1px solid var(--border)", flexWrap: "wrap" }}>
              <div>
                <div><strong>Phone:</strong> {me?.user.phone || "Not configured"}</div>
                <div style={{ marginTop: 4 }}>
                  {me?.user.phoneVerified ? (
                    <span className="badge badge-active"><CheckCircle2 size={12} /> Verified</span>
                  ) : (
                    <span className="badge badge-trial">Not Verified</span>
                  )}
                </div>
              </div>
              <Link href="/verify-phone" className="btn btn-sm">
                <PhoneCall size={13} /> {me?.user.phoneVerified ? "Update Phone" : "Verify Phone"}
              </Link>
            </div>
          </div>
        </section>

        <section className="card">
          <h3 style={{ marginTop: 0 }}><KeyRound size={15} /> Change Password</h3>
          <form onSubmit={handleChangePassword} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input
              className="input"
              type="password"
              placeholder="Current Password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <input
              className="input"
              type="password"
              placeholder="New Password or Passphrase (10+ chars)"
              required
              minLength={10}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <input
              className="input"
              type="password"
              placeholder="Confirm New Password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={revokeOthers}
                onChange={(e) => setRevokeOthers(e.target.checked)}
              />
              Sign out all other active devices immediately
            </label>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                {busy ? "Updating…" : "Update Password"}
              </button>
              {pwdMsg && (
                <span style={{ fontSize: 12, color: pwdMsg.ok ? "var(--success)" : "var(--danger)" }}>
                  {pwdMsg.text}
                </span>
              )}
            </div>
          </form>
        </section>
      </div>

      {/* Active Sessions & Devices */}
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0 }}><Laptop size={16} /> Active Sessions &amp; Devices</h3>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Refresh tokens remain isolated in HttpOnly cookies. Revoking a session terminates access immediately.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-sm" onClick={handleRevokeOtherSessions}>
              Sign Out Other Devices
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={handleLogoutAllDevices}>
              <LogOut size={13} /> Sign Out All Devices
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {sessions.map((s) => (
            <div
              key={s.id}
              style={{
                padding: 10,
                borderRadius: 8,
                border: "1px solid var(--border)",
                background: s.isCurrent ? "var(--bg)" : "transparent",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 8,
                fontSize: 12,
              }}
            >
              <div>
                <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <strong>{s.deviceName || "Browser / API Session"}</strong>
                  {s.isCurrent && <span className="badge badge-active">Current Session</span>}
                  <span className={`badge ${s.status === "ACTIVE" ? "badge-active" : "badge-trial"}`}>{s.status}</span>
                  {s.mfaCompletedAt && <span className="badge">MFA Verified</span>}
                </div>
                <div style={{ color: "var(--text-muted)", marginTop: 3 }}>
                  Method: {s.authMethod} • IP: {s.ipAddress || "Unknown"} • Last Active: {new Date(s.lastActivityAt).toLocaleString("en-IN")}
                </div>
                {s.userAgent && (
                  <div style={{ color: "var(--text-muted)", fontSize: 11, maxWidth: 620, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {s.userAgent}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {editingId === s.id ? (
                  <>
                    <input
                      className="input"
                      style={{ width: 160, padding: "4px 8px", fontSize: 12 }}
                      placeholder="Device nickname"
                      value={deviceNameDraft}
                      onChange={(e) => setDeviceNameDraft(e.target.value)}
                    />
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSaveDeviceName(s.id)}>
                      Save
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setEditingId(s.id);
                      setDeviceNameDraft(s.deviceName || "");
                    }}
                  >
                    Rename
                  </button>
                )}
                {s.status === "ACTIVE" && !s.isCurrent && (
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => handleRevokeSession(s.id)}>
                    <Trash2 size={12} /> Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Security Events */}
      <section className="card">
        <h3 style={{ marginTop: 0 }}><ShieldAlert size={15} /> Recent Account Security Activity</h3>
        {!events || (events.logins.length === 0 && events.audits.length === 0) ? (
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No security activity recorded yet.</div>
        ) : (
          <div className="grid-2">
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Sign-In Attempts</div>
              {events.logins.slice(0, 8).map((l) => (
                <div key={l.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "5px 0", borderBottom: "1px solid var(--border)" }}>
                  <span>
                    <span className={`badge ${l.success ? "badge-active" : "badge-trial"}`}>{l.success ? "OK" : "FAIL"}</span>{" "}
                    {l.reason || "Authenticated"} ({l.ipAddress || "—"})
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>{new Date(l.createdAt).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Security Events</div>
              {events.audits.slice(0, 8).map((a) => (
                <div key={a.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "5px 0", borderBottom: "1px solid var(--border)" }}>
                  <span><span className="badge">{a.action}</span></span>
                  <span style={{ color: "var(--text-muted)" }}>{new Date(a.createdAt).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
