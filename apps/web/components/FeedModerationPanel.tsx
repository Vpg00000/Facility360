"use client";

import { useEffect, useState } from "react";
import { CheckCircle, Flag, Settings, XCircle } from "lucide-react";
import { apiRequest } from "../lib/api";

interface PendingPost {
  id: string;
  postType: string;
  content: string | null;
  createdAt: string;
  author: { id: string; profile: { fullName: string } | null };
  _count: { reports: number };
}

interface ReportRow {
  id: string;
  reason: string;
  status: string;
  detail: string | null;
  createdAt: string;
  post: { id: string; content: string | null; postType: string; authorId: string };
  reporter: { id: string; profile: { fullName: string } | null };
}

interface FeedSettings {
  moderationPolicy: string;
  allowResidentPosts: boolean;
  allowPhotoPosts: boolean;
  allowVideoPosts: boolean;
  allowComments: boolean;
  allowReactions: boolean;
  autoFlagReportCount: number;
  birthdayPostsEnabled: boolean;
  anniversaryPostsEnabled: boolean;
}

export function FeedModerationPanel({
  token,
  tenantId,
  propertyId,
}: {
  token: string;
  tenantId: string;
  propertyId: string;
}) {
  const [tab, setTab] = useState<"pending" | "reports" | "settings">("pending");
  const [pending, setPending] = useState<PendingPost[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [settings, setSettings] = useState<FeedSettings | null>(null);
  const [settingsForm, setSettingsForm] = useState<FeedSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const auth = { token, tenantId };

  const load = async () => {
    setLoading(true);
    try {
      const [pend, reps, cfg] = await Promise.all([
        apiRequest<PendingPost[]>(`/community/feed/moderation/pending?propertyId=${propertyId}`, auth),
        apiRequest<ReportRow[]>(`/community/feed/moderation/reports?propertyId=${propertyId}&status=PENDING`, auth),
        apiRequest<FeedSettings>(`/community/feed/settings?propertyId=${propertyId}`, auth),
      ]);
      setPending(pend);
      setReports(reps);
      setSettings(cfg);
      setSettingsForm(cfg);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [propertyId]);

  const moderatePost = async (postId: string, action: string) => {
    try {
      await apiRequest(`/community/feed/${postId}/moderate`, {
        method: "POST", body: { action }, ...auth,
      });
      setNotice(`Post ${action.toLowerCase()}d.`);
      setPending((prev) => prev.filter((p) => p.id !== postId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    }
  };

  const reviewReport = async (reportId: string, postId: string, action: string) => {
    try {
      await apiRequest(`/community/feed/moderation/reports/${reportId}`, {
        method: "PATCH", body: { action }, ...auth,
      });
      if (action === "ACTION_TAKEN") {
        await apiRequest(`/community/feed/${postId}/moderate`, {
          method: "POST", body: { action: "REMOVE" }, ...auth,
        });
      }
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      setNotice("Report reviewed.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review failed");
    }
  };

  const saveSettings = async () => {
    if (!settingsForm) return;
    try {
      await apiRequest("/community/feed/settings", {
        method: "POST",
        body: { ...settingsForm, propertyId },
        ...auth,
      });
      setSettings(settingsForm);
      setNotice("Feed settings saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    }
  };

  if (loading) return <div className="card" style={{ textAlign: "center", padding: 24, color: "var(--text-muted)" }}>Loading moderation panel...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      <div style={{ display: "flex", gap: 8 }}>
        {(["pending", "reports", "settings"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`btn btn-sm ${tab === t ? "btn-primary" : ""}`}
            onClick={() => setTab(t)}
          >
            {t === "pending" && <><CheckCircle size={13} /> Pending ({pending.length})</>}
            {t === "reports" && <><Flag size={13} /> Reports ({reports.length})</>}
            {t === "settings" && <><Settings size={13} /> Feed Settings</>}
          </button>
        ))}
      </div>

      {tab === "pending" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Posts Awaiting Approval</h3>
          {pending.length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontSize: 13 }}>No posts pending approval.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {pending.map((post) => (
                <div
                  key={post.id}
                  className="card"
                  style={{ background: "var(--bg)", display: "flex", gap: 12, alignItems: "flex-start" }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, color: "var(--accent)", fontWeight: 700, marginBottom: 4 }}>
                      {post.postType} · {post.author.profile?.fullName ?? "Member"}
                    </div>
                    <div style={{ fontSize: 13 }}>{post.content ?? "(No text)"}</div>
                    {post._count.reports > 0 && (
                      <div style={{ fontSize: 11, color: "var(--warning)", marginTop: 4 }}>
                        ⚠ {post._count.reports} report(s) already filed
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => moderatePost(post.id, "APPROVE")}
                    >
                      <CheckCircle size={13} /> Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => moderatePost(post.id, "REJECT")}
                    >
                      <XCircle size={13} /> Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "reports" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Pending Content Reports</h3>
          {reports.length === 0 ? (
            <div style={{ color: "var(--text-muted)", fontSize: 13 }}>No pending reports.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Reported Post</th>
                    <th>Reason</th>
                    <th>Reported By</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div style={{ fontSize: 12, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {r.post.content ?? "(No text)"} <span className="badge">{r.post.postType}</span>
                        </div>
                      </td>
                      <td><span className="badge badge-warn">{r.reason}</span></td>
                      <td style={{ fontSize: 12 }}>{r.reporter.profile?.fullName ?? "Member"}</td>
                      <td style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => reviewReport(r.id, r.post.id, "ACTION_TAKEN")}
                        >
                          Remove Post
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => reviewReport(r.id, r.post.id, "DISMISSED")}
                        >
                          Dismiss
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "settings" && settingsForm && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Community Feed Configuration</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
            <div>
              <label className="label">Moderation Policy</label>
              <select
                className="select"
                value={settingsForm.moderationPolicy}
                onChange={(e) => setSettingsForm({ ...settingsForm, moderationPolicy: e.target.value })}
              >
                <option value="POST_AND_REPORT">Post &amp; Report (Corporate default)</option>
                <option value="PRE_APPROVAL">Pre-Approval (Residential default)</option>
              </select>
            </div>
            <div>
              <label className="label">Auto-flag after N reports</label>
              <input
                type="number"
                className="input"
                min={1}
                max={20}
                value={settingsForm.autoFlagReportCount}
                onChange={(e) => setSettingsForm({ ...settingsForm, autoFlagReportCount: Number(e.target.value) })}
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10, marginTop: 16 }}>
            {[
              ["allowResidentPosts", "Allow Resident Posts"],
              ["allowPhotoPosts", "Allow Photo Posts"],
              ["allowVideoPosts", "Allow Video Posts"],
              ["allowComments", "Allow Comments"],
              ["allowReactions", "Allow Reactions"],
              ["birthdayPostsEnabled", "Birthday Celebration Posts"],
              ["anniversaryPostsEnabled", "Anniversary Posts"],
            ].map(([key, label]) => (
              <label key={key} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={(settingsForm as any)[key]}
                  onChange={(e) => setSettingsForm({ ...settingsForm, [key]: e.target.checked } as any)}
                />
                {label}
              </label>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ marginTop: 16 }}
            onClick={saveSettings}
          >
            Save Feed Settings
          </button>
        </div>
      )}
    </div>
  );
}
