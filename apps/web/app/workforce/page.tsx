"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  ClipboardCheck,
  Clock,
  QrCode,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { PageLoader, ResponsiveTable } from "../../components/ui";
import { MediaPicker } from "../../components/MediaPicker";
import { MediaGallery } from "../../components/MediaGallery";

const NAV: NavItem[] = [
  { id: "attendance", label: "Shift & Attendance", icon: <Clock size={16} /> },
  { id: "work-orders", label: "My Work Orders", icon: <Wrench size={16} /> },
  { id: "housekeeping", label: "Housekeeping Zones", icon: <CheckSquare size={16} /> },
  { id: "assets", label: "Asset QR Scanner", icon: <QrCode size={16} /> },
  { id: "patrol", label: "Patrols & SOS", icon: <ShieldAlert size={16} /> },
];

export default function WorkforcePage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("attendance");

  // Deep-link support: /page?tab=<id> opens a specific tab (used by global search).
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t) setTab(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [properties, setProperties] = useState<Array<{ id: string; name: string }>>([]);
  const [shifts, setShifts] = useState<Array<{ id: string; name: string; startTime: string; endTime: string }>>([]);
  const [attendance, setAttendance] = useState<Array<{ id: string; checkInAt: string; checkOutAt: string | null; status: string; withinGeofence: boolean; employee: { employeeCode: string; user: { profile: { fullName: string } | null } } }>>([]);
  const [workOrders, setWorkOrders] = useState<Array<{ id: string; woNumber: string; title: string; priority: string; status: string; labourMinutes: number }>>([]);
  const [zones, setZones] = useState<Array<{ id: string; name: string; floorLabel: string; checklistTemplateJson: string[]; logs: Array<{ id: string; status: string; qualityScore: number | null }> }>>([]);
  const [sosEvents, setSosEvents] = useState<Array<{ id: string; locationLabel: string; message: string; status: string }>>([]);

  const [assetQr, setAssetQr] = useState("F360-AST-HVAC01");
  const [assetResult, setAssetResult] = useState<{ name: string; category: string; locationLabel: string; amcVendorName: string | null; qrToken: string } | null>(null);
  const [patrolQr, setPatrolQr] = useState("F360-PTL-GATE1");

  const activePropId = properties[0]?.id ?? "";

  const loadAll = async () => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const props = await apiRequest<typeof properties>("/properties", { token, tenantId });
      setProperties(props);
      const [sh, att, wos, zn, sos] = await Promise.all([
        apiRequest<typeof shifts>("/workforce/shifts", { token, tenantId }).catch(() => []),
        apiRequest<typeof attendance>("/workforce/attendance", { token, tenantId }).catch(() => []),
        apiRequest<typeof workOrders>("/work-orders", { token, tenantId }).catch(() => []),
        apiRequest<typeof zones>("/housekeeping/zones", { token, tenantId }).catch(() => []),
        apiRequest<typeof sosEvents>("/operations-security/sos", { token, tenantId }).catch(() => []),
      ]);
      setShifts(sh);
      setAttendance(att);
      setWorkOrders(wos);
      setZones(zn);
      setSosEvents(sos);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workforce console");
    }
  };

  useEffect(() => {
    if (!loading && !token) router.push("/login");
    else if (token && tenantId) void loadAll();
  }, [loading, token, tenantId]);

  if (loading || !me) return <PageLoader label="Loading Workforce Console…" />;

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  const isSupervisor = me.roles.some((r) => ["SITE_SUPERVISOR", "PROPERTY_MANAGER", "ORG_OWNER"].includes(r));

  return (
    <PortalShell
      portalTitle="Workforce & Field Operations"
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      {tab === "attendance" && (
        <>
          <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <h2 style={{ margin: "0 0 4px" }}>{me.user.fullName}</h2>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Active Site: {properties[0]?.name ?? "Assigned Site"} &bull; Shift: {shifts[0]?.name ?? "Standard"}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!activePropId}
              onClick={() =>
                void (async () => {
                  const coords = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
                    if (!("geolocation" in navigator)) return resolve(null);
                    navigator.geolocation.getCurrentPosition(
                      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                      () => resolve(null),
                      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
                    );
                  });
                  if (coords) {
                    void runAction(
                      () =>
                        apiRequest("/workforce/attendance/check-in", {
                          method: "POST",
                          token,
                          tenantId,
                          body: {
                            propertyId: activePropId,
                            shiftId: shifts[0]?.id,
                            geoLat: coords.lat,
                            geoLng: coords.lng,
                            verificationMethod: "GEO",
                          },
                        }),
                      "Geofenced shift check-in recorded."
                    );
                  } else {
                    setError("Location unavailable or permission denied — use supervisor-assisted check-in instead.");
                  }
                })()
              }
            >
              <Clock size={15} /> Geo Check-In Now
            </button>
            <button
              type="button"
              className="btn"
              disabled={!activePropId}
              onClick={() =>
                void runAction(
                  () =>
                    apiRequest("/workforce/attendance/check-in", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId: activePropId,
                        shiftId: shifts[0]?.id,
                        verificationMethod: "MANUAL",
                      },
                    }),
                  "Manual check-in recorded (not geofence-verified)."
                )
              }
            >
              Manual Check-In
            </button>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Recent Shift Attendance</h3>
            <ResponsiveTable
              rows={attendance}
              rowKey={(a) => a.id}
              emptyMessage="No attendance records yet."
              columns={[
                { key: "employee", label: "Employee", primary: true, render: (a) => <strong>{a.employee.user.profile?.fullName ?? a.employee.employeeCode}</strong> },
                { key: "checkin", label: "Check In", render: (a) => new Date(a.checkInAt).toLocaleString("en-IN") },
                { key: "geofence", label: "Geofence", render: (a) => <span className={`badge ${a.withinGeofence ? "badge-active" : "badge-warn"}`}>{a.withinGeofence ? "Inside Site" : "Out of Fence"}</span> },
                { key: "status", label: "Status", render: (a) => <span className="badge">{a.status}</span> },
                {
                  key: "action", label: "Action",
                  render: (a) =>
                    !a.checkOutAt ? (
                      <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/workforce/attendance/${a.id}/check-out`, { method: "POST", token, tenantId }), "Checked out of shift.")}>Check Out</button>
                    ) : null,
                },
              ]}
            />
          </div>
        </>
      )}

      {tab === "work-orders" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Work Orders Queue</h3>
          <ResponsiveTable
            rows={workOrders}
            rowKey={(wo) => wo.id}
            emptyMessage="No work orders assigned."
            columns={[
              { key: "wo", label: "WO #", primary: true, render: (wo) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{wo.woNumber}</span> <strong>{wo.title}</strong><MediaGallery auth={{ token, tenantId }} entityType="work_orders" entityId={wo.id} maxItems={3} /></> },
              { key: "priority", label: "Priority", render: (wo) => <span className="badge badge-warn">{wo.priority}</span> },
              { key: "status", label: "Status", render: (wo) => <span className="badge badge-trial">{wo.status}</span> },
              {
                key: "action", label: "Action",
                render: (wo) => (
                  <span style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                    {(wo.status === "OPEN" || wo.status === "ASSIGNED") && (
                      <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/work-orders/${wo.id}`, { method: "PATCH", token, tenantId, body: { status: "IN_PROGRESS" } }), "Work order started.")}>Start</button>
                    )}
                    {wo.status === "IN_PROGRESS" && (
                      <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      <MediaPicker auth={{ token, tenantId }} category="WORK_ORDER_EVIDENCE" entityType="work_orders" entityId={wo.id} maxFiles={3} />
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                        const minsRaw = window.prompt("Labour minutes spent:", "30");
                        const labourMinutes = minsRaw ? Number.parseInt(minsRaw, 10) : NaN;
                        if (!Number.isInteger(labourMinutes) || labourMinutes < 0) { setError("Enter labour minutes as a non-negative whole number."); return; }
                        const notes = window.prompt("Completion notes (what was done):", "");
                        if (!notes?.trim()) { setError("Completion notes are required."); return; }
                        void runAction(() => apiRequest(`/work-orders/${wo.id}`, { method: "PATCH", token, tenantId, body: { status: "PENDING_VERIFICATION", labourMinutes, completionNotes: notes.trim() } }), "Submitted for supervisor verification.");
                      }}>Submit Proof</button>
                      </span>
                    )}
                    {isSupervisor && wo.status === "PENDING_VERIFICATION" && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                        const notes = window.prompt("Verification notes (required):", "");
                        if (!notes?.trim()) { setError("Verification notes are required."); return; }
                        void runAction(() => apiRequest(`/work-orders/${wo.id}`, { method: "PATCH", token, tenantId, body: { status: "COMPLETED", completionNotes: notes.trim() } }), "Work order verified & completed.");
                      }}>Verify &amp; Close</button>
                    )}
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === "housekeeping" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}><ClipboardCheck size={16} /> Daily Cleaning Zones</h3>
          {zones.map((z) => {
            const latestLog = z.logs[0];
            return (
              <div key={z.id} className="card" style={{ background: "var(--bg)", marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <div>
                    <strong>{z.name}</strong> ({z.floorLabel})
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Checklist: {Array.isArray(z.checklistTemplateJson) ? z.checklistTemplateJson.join(" • ") : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest("/housekeeping/logs", {
                              method: "POST",
                              token,
                              tenantId,
                              body: {
                                zoneId: z.id,
                                checklistResults: (z.checklistTemplateJson || []).map((task) => ({
                                  task,
                                  completed: true,
                                })),
                              },
                            }),
                          "Housekeeping checklist submitted."
                        )
                      }
                    >
                      Complete Checklist
                    </button>
                    {isSupervisor && latestLog?.status === "COMPLETED" && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const raw = window.prompt("Quality score 1–100:", "90");
                          const score = raw ? Number.parseInt(raw, 10) : NaN;
                          if (!Number.isInteger(score) || score < 1 || score > 100) { setError("Enter a quality score between 1 and 100."); return; }
                          const notes = window.prompt("Inspection notes:", "") ?? "";
                          void runAction(
                            () =>
                              apiRequest(`/housekeeping/logs/${latestLog.id}/verify`, {
                                method: "PATCH",
                                token,
                                tenantId,
                                body: { qualityScore: score, notes: notes || undefined },
                              }),
                            `Zone QA verified (${score}/100).`
                          );
                        }}
                      >
                        Verify QA
                      </button>
                    )}
                  </div>
                </div>
                {latestLog && (
                  <div style={{ fontSize: 12, marginTop: 8, color: "var(--accent)" }}>
                    Latest Log: {latestLog.status} {latestLog.qualityScore ? `• QA Score: ${latestLog.qualityScore}/100` : ""}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "assets" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Asset QR Lookup</h3>
          <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
            <input className="input" style={{ maxWidth: 280 }} value={assetQr} onChange={(e) => setAssetQr(e.target.value)} placeholder="F360-AST-..." />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                void runAction(async () => {
                  const res = await apiRequest<typeof assetResult>(`/assets/qr/${encodeURIComponent(assetQr.trim())}`, { token, tenantId });
                  setAssetResult(res);
                }, "Asset loaded.")
              }
            >
              Scan QR
            </button>
          </div>
          {assetResult && (
            <div className="card" style={{ background: "var(--bg)" }}>
              <strong>{assetResult.name}</strong> ({assetResult.category})
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
                Location: {assetResult.locationLabel} &bull; AMC: {assetResult.amcVendorName ?? "None"}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "patrol" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Guard Patrol QR Check-In &amp; Live SOS</h3>
          <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            <input className="input" style={{ maxWidth: 280 }} value={patrolQr} onChange={(e) => setPatrolQr(e.target.value)} placeholder="F360-PTL-..." />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const notes = window.prompt("Patrol observation notes:", "");
                void runAction(
                  () => apiRequest(`/operations-security/patrols/scan/${encodeURIComponent(patrolQr.trim())}`, { method: "POST", token, tenantId, body: { notes: notes?.trim() || undefined } }),
                  "Patrol checkpoint verified!"
                );
              }}
            >
              Verify Patrol Checkpoint
            </button>
          </div>

          <strong style={{ fontSize: 13 }}>SOS Alerts Feed</strong>
          {sosEvents.map((s) => (
            <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <div>
                <strong>{s.locationLabel}</strong> — {s.message}
              </div>
              <span className={`badge ${s.status === "ACTIVE" ? "badge-danger" : "badge-active"}`}>{s.status}</span>
            </div>
          ))}
        </div>
      )}
    </PortalShell>
  );
}
