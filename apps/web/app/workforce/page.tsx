"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckSquare,
  ClipboardCheck,
  Clock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { WORKFORCE_ACCESS_PERMS, PortalGuard, hasAnyPerm } from "../../components/PortalGuard";
import { PageLoader, ResponsiveTable } from "../../components/ui";
import { MediaPicker } from "../../components/MediaPicker";
import { MediaGallery } from "../../components/MediaGallery";

const NAV: NavItem[] = [
  { id: "attendance", label: "Shift & Attendance", icon: <Clock size={16} /> },
  { id: "guard-console", label: "Guard Gate & Patrols", icon: <ShieldCheck size={16} /> },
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
  const [modalPrompt, setModalPrompt] = useState<{
    title: string;
    label: string;
    numLabel?: string;
    onConfirm: (text: string, num: number) => void;
  } | null>(null);
  const [modalText, setModalText] = useState("");
  const [modalNum, setModalNum] = useState("30");

  const [properties, setProperties] = useState<Array<{ id: string; name: string }>>([]);
  const [shifts, setShifts] = useState<Array<{ id: string; name: string; startTime: string; endTime: string }>>([]);
  const [attendance, setAttendance] = useState<Array<{ id: string; checkInAt: string; checkOutAt: string | null; status: string; withinGeofence: boolean; employee: { employeeCode: string; user: { profile: { fullName: string } | null } } }>>([]);
  const [workOrders, setWorkOrders] = useState<Array<{ id: string; woNumber: string; title: string; priority: string; status: string; labourMinutes: number }>>([]);
  const [zones, setZones] = useState<Array<{ id: string; name: string; floorLabel: string; checklistTemplateJson: string[]; logs: Array<{ id: string; status: string; qualityScore: number | null }> }>>([]);
  const [sosEvents, setSosEvents] = useState<Array<{ id: string; locationLabel: string; message: string; status: string }>>([]);

  const [assetQr, setAssetQr] = useState("F360-AST-HVAC01");
  const [assetResult, setAssetResult] = useState<{ name: string; category: string; locationLabel: string; amcVendorName: string | null; qrToken: string } | null>(null);
  const [patrolQr, setPatrolQr] = useState("F360-PTL-GATE1");

  // Prompt 08 Guard Gate & Patrol Console state
  const [secGates, setSecGates] = useState<Array<{ id: string; name: string; code: string; status: string }>>([]);
  const [secShifts, setSecShifts] = useState<Array<{ id: string; shiftType: string; status: string; gate?: { name: string } | null }>>([]);
  const [secRoutes, setSecRoutes] = useState<Array<{ id: string; name: string; patrolRouteCheckpoints?: Array<{ id: string; name: string; qrToken: string }> }>>([]);
  const [secEmergencies, setSecEmergencies] = useState<Array<{ id: string; emergencyType: string; locationLabel: string; message: string; status: string }>>([]);
  const [secDeliveries, setSecDeliveries] = useState<Array<{ id: string; deliveryCompany: string | null; deliveryCategory: string; status: string; handoverOtp: string | null }>>([]);
  const [secHandovers, setSecHandovers] = useState<Array<{ id: string; handoverTime: string; outgoingNotes: string | null; incomingAcknowledged: boolean }>>([]);
  const [gateQrToken, setGateQrToken] = useState("");
  const [walkInInput, setWalkInInput] = useState({ visitorName: "", visitorPhone: "", purpose: "Visitor" });
  const [deliveryInput, setDeliveryInput] = useState({ deliveryCompany: "", deliveryCategory: "COURIER", deliveryPersonName: "" });
  const [vehicleInput, setVehicleInput] = useState({ registrationNumber: "", movementType: "ENTRY" });
  const [handoverNotes, setHandoverNotes] = useState("");
  const [checkpointQr, setCheckpointQr] = useState("");
  const [guardIncidentDesc, setGuardIncidentDesc] = useState("");

  const activePropId = properties[0]?.id ?? "";

  const loadAll = async () => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const props = await apiRequest<typeof properties>("/properties", { token, tenantId });
      setProperties(props);
      const propQ = props[0]?.id ? `?propertyId=${props[0].id}` : "";
      const canReadWo = Boolean(me?.permissions.includes("ops:work_orders:read"));
      const canReadHk = Boolean(me?.permissions.includes("ops:housekeeping:read"));
      const [sh, att, wos, zn, sos, gRes, secShRes, rtRes, emRes, delRes, hoRes] = await Promise.all([
        apiRequest<typeof shifts>("/workforce/shifts", { token, tenantId }).catch(() => []),
        apiRequest<typeof attendance>("/workforce/attendance", { token, tenantId }).catch(() => []),
        canReadWo ? apiRequest<{ items: typeof workOrders; total: number } | typeof workOrders>("/work-orders", { token, tenantId }).catch(() => []) : Promise.resolve([]),
        canReadHk ? apiRequest<typeof zones>("/housekeeping/zones", { token, tenantId }).catch(() => []) : Promise.resolve([]),
        apiRequest<typeof sosEvents>("/operations-security/sos", { token, tenantId }).catch(() => []),
        apiRequest<typeof secGates>(`/security/gates${propQ}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof secShifts>(`/security/shifts${propQ}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof secRoutes>(`/security/patrols${propQ}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof secEmergencies>(`/security/emergencies${propQ}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof secDeliveries>(`/security/deliveries${propQ}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof secHandovers>(`/security/handovers${propQ}`, { token, tenantId }).catch(() => []),
      ]);
      setShifts(sh);
      setAttendance(att);
      setWorkOrders(Array.isArray(wos) ? wos : wos?.items ?? []);
      setZones(zn);
      setSosEvents(sos);
      setSecGates(gRes);
      setSecShifts(secShRes);
      setSecRoutes(rtRes);
      setSecEmergencies(emRes);
      setSecDeliveries(delRes);
      setSecHandovers(hoRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load workforce console");
    }
  };

  useEffect(() => {
    if (!loading && !token) router.push("/login");
    else if (token && tenantId && me && hasAnyPerm(me, WORKFORCE_ACCESS_PERMS)) void loadAll();
  }, [loading, token, tenantId, me]);

  if (loading || !me) return <PageLoader label="Loading Workforce Console…" />;

  if (!hasAnyPerm(me, WORKFORCE_ACCESS_PERMS)) {
    return (
      <PortalGuard
        requiredAnyPermissions={WORKFORCE_ACCESS_PERMS}
        title="Workforce Console Restricted"
        description="The field workforce console is restricted to technicians, housekeeping, security, storekeepers, and operations supervisors."
      >
        <div />
      </PortalGuard>
    );
  }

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
      <div style={{ marginBottom: 12, display: "flex", justifyContent: "flex-end" }}>
        <a href="/hrms" className="btn btn-sm">Open HRMS &amp; Self-Service Console →</a>
      </div>
      {modalPrompt && (
        <div className="card" style={{ marginBottom: 14, border: "1px solid var(--accent)" }}>
          <h4 style={{ marginTop: 0 }}>{modalPrompt.title}</h4>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {modalPrompt.numLabel && (
              <input className="input" type="number" min={0} style={{ maxWidth: 140 }} value={modalNum} onChange={(e) => setModalNum(e.target.value)} placeholder={modalPrompt.numLabel} />
            )}
            <input className="input" style={{ flex: 1, minWidth: 220 }} value={modalText} onChange={(e) => setModalText(e.target.value)} placeholder={modalPrompt.label} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                modalPrompt.onConfirm(modalText, Number.parseInt(modalNum, 10));
                setModalPrompt(null);
              }}
            >
              Confirm
            </button>
            <button type="button" className="btn" onClick={() => setModalPrompt(null)}>Cancel</button>
          </div>
        </div>
      )}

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
                        setModalText("");
                        setModalNum("30");
                        setModalPrompt({
                          title: `Submit Proof — ${wo.woNumber}`,
                          label: "Completion notes (required):",
                          numLabel: "Labour minutes",
                          onConfirm: (notes, labourMinutes) => {
                            if (!Number.isInteger(labourMinutes) || labourMinutes < 0) { setError("Enter labour minutes as a non-negative whole number."); return; }
                            if (!notes.trim()) { setError("Completion notes are required."); return; }
                            void runAction(() => apiRequest(`/work-orders/${wo.id}`, { method: "PATCH", token, tenantId, body: { status: "PENDING_VERIFICATION", labourMinutes, completionNotes: notes.trim() } }), "Submitted for supervisor verification.");
                          },
                        });
                      }}>Submit Proof</button>
                      </span>
                    )}
                    {isSupervisor && wo.status === "PENDING_VERIFICATION" && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                        setModalText("");
                        setModalPrompt({
                          title: `Verify Work Order ${wo.woNumber}`,
                          label: "Verification notes (required):",
                          onConfirm: (notes) => {
                            if (!notes.trim()) { setError("Verification notes are required."); return; }
                            void runAction(() => apiRequest(`/work-orders/${wo.id}`, { method: "PATCH", token, tenantId, body: { status: "COMPLETED", completionNotes: notes.trim() } }), "Work order verified & completed.");
                          },
                        });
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
                          setModalText("");
                          setModalNum("90");
                          setModalPrompt({
                            title: `Verify QA — ${z.name}`,
                            label: "Inspection notes:",
                            numLabel: "Score (1-100)",
                            onConfirm: (notes, score) => {
                              if (!Number.isInteger(score) || score < 1 || score > 100) { setError("Enter a quality score between 1 and 100."); return; }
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
                            },
                          });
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
                setModalText("");
                setModalPrompt({
                  title: "Verify Patrol Checkpoint",
                  label: "Patrol observation notes (optional):",
                  onConfirm: (notes) => {
                    void runAction(
                      () => apiRequest(`/operations-security/patrols/scan/${encodeURIComponent(patrolQr.trim())}`, { method: "POST", token, tenantId, body: { notes: notes.trim() || undefined } }),
                      "Patrol checkpoint verified!"
                    );
                  },
                });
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

      {tab === "guard-console" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Guard Gate Verification &amp; Active Shifts</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              <input
                className="input"
                style={{ maxWidth: 320 }}
                placeholder="Signed Visitor Pass QR (F360P-...)"
                value={gateQrToken}
                onChange={(e) => setGateQrToken(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!activePropId || !gateQrToken.trim()}
                onClick={() =>
                  void runAction(async () => {
                    await apiRequest("/security/passes/scan", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        qrToken: gateQrToken.trim(),
                        propertyId: activePropId,
                        gateId: secGates[0]?.id,
                        action: "CHECK_IN",
                      },
                    });
                    setGateQrToken("");
                  }, "Visitor pass verified & checked in at gate.")
                }
              >
                Verify &amp; Check In
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!activePropId || !gateQrToken.trim()}
                onClick={() =>
                  void runAction(async () => {
                    await apiRequest("/security/passes/scan", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        qrToken: gateQrToken.trim(),
                        propertyId: activePropId,
                        gateId: secGates[0]?.id,
                        action: "CHECK_OUT",
                      },
                    });
                    setGateQrToken("");
                  }, "Visitor pass checked out.")
                }
              >
                Check Out
              </button>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Assigned Security Shifts: {secShifts.length} &bull; Active Gates: {secGates.map((g) => `${g.name} (${g.status})`).join(", ") || "None"}
            </div>
          </div>

          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Log Walk-In Visitor at Gate</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    if (!secGates[0]?.id) throw new Error("No security gate configured for this property.");
                    await apiRequest("/security/walk-ins", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId: activePropId,
                        gateId: secGates[0].id,
                        ...walkInInput,
                      },
                    });
                    setWalkInInput({ visitorName: "", visitorPhone: "", purpose: "Visitor" });
                  }, "Walk-in visitor logged and routed for host approval.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Visitor Name" required value={walkInInput.visitorName} onChange={(e) => setWalkInInput({ ...walkInInput, visitorName: e.target.value })} />
                <input className="input" placeholder="Phone Number" required value={walkInInput.visitorPhone} onChange={(e) => setWalkInInput({ ...walkInInput, visitorPhone: e.target.value })} />
                <input className="input" placeholder="Purpose" required value={walkInInput.purpose} onChange={(e) => setWalkInInput({ ...walkInInput, purpose: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!activePropId}>Log Walk-In Request</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Patrol Route Checkpoint &amp; Incident</h4>
              <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                <input
                  className="input"
                  style={{ flex: "1 1 200px", minWidth: 180 }}
                  placeholder="Checkpoint QR Token (F360CP-...)"
                  value={checkpointQr}
                  onChange={(e) => setCheckpointQr(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!checkpointQr.trim()}
                  onClick={() =>
                    void runAction(async () => {
                      await apiRequest("/security/patrols/checkpoints/scan", {
                        method: "POST",
                        token,
                        tenantId,
                        body: { qrToken: checkpointQr.trim(), status: "COMPLETED" },
                      });
                      setCheckpointQr("");
                    }, "Patrol route checkpoint logged.")
                  }
                >
                  Scan Checkpoint
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/incidents", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId: activePropId,
                        incidentCategory: "SUSPICIOUS_ACTIVITY",
                        priority: "HIGH",
                        description: guardIncidentDesc,
                      },
                    });
                    setGuardIncidentDesc("");
                  }, "Security incident reported to control room.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Quick incident report..." required value={guardIncidentDesc} onChange={(e) => setGuardIncidentDesc(e.target.value)} />
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" className="btn btn-sm btn-primary" disabled={!activePropId}>Report Incident</button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ background: "var(--danger)", color: "#fff" }}
                    disabled={!activePropId}
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest("/security/emergencies/sos", {
                            method: "POST",
                            token,
                            tenantId,
                            body: {
                              propertyId: activePropId,
                              emergencyType: "SECURITY_THREAT",
                              locationLabel: secGates[0]?.name ?? "Guard Post",
                              message: "Guard SOS Panic Alert triggered from Workforce Console",
                              priority: "CRITICAL",
                            },
                          }),
                        "SOS Emergency Alert triggered!"
                      )
                    }
                  >
                    Trigger Guard SOS
                  </button>
                </div>
              </form>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
                Active Patrol Routes: {secRoutes.length} &bull; Live SOS Alerts: {secEmergencies.filter((e) => !["RESOLVED", "FALSE_ALARM"].includes(e.status)).length}
              </div>
            </div>
          </div>

          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Deliveries &amp; Vehicle Gate Log</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/deliveries", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId: activePropId,
                        gateId: secGates[0]?.id,
                        deliveryCategory: deliveryInput.deliveryCategory,
                        deliveryCompany: deliveryInput.deliveryCompany || undefined,
                        deliveryPersonName: deliveryInput.deliveryPersonName || undefined,
                      },
                    });
                    setDeliveryInput({ deliveryCompany: "", deliveryCategory: "COURIER", deliveryPersonName: "" });
                  }, "Delivery logged at gate.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}
              >
                <div style={{ display: "flex", gap: 8 }}>
                  <input className="input" placeholder="Courier / Brand" value={deliveryInput.deliveryCompany} onChange={(e) => setDeliveryInput({ ...deliveryInput, deliveryCompany: e.target.value })} />
                  <input className="input" placeholder="Rider Name" value={deliveryInput.deliveryPersonName} onChange={(e) => setDeliveryInput({ ...deliveryInput, deliveryPersonName: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!activePropId}>Log Parcel Arrival ({secDeliveries.length} active)</button>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/vehicles/movements", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId: activePropId,
                        gateId: secGates[0]?.id,
                        registrationNumber: vehicleInput.registrationNumber.trim().toUpperCase(),
                        movementType: vehicleInput.movementType,
                        accessStatus: "VISITOR_ENTRY",
                      },
                    });
                    setVehicleInput({ ...vehicleInput, registrationNumber: "" });
                  }, "Vehicle movement recorded.");
                }}
                style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
              >
                <input className="input" style={{ flex: "1 1 140px" }} placeholder="Vehicle Plate" required value={vehicleInput.registrationNumber} onChange={(e) => setVehicleInput({ ...vehicleInput, registrationNumber: e.target.value })} />
                <select className="select" value={vehicleInput.movementType} onChange={(e) => setVehicleInput({ ...vehicleInput, movementType: e.target.value })}>
                  <option value="ENTRY">Entry</option>
                  <option value="EXIT">Exit</option>
                </select>
                <button type="submit" className="btn btn-sm" disabled={!activePropId}>Log Vehicle</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Guard Shifts &amp; Handover Logbook</h4>
              {secShifts.slice(0, 3).map((s) => (
                <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border)", fontSize: 12 }}>
                  <span><strong>{s.shiftType}</strong> ({s.gate?.name ?? "Post"}) — <span className="badge">{s.status}</span></span>
                  <div style={{ display: "flex", gap: 6 }}>
                    {(s.status === "SCHEDULED" || s.status === "PUBLISHED") && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/security/shifts/${s.id}/start`, { method: "POST", token, tenantId, body: {} }), "Shift started.")}>Start</button>
                    )}
                    {s.status === "IN_PROGRESS" && (
                      <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/shifts/${s.id}/end`, { method: "POST", token, tenantId, body: {} }), "Shift ended.")}>End</button>
                    )}
                  </div>
                </div>
              ))}
              {secShifts[0] && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(async () => {
                      await apiRequest("/security/handovers", {
                        method: "POST",
                        token,
                        tenantId,
                        body: {
                          propertyId: activePropId,
                          gateId: secGates[0]?.id,
                          shiftId: secShifts[0].id,
                          notes: handoverNotes.trim() || "All gates clear.",
                        },
                      });
                      setHandoverNotes("");
                    }, "Shift handover logbook submitted.");
                  }}
                  style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}
                >
                  <input className="input" style={{ flex: "1 1 180px" }} placeholder="Handover notes for incoming guard..." value={handoverNotes} onChange={(e) => setHandoverNotes(e.target.value)} />
                  <button type="submit" className="btn btn-primary btn-sm">Submit Handover ({secHandovers.length})</button>
                </form>
              )}
              {secHandovers.filter((h) => !h.incomingAcknowledged).slice(0, 2).map((h) => (
                <div key={h.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, fontSize: 12 }}>
                  <span>{h.outgoingNotes ?? "Pending handover"}</span>
                  <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/handovers/${h.id}/acknowledge`, { method: "POST", token, tenantId, body: {} }), "Handover acknowledged.")}>Acknowledge</button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
