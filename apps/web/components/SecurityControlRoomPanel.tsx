"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Car,
  CheckCircle2,
  Cpu,
  Download,
  KeyRound,
  Package,
  QrCode,
  ShieldAlert,
  Sliders,
  UserCheck,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { MediaPicker } from "./MediaPicker";
import { ResponsiveTable } from "./ui";

interface SecurityControlRoomProps {
  token: string;
  tenantId: string;
  propertyId: string;
  units: Array<{ id: string; unitNumber: string }>;
  employees: Array<{
    id: string;
    employeeCode: string;
    user: { id: string; profile: { fullName: string } | null };
  }>;
  userPermissions: string[];
  onRefreshParent?: () => Promise<void>;
}

interface ControlRoomDashboard {
  kpis: {
    visitorsInside: number;
    pendingVisitorApprovals: number;
    pendingWalkIns: number;
    pendingDeliveries: number;
    contractorsOnsite: number;
    guardsOnDuty: number;
    patrolsInProgress: number;
    openIncidents: number;
    criticalIncidents: number;
    openEmergencies: number;
    connectedDevices: number;
    totalDevices: number;
  };
}

interface VisitorPassRow {
  id: string;
  passCode: string;
  visitorName: string;
  visitorPhone: string | null;
  visitorCategory: string;
  purpose: string;
  qrToken: string;
  status: string;
  validFrom: string;
  validTo: string;
  entryCount: number;
  maxEntries: number;
}

interface WalkInRow {
  id: string;
  visitorName: string;
  visitorPhone: string;
  visitorCategory: string;
  purpose: string;
  approvalStatus: string;
  visitStatus: string;
  gate?: { name: string } | null;
}

interface DeliveryRow {
  id: string;
  deliveryCategory: string;
  deliveryCompany: string | null;
  deliveryPersonName: string | null;
  referenceNumber: string | null;
  status: string;
  requireOtp: boolean;
  otpRedacted?: boolean;
}

interface ServiceVisitRow {
  id: string;
  serviceType: string;
  vendorName: string | null;
  purpose: string;
  permittedArea: string | null;
  status: string;
  workerNames: string[];
  entryWindowStart: string;
  entryWindowEnd: string;
}

interface GateRow {
  id: string;
  name: string;
  code: string;
  gateType: string;
  status: string;
}

interface AccessDeviceRow {
  id: string;
  name: string;
  deviceType: string;
  provider: string | null;
  deviceIdentifier: string;
  status: string;
  lastHeartbeatAt: string | null;
  verifiedAt: string | null;
}

interface GuardShiftRow {
  id: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  shiftType: string;
  status: string;
  guard?: { profile?: { fullName: string } | null } | null;
  gate?: { name: string } | null;
}

interface PatrolRouteRow {
  id: string;
  name: string;
  patrolType: string;
  frequencyMinutes: number;
  patrolRouteCheckpoints?: Array<{ id: string; name: string; code: string; qrToken: string; sequenceOrder: number }>;
  patrolExecutions?: Array<{ id: string; status: string; startedAt: string; completedAt: string | null }>;
}

interface SecurityStationRow {
  id: string;
  name: string;
  code: string;
  locationLabel: string | null;
}

interface VehicleMovementRow {
  id: string;
  registrationNumber?: string | null;
  accessStatus: string;
  entryAt: string | null;
  exitAt: string | null;
  manualOverrideReason: string | null;
  vehicle?: { registrationNumber: string; vehicleCategory: string } | null;
  gate?: { name: string } | null;
}

interface RestrictedAreaRow {
  id: string;
  name: string;
  areaType: string;
  description: string | null;
}

interface ShiftHandoverRow {
  id: string;
  handoverTime: string;
  outgoingNotes: string | null;
  incomingAcknowledged: boolean;
  supervisorReviewed: boolean;
  pendingVisitors?: { count?: number } | null;
  pendingDeliveries?: { count?: number } | null;
  ongoingIncidents?: { count?: number } | null;
}

interface IncidentDetailRow extends IncidentRow {
  timeline: Array<{ id: string; eventType: string; description: string; actorRole: string | null; createdAt: string }>;
  evidence: Array<{ id: string; evidenceType: string; description: string; classification: string; createdAt: string }>;
}

interface SecurityReportsData {
  visitorsByCategory: Array<{ category: string; count: number }>;
  deliveriesByStatus: Array<{ status: string; count: number }>;
  incidentsByCategory: Array<{ category: string; priority: string; count: number }>;
  patrolsByStatus: Array<{ status: string; count: number }>;
}

interface IncidentRow {
  id: string;
  incidentNumber: string;
  incidentCategory: string;
  description: string;
  priority: string;
  status: string;
  createdAt: string;
}

interface EmergencyRow {
  id: string;
  emergencyType: string;
  locationLabel: string;
  message: string;
  priority: string;
  status: string;
  escalationLevel: number;
  triggeredAt: string;
}

type SubSection =
  | "overview"
  | "visitors"
  | "deliveries"
  | "gates"
  | "stations"
  | "vehicles"
  | "zones"
  | "guards"
  | "patrols"
  | "incidents"
  | "reports"
  | "policies";

export function SecurityControlRoomPanel({
  token,
  tenantId,
  propertyId,
  units,
  employees,
  userPermissions,
  onRefreshParent,
}: SecurityControlRoomProps) {
  const [section, setSection] = useState<SubSection>("overview");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<ControlRoomDashboard | null>(null);
  const [passes, setPasses] = useState<VisitorPassRow[]>([]);
  const [walkIns, setWalkIns] = useState<WalkInRow[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRow[]>([]);
  const [serviceVisits, setServiceVisits] = useState<ServiceVisitRow[]>([]);
  const [gates, setGates] = useState<GateRow[]>([]);
  const [devices, setDevices] = useState<AccessDeviceRow[]>([]);
  const [shifts, setShifts] = useState<GuardShiftRow[]>([]);
  const [routes, setRoutes] = useState<PatrolRouteRow[]>([]);
  const [stations, setStations] = useState<SecurityStationRow[]>([]);
  const [vehicleLogs, setVehicleLogs] = useState<VehicleMovementRow[]>([]);
  const [restrictedAreas, setRestrictedAreas] = useState<RestrictedAreaRow[]>([]);
  const [guardProfiles, setGuardProfiles] = useState<Array<{ id: string; user: { profile: { fullName: string } | null }; securityRole: string; employmentType: string; eligibleGateIds: string[]; shiftEligibilityJson: any }>>([]);
  const [handovers, setHandovers] = useState<ShiftHandoverRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [incidentDetail, setIncidentDetail] = useState<IncidentDetailRow | null>(null);
  const [reports, setReports] = useState<SecurityReportsData | null>(null);
  const [emergencies, setEmergencies] = useState<EmergencyRow[]>([]);
  const [policySummary, setPolicySummary] = useState<{
    source: string;
    requireWalkInHostApproval: boolean;
    allowManualGateQrFallback: boolean;
    maxPatrolOfflineMinutes: number;
  }>({
    source: "DEFAULT",
    requireWalkInHostApproval: true,
    allowManualGateQrFallback: true,
    maxPatrolOfflineMinutes: 60,
  });

  // Form states
  const [scanQr, setScanQr] = useState("");
  const [passForm, setPassForm] = useState({
    visitorName: "",
    visitorPhone: "",
    visitorCategory: "PERSONAL_GUEST",
    purpose: "Scheduled Visit",
    unitId: "",
  });
  const [walkInForm, setWalkInForm] = useState({
    visitorName: "",
    visitorPhone: "",
    purpose: "Walk-In Visit",
    gateId: "",
    unitId: "",
  });
  const [deliveryForm, setDeliveryForm] = useState({
    deliveryCategory: "COURIER",
    deliveryCompany: "",
    deliveryPersonName: "",
    unitId: "",
    requireOtp: false,
  });
  const [handoverOtpTargetId, setHandoverOtpTargetId] = useState<string | null>(null);
  const [handoverOtpInput, setHandoverOtpInput] = useState("");
  const [serviceForm, setServiceForm] = useState({
    serviceType: "FACILITY_MAINTENANCE",
    vendorName: "",
    purpose: "",
    permittedArea: "",
    workerName: "",
  });
  const [gateForm, setGateForm] = useState({ name: "", code: "", gateType: "MAIN" });
  const [deviceForm, setDeviceForm] = useState({
    name: "",
    deviceType: "QR_READER",
    deviceIdentifier: "",
    gateId: "",
    webhookSecret: "",
  });
  const [shiftForm, setShiftForm] = useState({
    guardId: "",
    gateId: "",
    shiftType: "MORNING",
  });
  const [patrolForm, setPatrolForm] = useState({
    name: "",
    patrolType: "PERIMETER",
    checkpointName: "Main Gate Point",
    checkpointCode: "PTL-01",
  });
  const [incidentForm, setIncidentForm] = useState({
    incidentCategory: "SUSPICIOUS_ACTIVITY",
    priority: "HIGH",
    description: "",
  });
  const [sosForm, setSosForm] = useState({
    emergencyType: "SECURITY_THREAT",
    locationLabel: "Main Gate",
    message: "",
  });
  const [evidenceTargetId, setEvidenceTargetId] = useState("");
  const [evidenceKeys, setEvidenceKeys] = useState<string[]>([]);
  const [stationForm, setStationForm] = useState({ name: "", code: "", locationLabel: "" });
  const [vehicleForm, setVehicleForm] = useState({ registrationNumber: "", category: "VISITOR", movementType: "ENTRY", anprManualCorrection: "" });
  const [restrictedForm, setRestrictedForm] = useState({ name: "", code: "", restrictionLevel: "RESTRICTED", allowedRoleCodes: "SECURITY_SUPERVISOR,FACILITY_MANAGER", instructions: "" });
  const [guardProfileForm, setGuardProfileForm] = useState({ userId: "", securityRole: "SECURITY_GUARD", employmentType: "DIRECT_EMPLOYEE" });

  const q = propertyId ? `?propertyId=${encodeURIComponent(propertyId)}` : "";

  const loadAll = async () => {
    if (!propertyId) return;
    setError(null);
    try {
      const canReadReports = userPermissions.includes("sec:reports:read");
      const [
        dashRes,
        passRes,
        walkRes,
        delRes,
        svcRes,
        gateRes,
        devRes,
        shiftRes,
        routeRes,
        stationRes,
        vehLogRes,
        areaRes,
        hoRes,
        incRes,
        emRes,
        repRes,
        polRes,
        guardProfileRes,
      ] = await Promise.all([
        apiRequest<ControlRoomDashboard>(`/security/control-room/dashboard${q}`, { token, tenantId }).catch(() => null),
        apiRequest<VisitorPassRow[]>(`/security/passes${q}`, { token, tenantId }).catch(() => []),
        apiRequest<WalkInRow[]>(`/security/walk-ins${q}`, { token, tenantId }).catch(() => []),
        apiRequest<DeliveryRow[]>(`/security/deliveries${q}`, { token, tenantId }).catch(() => []),
        apiRequest<ServiceVisitRow[]>(`/security/service-visits${q}`, { token, tenantId }).catch(() => []),
        apiRequest<GateRow[]>(`/security/gates${q}`, { token, tenantId }).catch(() => []),
        apiRequest<AccessDeviceRow[]>(`/security/devices${q}`, { token, tenantId }).catch(() => []),
        apiRequest<GuardShiftRow[]>(`/security/shifts${q}`, { token, tenantId }).catch(() => []),
        apiRequest<PatrolRouteRow[]>(`/security/patrols${q}`, { token, tenantId }).catch(() => []),
        apiRequest<SecurityStationRow[]>(`/security/stations${q}`, { token, tenantId }).catch(() => []),
        apiRequest<VehicleMovementRow[]>(`/security/vehicles/movements${q}`, { token, tenantId }).catch(() => []),
        apiRequest<RestrictedAreaRow[]>(`/security/restricted-areas${q}`, { token, tenantId }).catch(() => []),
        apiRequest<ShiftHandoverRow[]>(`/security/handovers${q}`, { token, tenantId }).catch(() => []),
        apiRequest<IncidentRow[]>(`/security/incidents${q}`, { token, tenantId }).catch(() => []),
        apiRequest<EmergencyRow[]>(`/security/emergencies${q}`, { token, tenantId }).catch(() => []),
        canReadReports ? apiRequest<SecurityReportsData>(`/security/reports${q}`, { token, tenantId }).catch(() => null) : Promise.resolve(null),
        apiRequest<{
          source?: string;
          visitorPolicyJson?: Record<string, unknown>;
          gatePolicyJson?: Record<string, unknown>;
          patrolPolicyJson?: Record<string, unknown>;
        }>(`/security/policies${q}`, { token, tenantId }).catch(() => null),
        apiRequest<Array<{ id: string; user: { profile: { fullName: string } | null }; securityRole: string; employmentType: string; eligibleGateIds: string[]; shiftEligibilityJson: any }>>(
          `/security/guards/profiles${q}`,
          { token, tenantId }
        ).catch(() => []),
      ]);

      setDashboard(dashRes);
      setPasses(passRes);
      setWalkIns(walkRes);
      setDeliveries(delRes);
      setServiceVisits(svcRes);
      setGates(gateRes);
      setDevices(devRes);
      setShifts(shiftRes);
      setRoutes(routeRes);
      setStations(stationRes);
      setVehicleLogs(vehLogRes);
      setRestrictedAreas(areaRes);
      setHandovers(hoRes);
      setIncidents(incRes);
      setEmergencies(emRes);
      setReports(repRes);
      setGuardProfiles(guardProfileRes);

      if (gateRes[0] && !walkInForm.gateId) {
        setWalkInForm((prev) => ({ ...prev, gateId: gateRes[0].id }));
      }
      if (polRes) {
        setPolicySummary({
          source: polRes.source ?? "ORGANISATION",
          requireWalkInHostApproval: Boolean(polRes.visitorPolicyJson?.requireWalkInHostApproval ?? true),
          allowManualGateQrFallback: Boolean(polRes.gatePolicyJson?.allowManualGateQrFallback ?? true),
          maxPatrolOfflineMinutes: Number(polRes.patrolPolicyJson?.maxPatrolOfflineMinutes ?? 60),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load security control room");
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId, token, tenantId]);

  const runAction = async (fn: () => Promise<void>, okMessage: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMessage);
      await loadAll();
      if (onRefreshParent) await onRefreshParent();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Security action failed");
    } finally {
      setBusy(false);
    }
  };

  const k = dashboard?.kpis;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h3 style={{ margin: "0 0 4px" }}>Security Control Room &amp; Physical Operations</h3>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Policy-enforced gates, passes, walk-ins, deliveries, patrols, hardware webhooks &amp; emergency response.
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(
            [
              { id: "overview", label: "Overview", icon: <Activity size={14} /> },
              { id: "visitors", label: "Visitors & Walk-Ins", icon: <QrCode size={14} /> },
              { id: "deliveries", label: "Deliveries & Contractors", icon: <Package size={14} /> },
              { id: "gates", label: "Gates & Devices", icon: <Cpu size={14} /> },
              { id: "stations", label: "Stations & Vehicles", icon: <Car size={14} /> },
              { id: "zones", label: "Restricted Zones", icon: <KeyRound size={14} /> },
              { id: "guards", label: "Guards & Shifts", icon: <UserCheck size={14} /> },
              { id: "patrols", label: "Patrols & Checkpoints", icon: <Sliders size={14} /> },
              { id: "incidents", label: "Incidents & SOS", icon: <ShieldAlert size={14} /> },
              { id: "reports", label: "Reports", icon: <BarChart3 size={14} /> },
              { id: "policies", label: "Security Policy", icon: <KeyRound size={14} /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className={`btn btn-sm ${section === item.id ? "btn-primary" : ""}`}
              onClick={() => setSection(item.id)}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      {section === "overview" && (
        <>
          <div className="grid-kpi">
            <div className="card">
              <div className="kpi-label">Visitors Inside / Pending</div>
              <div className="kpi-value">
                {k?.visitorsInside ?? 0} / {(k?.pendingVisitorApprovals ?? 0) + (k?.pendingWalkIns ?? 0)}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Deliveries / Contractors Active</div>
              <div className="kpi-value">
                {k?.pendingDeliveries ?? 0} / {k?.contractorsOnsite ?? 0}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Guards On Duty / Active Patrols</div>
              <div className="kpi-value">
                {k?.guardsOnDuty ?? 0} / {k?.patrolsInProgress ?? 0}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Open Incidents / SOS Alerts</div>
              <div className="kpi-value" style={{ color: (k?.openEmergencies ?? 0) > 0 ? "var(--danger)" : undefined }}>
                {k?.openIncidents ?? 0} / {k?.openEmergencies ?? 0}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Verified Access Devices</div>
              <div className="kpi-value">
                {k?.connectedDevices ?? 0} / {k?.totalDevices ?? 0}
              </div>
            </div>
          </div>

          {emergencies.filter((e) => !["RESOLVED", "FALSE_ALARM"].includes(e.status)).length > 0 && (
            <div className="card" style={{ borderColor: "var(--danger)" }}>
              <h4 style={{ marginTop: 0, color: "var(--danger)", display: "flex", alignItems: "center", gap: 6 }}>
                <AlertTriangle size={16} /> Active Emergency Alerts Requiring Action
              </h4>
              {emergencies
                .filter((e) => !["RESOLVED", "FALSE_ALARM"].includes(e.status))
                .map((e) => (
                  <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <strong>[{e.emergencyType}] {e.locationLabel}</strong> — {e.message}
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        Status: {e.status} &bull; Escalation Level: {e.escalationLevel}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {e.status === "TRIGGERED" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () =>
                                apiRequest(`/security/emergencies/${e.id}/transition`, {
                                  method: "POST",
                                  token,
                                  tenantId,
                                  body: { toStatus: "ACKNOWLEDGED" },
                                }),
                              "Emergency acknowledged."
                            )
                          }
                        >
                          Acknowledge
                        </button>
                      )}
                      {["ACKNOWLEDGED", "RESPONDER_ASSIGNED", "IN_PROGRESS", "ESCALATED"].includes(e.status) && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={busy}
                          onClick={() =>
                            void runAction(
                              () =>
                                apiRequest(`/security/emergencies/${e.id}/transition`, {
                                  method: "POST",
                                  token,
                                  tenantId,
                                  body: { toStatus: "RESOLVED" },
                                }),
                              "Emergency resolved."
                            )
                          }
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </>
      )}

      {section === "visitors" && (
        <>
          <div className="card">
            <h4 style={{ marginTop: 0 }}>Cryptographic Visitor QR Pass Scan</h4>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input
                className="input"
                style={{ maxWidth: 340 }}
                placeholder="F360P-... Signed QR Token"
                value={scanQr}
                onChange={(e) => setScanQr(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy || !scanQr.trim()}
                onClick={() =>
                  void runAction(async () => {
                    await apiRequest("/security/passes/scan", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        qrToken: scanQr.trim(),
                        propertyId,
                        gateId: gates[0]?.id,
                        action: "CHECK_IN",
                      },
                    });
                    setScanQr("");
                  }, "Signed visitor QR pass verified & checked in.")
                }
              >
                Verify &amp; Check In
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy || !scanQr.trim()}
                onClick={() =>
                  void runAction(async () => {
                    await apiRequest("/security/passes/scan", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        qrToken: scanQr.trim(),
                        propertyId,
                        gateId: gates[0]?.id,
                        action: "CHECK_OUT",
                      },
                    });
                    setScanQr("");
                  }, "Visitor checked out.")
                }
              >
                Check Out
              </button>
            </div>
          </div>

          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Issue Pre-Registered Pass</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/passes", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        unitId: passForm.unitId || undefined,
                        visitorName: passForm.visitorName,
                        visitorPhone: passForm.visitorPhone || undefined,
                        visitorCategory: passForm.visitorCategory,
                        purpose: passForm.purpose,
                        validFrom: new Date().toISOString(),
                        validTo: new Date(Date.now() + 8 * 3600000).toISOString(),
                      },
                    });
                    setPassForm({ ...passForm, visitorName: "", visitorPhone: "" });
                  }, "Visitor pass issued.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Visitor Name" required value={passForm.visitorName} onChange={(e) => setPassForm({ ...passForm, visitorName: e.target.value })} />
                <input className="input" placeholder="Phone (optional)" value={passForm.visitorPhone} onChange={(e) => setPassForm({ ...passForm, visitorPhone: e.target.value })} />
                <select className="select" value={passForm.unitId} onChange={(e) => setPassForm({ ...passForm, unitId: e.target.value })}>
                  <option value="">Property Common / Unassigned Unit</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>Unit {u.unitNumber}</option>
                  ))}
                </select>
                <input className="input" placeholder="Purpose" required value={passForm.purpose} onChange={(e) => setPassForm({ ...passForm, purpose: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Create Signed Pass</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Log Walk-In Visitor at Gate</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const gateId = walkInForm.gateId || gates[0]?.id;
                    if (!gateId) throw new Error("Create at least one gate first.");
                    await apiRequest("/security/walk-ins", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        gateId,
                        unitId: walkInForm.unitId || undefined,
                        visitorName: walkInForm.visitorName,
                        visitorPhone: walkInForm.visitorPhone,
                        purpose: walkInForm.purpose,
                      },
                    });
                    setWalkInForm({ ...walkInForm, visitorName: "", visitorPhone: "" });
                  }, "Walk-in visitor logged (awaiting host/supervisor approval).");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Walk-In Visitor Name" required value={walkInForm.visitorName} onChange={(e) => setWalkInForm({ ...walkInForm, visitorName: e.target.value })} />
                <input className="input" placeholder="Mobile Number" required value={walkInForm.visitorPhone} onChange={(e) => setWalkInForm({ ...walkInForm, visitorPhone: e.target.value })} />
                <select className="select" value={walkInForm.gateId} onChange={(e) => setWalkInForm({ ...walkInForm, gateId: e.target.value })}>
                  <option value="">Select Gate</option>
                  {gates.map((g) => (
                    <option key={g.id} value={g.id}>{g.name} ({g.code})</option>
                  ))}
                </select>
                <select className="select" value={walkInForm.unitId} onChange={(e) => setWalkInForm({ ...walkInForm, unitId: e.target.value })}>
                  <option value="">Host Unit (Optional)</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>Unit {u.unitNumber}</option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy || gates.length === 0}>
                  Register Walk-In
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Visitor Passes</h4>
            <ResponsiveTable
              rows={passes}
              rowKey={(p) => p.id}
              emptyMessage="No signed visitor passes yet."
              columns={[
                { key: "code", label: "Pass", primary: true, render: (p) => <strong>{p.visitorName}</strong> },
                { key: "qr", label: "QR Token", render: (p) => <span style={{ fontFamily: "monospace", fontSize: 12, wordBreak: "break-all", overflowWrap: "anywhere" }}>{p.qrToken}</span> },
                { key: "status", label: "Status", render: (p) => <span className="badge badge-trial">{p.status}</span> },
                {
                  key: "actions",
                  label: "Actions",
                  render: (p) => (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {p.status === "PENDING_APPROVAL" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/security/passes/${p.id}/decision`, { method: "POST", token, tenantId, body: { decision: "APPROVED" } }),
                              "Visitor pass approved."
                            )
                          }
                        >
                          Approve
                        </button>
                      )}
                      {["APPROVED", "PENDING_APPROVAL", "DRAFT"].includes(p.status) && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/security/passes/${p.id}/cancel`, { method: "POST", token, tenantId, body: { reason: "Revoked by control room" } }),
                              "Visitor pass cancelled."
                            )
                          }
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Walk-In Approval &amp; Gate Queue</h4>
            <ResponsiveTable
              rows={walkIns}
              rowKey={(w) => w.id}
              emptyMessage="No walk-in visitors recorded."
              columns={[
                { key: "name", label: "Visitor", primary: true, render: (w) => <strong>{w.visitorName}</strong> },
                { key: "phone", label: "Phone", render: (w) => w.visitorPhone },
                { key: "approval", label: "Approval", render: (w) => <span className="badge">{w.approvalStatus}</span> },
                { key: "visit", label: "Visit", render: (w) => <span className="badge badge-trial">{w.visitStatus}</span> },
                {
                  key: "act",
                  label: "Actions",
                  render: (w) => (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {w.approvalStatus === "PENDING" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/security/walk-ins/${w.id}/decision`, { method: "POST", token, tenantId, body: { decision: "APPROVED", overrideConfirmed: true, reason: "Control room supervisor approval" } }),
                              "Walk-in approved."
                            )
                          }
                        >
                          Approve
                        </button>
                      )}
                      {w.approvalStatus === "APPROVED" && w.visitStatus === "PENDING_APPROVAL" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/security/walk-ins/${w.id}/check-in`, { method: "POST", token, tenantId, body: {} }),
                              "Walk-in checked in."
                            )
                          }
                        >
                          Check In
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

      {section === "deliveries" && (
        <>
          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Log Incoming Delivery</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/deliveries", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        unitId: deliveryForm.unitId || undefined,
                        deliveryCategory: deliveryForm.deliveryCategory,
                        deliveryCompany: deliveryForm.deliveryCompany || undefined,
                        deliveryPersonName: deliveryForm.deliveryPersonName || undefined,
                        requireOtp: deliveryForm.requireOtp,
                      },
                    });
                    setDeliveryForm({ ...deliveryForm, deliveryCompany: "", deliveryPersonName: "" });
                  }, "Delivery logged at gate.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" value={deliveryForm.deliveryCategory} onChange={(e) => setDeliveryForm({ ...deliveryForm, deliveryCategory: e.target.value })}>
                  <option value="COURIER">Courier</option>
                  <option value="FOOD">Food Delivery</option>
                  <option value="ECOMMERCE">E-Commerce</option>
                  <option value="GROCERY">Grocery</option>
                </select>
                <input className="input" placeholder="Courier / Brand" value={deliveryForm.deliveryCompany} onChange={(e) => setDeliveryForm({ ...deliveryForm, deliveryCompany: e.target.value })} />
                <input className="input" placeholder="Delivery Person Name" value={deliveryForm.deliveryPersonName} onChange={(e) => setDeliveryForm({ ...deliveryForm, deliveryPersonName: e.target.value })} />
                <select className="select" value={deliveryForm.unitId} onChange={(e) => setDeliveryForm({ ...deliveryForm, unitId: e.target.value })}>
                  <option value="">Reception / General</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>Unit {u.unitNumber}</option>
                  ))}
                </select>
                <label style={{ fontSize: 12, display: "flex", gap: 6, alignItems: "center" }}>
                  <input type="checkbox" checked={deliveryForm.requireOtp} onChange={(e) => setDeliveryForm({ ...deliveryForm, requireOtp: e.target.checked })} />
                  Require Recipient Handover OTP
                </label>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Record Arrival</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Schedule Contractor / Service Visit</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/service-visits", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        serviceType: serviceForm.serviceType,
                        vendorName: serviceForm.vendorName || undefined,
                        purpose: serviceForm.purpose,
                        permittedArea: serviceForm.permittedArea || undefined,
                        workerNames: [serviceForm.workerName],
                        entryWindowStart: new Date().toISOString(),
                        entryWindowEnd: new Date(Date.now() + 6 * 3600000).toISOString(),
                      },
                    });
                    setServiceForm({ ...serviceForm, vendorName: "", purpose: "", workerName: "" });
                  }, "Contractor/service visit scheduled.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Vendor / Contractor Name" value={serviceForm.vendorName} onChange={(e) => setServiceForm({ ...serviceForm, vendorName: e.target.value })} />
                <input className="input" placeholder="Lead Worker Name" required value={serviceForm.workerName} onChange={(e) => setServiceForm({ ...serviceForm, workerName: e.target.value })} />
                <input className="input" placeholder="Work Purpose" required value={serviceForm.purpose} onChange={(e) => setServiceForm({ ...serviceForm, purpose: e.target.value })} />
                <input className="input" placeholder="Permitted Area" value={serviceForm.permittedArea} onChange={(e) => setServiceForm({ ...serviceForm, permittedArea: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Schedule Contractor</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Deliveries &amp; Contractors</h4>
            <ResponsiveTable
              rows={deliveries}
              rowKey={(d) => d.id}
              emptyMessage="No deliveries recorded."
              columns={[
                { key: "cat", label: "Company", primary: true, render: (d) => <strong>{d.deliveryCompany ?? d.deliveryCategory}</strong> },
                { key: "person", label: "Rider", render: (d) => d.deliveryPersonName ?? "N/A" },
                { key: "status", label: "Status", render: (d) => <span className="badge badge-trial">{d.status}</span> },
                {
                  key: "act",
                  label: "Action",
                  render: (d) =>
                    !["HANDED_OVER", "REFUSED", "RETURNED"].includes(d.status) ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            if (d.requireOtp) {
                              setHandoverOtpTargetId(d.id);
                              setHandoverOtpInput("");
                              return;
                            }
                            void runAction(
                              () =>
                                apiRequest(`/security/deliveries/${d.id}/action`, {
                                  method: "POST",
                                  token,
                                  tenantId,
                                  body: { action: "HANDOVER", handoverMethod: "STAFF_CONFIRMATION" },
                                }),
                              "Delivery handed over."
                            );
                          }}
                        >
                          Handover
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            void runAction(
                              () =>
                                apiRequest(`/security/deliveries/${d.id}/action`, {
                                  method: "POST",
                                  token,
                                  tenantId,
                                  body: { action: "HOLD_AT_RECEPTION" },
                                }),
                              "Held at reception."
                            )
                          }
                        >
                          Hold
                        </button>
                      </div>
                    ) : (
                      <span>Done</span>
                    ),
                },
              ]}
            />
            {handoverOtpTargetId && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const id = handoverOtpTargetId;
                  const otp = handoverOtpInput.trim();
                  if (!otp) return;
                  setHandoverOtpTargetId(null);
                  setHandoverOtpInput("");
                  void runAction(
                    () =>
                      apiRequest(`/security/deliveries/${id}/action`, {
                        method: "POST",
                        token,
                        tenantId,
                        body: { action: "HANDOVER", handoverMethod: "OTP", otp },
                      }),
                    "Delivery handed over."
                  );
                }}
                style={{ marginTop: 10, padding: 10, border: "1px solid var(--border)", borderRadius: 8, display: "flex", gap: 8, alignItems: "center" }}
              >
                <input
                  className="input"
                  placeholder="Enter recipient handover OTP"
                  required
                  value={handoverOtpInput}
                  onChange={(e) => setHandoverOtpInput(e.target.value)}
                />
                <button type="submit" className="btn btn-sm btn-primary">Verify &amp; Handover</button>
                <button type="button" className="btn btn-sm" onClick={() => setHandoverOtpTargetId(null)}>Cancel</button>
              </form>
            )}
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Service &amp; Contractor Access</h4>
            <ResponsiveTable
              rows={serviceVisits}
              rowKey={(s) => s.id}
              emptyMessage="No contractor visits scheduled."
              columns={[
                { key: "vendor", label: "Contractor", primary: true, render: (s) => <strong>{s.vendorName ?? s.serviceType}</strong> },
                { key: "purpose", label: "Purpose", render: (s) => s.purpose },
                { key: "status", label: "Status", render: (s) => <span className="badge">{s.status}</span> },
                {
                  key: "act",
                  label: "Control",
                  render: (s) => (
                    <div style={{ display: "flex", gap: 6 }}>
                      {s.status === "SCHEDULED" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/security/service-visits/${s.id}/transition`, { method: "POST", token, tenantId, body: { action: "APPROVE" } }),
                              "Contractor approved."
                            )
                          }
                        >
                          Approve
                        </button>
                      )}
                      {s.status === "APPROVED" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/security/service-visits/${s.id}/transition`, { method: "POST", token, tenantId, body: { action: "CHECK_IN" } }),
                              "Contractor checked in."
                            )
                          }
                        >
                          Check In
                        </button>
                      )}
                      {s.status === "IN_PROGRESS" && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            void runAction(
                              () => apiRequest(`/security/service-visits/${s.id}/transition`, { method: "POST", token, tenantId, body: { action: "CHECK_OUT" } }),
                              "Contractor checked out."
                            )
                          }
                        >
                          Check Out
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

      {section === "gates" && (
        <>
          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Create Gate / Checkpoint</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/gates", {
                      method: "POST",
                      token,
                      tenantId,
                      body: { propertyId, ...gateForm, code: gateForm.code.toUpperCase() },
                    });
                    setGateForm({ name: "", code: "", gateType: "MAIN" });
                  }, "Security gate registered.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Gate Name" required value={gateForm.name} onChange={(e) => setGateForm({ ...gateForm, name: e.target.value })} />
                <input className="input" placeholder="Code (e.g. MAIN_GATE)" required value={gateForm.code} onChange={(e) => setGateForm({ ...gateForm, code: e.target.value })} />
                <select className="select" value={gateForm.gateType} onChange={(e) => setGateForm({ ...gateForm, gateType: e.target.value })}>
                  <option value="MAIN">Main Gate</option>
                  <option value="RESIDENT">Resident Gate</option>
                  <option value="VISITOR">Visitor Gate</option>
                  <option value="STAFF">Staff Gate</option>
                  <option value="DELIVERY">Delivery Gate</option>
                  <option value="SERVICE">Service Gate</option>
                  <option value="VEHICLE">Vehicle Boom Gate</option>
                  <option value="PEDESTRIAN">Pedestrian Gate</option>
                  <option value="RESTRICTED">Restricted Gate</option>
                  <option value="LOADING_DOCK">Loading Dock</option>
                  <option value="EMERGENCY_EXIT">Emergency Exit</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Add Gate</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Register Access Hardware Device</h4>
              <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 0 }}>
                Registered devices stay <strong>DISCONNECTED</strong> until verified HMAC webhooks arrive.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/devices", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        gateId: deviceForm.gateId || undefined,
                        name: deviceForm.name,
                        deviceType: deviceForm.deviceType,
                        deviceIdentifier: deviceForm.deviceIdentifier,
                        webhookSecret: deviceForm.webhookSecret || undefined,
                      },
                    });
                    setDeviceForm({ name: "", deviceType: "QR_READER", deviceIdentifier: "", gateId: "", webhookSecret: "" });
                  }, "Access device registered as DISCONNECTED awaiting verified heartbeat.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Device Label" required value={deviceForm.name} onChange={(e) => setDeviceForm({ ...deviceForm, name: e.target.value })} />
                <input className="input" placeholder="Hardware Serial / Identifier" required value={deviceForm.deviceIdentifier} onChange={(e) => setDeviceForm({ ...deviceForm, deviceIdentifier: e.target.value })} />
                <input className="input" placeholder="Webhook Secret (min 12 chars, optional)" value={deviceForm.webhookSecret} onChange={(e) => setDeviceForm({ ...deviceForm, webhookSecret: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Register Device</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Property Gates &amp; Lockdown Controls</h4>
            <ResponsiveTable
              rows={gates}
              rowKey={(g) => g.id}
              emptyMessage="No gates configured."
              columns={[
                { key: "name", label: "Gate", primary: true, render: (g) => <strong>{g.name} ({g.code})</strong> },
                { key: "type", label: "Type", render: (g) => g.gateType },
                { key: "status", label: "Status", render: (g) => <span className={`badge ${g.status === "OPEN" ? "badge-active" : "badge-danger"}`}>{g.status}</span> },
                {
                  key: "act",
                  label: "Change Status",
                  render: (g) => (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/gates/${g.id}/status`, { method: "PATCH", token, tenantId, body: { status: "OPEN" } }), "Gate opened.")}>Open</button>
                      <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/gates/${g.id}/status`, { method: "PATCH", token, tenantId, body: { status: "EMERGENCY_LOCKDOWN" } }), "Gate lockdown activated.")}>Lockdown</button>
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Access Hardware Integration Registry</h4>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 0 }}>
              Registered devices stay <strong>DISCONNECTED</strong> until verified HMAC webhooks arrive.
              <br />Last heartbeat &amp; verification status shown below.
            </p>
            <ResponsiveTable
              rows={devices}
              rowKey={(d) => d.id}
              emptyMessage="No hardware controllers registered."
              columns={[
                { key: "name", label: "Device", primary: true, render: (d) => <strong>{d.name}</strong> },
                { key: "type", label: "Type", render: (d) => d.deviceType },
                { key: "id", label: "Identifier", render: (d) => <span style={{ fontFamily: "monospace", fontSize: 12 }}>{d.deviceIdentifier}</span> },
                { key: "status", label: "Integration Status", render: (d) => <span className={`badge ${d.status === "CONNECTED" ? "badge-active" : "badge-warn"}`}>{d.status}</span> },
                { key: "heartbeat", label: "Last Heartbeat", render: (d) => d.lastHeartbeatAt ? new Date(d.lastHeartbeatAt).toLocaleString("en-IN") : "Never" },
                { key: "verified", label: "Verified", render: (d) => d.verifiedAt ? <span className="badge badge-active">Yes</span> : <span className="badge badge-warn">Pending</span> },
              ]}
            />
          </div>
        </>
      )}

      {section === "vehicles" && (
        <>
          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Create Security Station / Guard Post</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/stations", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        name: stationForm.name,
                        code: stationForm.code.toUpperCase(),
                        locationLabel: stationForm.locationLabel || undefined,
                        assignedGateIds: gates[0] ? [gates[0].id] : [],
                      },
                    });
                    setStationForm({ name: "", code: "", locationLabel: "" });
                  }, "Security station registered.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Station Name" required value={stationForm.name} onChange={(e) => setStationForm({ ...stationForm, name: e.target.value })} />
                <input className="input" placeholder="Code (e.g. POST_MAIN)" required value={stationForm.code} onChange={(e) => setStationForm({ ...stationForm, code: e.target.value })} />
                <input className="input" placeholder="Location Label" value={stationForm.locationLabel} onChange={(e) => setStationForm({ ...stationForm, locationLabel: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Create Station</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Register Vehicle / Log ANPR Movement</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const reg = vehicleForm.registrationNumber.trim().toUpperCase();
                    await apiRequest("/security/vehicles", {
                      method: "POST",
                      token,
                      tenantId,
                      body: { propertyId, registrationNumber: reg, category: vehicleForm.category },
                    }).catch(() => undefined);
                    await apiRequest("/security/vehicles/movements", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        gateId: gates[0]?.id,
                        registrationNumber: reg,
                        movementType: vehicleForm.movementType,
                        accessStatus: "APPROVED",
                        anprManualCorrection: vehicleForm.anprManualCorrection.trim() || undefined,
                      },
                    });
                    setVehicleForm({ ...vehicleForm, registrationNumber: "", anprManualCorrection: "" });
                  }, "Vehicle movement logged.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Registration Plate (e.g. MH12AB1234)" required value={vehicleForm.registrationNumber} onChange={(e) => setVehicleForm({ ...vehicleForm, registrationNumber: e.target.value })} />
                <div style={{ display: "flex", gap: 8 }}>
                  <select className="select" value={vehicleForm.category} onChange={(e) => setVehicleForm({ ...vehicleForm, category: e.target.value })}>
                    <option value="RESIDENT">Resident</option>
                    <option value="VISITOR">Visitor</option>
                    <option value="DELIVERY">Delivery</option>
                    <option value="CONTRACTOR">Contractor</option>
                    <option value="COMMERCIAL_TRANSPORT">Commercial Transport</option>
                  </select>
                  <select className="select" value={vehicleForm.movementType} onChange={(e) => setVehicleForm({ ...vehicleForm, movementType: e.target.value })}>
                    <option value="ENTRY">Entry</option>
                    <option value="EXIT">Exit</option>
                  </select>
                </div>
                <input className="input" placeholder="Manual ANPR Plate Override (if camera misread)" value={vehicleForm.anprManualCorrection} onChange={(e) => setVehicleForm({ ...vehicleForm, anprManualCorrection: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Record Vehicle Movement</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Define Restricted Area / Critical Zone</h4>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/security/restricted-areas", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId,
                      name: restrictedForm.name,
                      code: restrictedForm.code.toUpperCase(),
                      restrictionLevel: restrictedForm.restrictionLevel,
                      allowedRoleCodes: restrictedForm.allowedRoleCodes.split(",").map((s) => s.trim()).filter(Boolean),
                      instructions: restrictedForm.instructions || undefined,
                    },
                  });
                  setRestrictedForm({ ...restrictedForm, name: "", code: "", instructions: "" });
                }, "Restricted zone added.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}
            >
              <input className="input" placeholder="Zone Name (e.g. Server Room)" required value={restrictedForm.name} onChange={(e) => setRestrictedForm({ ...restrictedForm, name: e.target.value })} />
              <input className="input" placeholder="Code (e.g. SRV_01)" required value={restrictedForm.code} onChange={(e) => setRestrictedForm({ ...restrictedForm, code: e.target.value })} />
              <select className="select" value={restrictedForm.restrictionLevel} onChange={(e) => setRestrictedForm({ ...restrictedForm, restrictionLevel: e.target.value })}>
                <option value="RESTRICTED">Restricted</option>
                <option value="HIGH_SECURITY">High Security</option>
                <option value="CRITICAL">Critical</option>
              </select>
              <input className="input" placeholder="Entry Instructions" value={restrictedForm.instructions} onChange={(e) => setRestrictedForm({ ...restrictedForm, instructions: e.target.value })} />
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Add Restricted Area</button>
            </form>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Security Stations ({stations.length}) &amp; Restricted Areas ({restrictedAreas.length})</h4>
            <ResponsiveTable
              rows={stations}
              rowKey={(s) => s.id}
              emptyMessage="No security stations registered yet."
              columns={[
                { key: "name", label: "Station", primary: true, render: (s) => <strong>{s.name} ({s.code})</strong> },
                { key: "loc", label: "Location", render: (s) => s.locationLabel ?? "Unspecified" },
              ]}
            />
            {restrictedAreas.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <ResponsiveTable
                  rows={restrictedAreas}
                  rowKey={(a) => a.id}
                  emptyMessage="No restricted zones."
                  columns={[
                    { key: "name", label: "Restricted Zone", primary: true, render: (a) => <strong>{a.name}</strong> },
                    { key: "type", label: "Level : Code", render: (a) => <span className="badge badge-danger">{a.areaType}</span> },
                    { key: "desc", label: "Instructions", render: (a) => a.description ?? "Escort required" },
                  ]}
                />
              </div>
            )}
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Recent Vehicle &amp; ANPR Movement Logs</h4>
            <ResponsiveTable
              rows={vehicleLogs}
              rowKey={(v) => v.id}
              emptyMessage="No vehicle movements recorded."
              columns={[
                { key: "plate", label: "Plate", primary: true, render: (v) => <strong>{v.vehicle?.registrationNumber ?? v.registrationNumber ?? "N/A"}</strong> },
                { key: "cat", label: "Category", render: (v) => v.vehicle?.vehicleCategory ?? "VISITOR" },
                { key: "gate", label: "Gate", render: (v) => v.gate?.name ?? "Main" },
                { key: "status", label: "Access", render: (v) => <span className="badge badge-active">{v.accessStatus}</span> },
                { key: "anpr", label: "Verification", render: (v) => v.manualOverrideReason ? `Manual Override (${v.manualOverrideReason})` : "Unverified Manual Log" },
              ]}
            />
          </div>
        </>
      )}

      {section === "patrols" && (
        <>
          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Assign Guard Shift</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const now = new Date();
                    const end = new Date(now.getTime() + 8 * 3600000);
                    await apiRequest("/security/shifts", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        guardId: shiftForm.guardId,
                        gateId: shiftForm.gateId || undefined,
                        shiftDate: now.toISOString(),
                        startTime: now.toISOString(),
                        endTime: end.toISOString(),
                        shiftType: shiftForm.shiftType,
                      },
                    });
                  }, "Guard shift scheduled.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={shiftForm.guardId} onChange={(e) => setShiftForm({ ...shiftForm, guardId: e.target.value })}>
                  <option value="">Select Guard / Staff Member</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.user.id}>{e.user.profile?.fullName ?? e.employeeCode}</option>
                  ))}
                </select>
                <select className="select" value={shiftForm.gateId} onChange={(e) => setShiftForm({ ...shiftForm, gateId: e.target.value })}>
                  <option value="">Unassigned Gate</option>
                  {gates.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Schedule 8h Shift</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Configure Guard Profile</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/guards/profiles", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        userId: guardProfileForm.userId,
                        securityRole: guardProfileForm.securityRole,
                        assignedPropertyId: propertyId,
                        eligibleGateIds: gates.map((g) => g.id),
                        employmentType: guardProfileForm.employmentType,
                      },
                    });
                  }, "Guard deployment profile saved.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={guardProfileForm.userId} onChange={(e) => setGuardProfileForm({ ...guardProfileForm, userId: e.target.value })}>
                  <option value="">Select Staff / Guard User</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.user.id}>{e.user.profile?.fullName ?? e.employeeCode}</option>
                  ))}
                </select>
                <select className="select" value={guardProfileForm.securityRole} onChange={(e) => setGuardProfileForm({ ...guardProfileForm, securityRole: e.target.value })}>
                  <option value="SECURITY_GUARD">Security Guard</option>
                  <option value="SECURITY_SUPERVISOR">Security Supervisor</option>
                  <option value="CONTROL_ROOM_OPERATOR">Control Room Operator</option>
                  <option value="RECEPTIONIST">Receptionist</option>
                </select>
                <select className="select" value={guardProfileForm.employmentType} onChange={(e) => setGuardProfileForm({ ...guardProfileForm, employmentType: e.target.value })}>
                  <option value="DIRECT_EMPLOYEE">Direct Employee</option>
                  <option value="CONTRACT_OUTSOURCED">Contract / Agency Guard</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Save Guard Eligibility</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Create Patrol Route</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/patrols", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        name: patrolForm.name,
                        patrolType: patrolForm.patrolType,
                        checkpoints: [
                          {
                            name: patrolForm.checkpointName,
                            code: patrolForm.checkpointCode.toUpperCase(),
                            sequenceOrder: 1,
                          },
                        ],
                      },
                    });
                    setPatrolForm({ ...patrolForm, name: "" });
                  }, "Patrol route and QR checkpoint created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Route Name" required value={patrolForm.name} onChange={(e) => setPatrolForm({ ...patrolForm, name: e.target.value })} />
                <input className="input" placeholder="Initial Checkpoint Name" required value={patrolForm.checkpointName} onChange={(e) => setPatrolForm({ ...patrolForm, checkpointName: e.target.value })} />
                <input className="input" placeholder="Checkpoint Code" required value={patrolForm.checkpointCode} onChange={(e) => setPatrolForm({ ...patrolForm, checkpointCode: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Create Patrol Route</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Guard Shifts</h4>
            <ResponsiveTable
              rows={shifts}
              rowKey={(s) => s.id}
              emptyMessage="No shifts scheduled."
              columns={[
                { key: "guard", label: "Guard", primary: true, render: (s) => <strong>{s.guard?.profile?.fullName ?? "Assigned Guard"}</strong> },
                { key: "type", label: "Shift", render: (s) => s.shiftType },
                { key: "gate", label: "Gate", render: (s) => s.gate?.name ?? "Roving" },
                { key: "status", label: "Status", render: (s) => <span className="badge badge-trial">{s.status}</span> },
                {
                  key: "actions",
                  label: "Shift Control",
                  render: (s) => (
                    <div style={{ display: "flex", gap: 6 }}>
                      {(s.status === "SCHEDULED" || s.status === "PUBLISHED") && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/security/shifts/${s.id}/start`, { method: "POST", token, tenantId, body: {} }), "Shift started.")}>Start</button>
                      )}
                      {s.status === "IN_PROGRESS" && (
                        <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/shifts/${s.id}/end`, { method: "POST", token, tenantId, body: {} }), "Shift ended.")}>End</button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Shift Handover Logbook</h4>
            <ResponsiveTable
              rows={handovers}
              rowKey={(h) => h.id}
              emptyMessage="No shift handovers submitted yet."
              columns={[
                { key: "time", label: "Time", primary: true, render: (h) => <strong>{new Date(h.handoverTime).toLocaleString("en-IN")}</strong> },
                {
                  key: "snap",
                  label: "Open Snapshot",
                  render: (h) => `Walk-ins: ${h.pendingVisitors?.count ?? 0}, Deliveries: ${h.pendingDeliveries?.count ?? 0}, Incidents: ${h.ongoingIncidents?.count ?? 0}`,
                },
                { key: "notes", label: "Notes", render: (h) => h.outgoingNotes ?? "—" },
                {
                  key: "ack",
                  label: "Review",
                  render: (h) =>
                    h.incomingAcknowledged ? (
                      <span className="badge badge-active">Acknowledged</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/security/handovers/${h.id}/acknowledge`, {
                                method: "POST",
                                token,
                                tenantId,
                                body: { reviewNotes: "Reviewed & acknowledged by control room" },
                              }),
                            "Shift handover acknowledged."
                          )
                        }
                      >
                        Acknowledge Handover
                      </button>
                    ),
                },
              ]}
            />
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Patrol Routes &amp; QR Checkpoints</h4>
            {routes.map((r) => {
              const cps = r.patrolRouteCheckpoints ?? [];
              const activeExec = (r.patrolExecutions ?? []).find((ex) => ex.status === "IN_PROGRESS");
              return (
                <div key={r.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div>
                      <strong>{r.name}</strong> ({r.patrolType}) &bull; {cps.length} checkpoints
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/security/patrols/${r.id}/start`, { method: "POST", token, tenantId, body: {} }),
                            "Patrol execution started."
                          )
                        }
                      >
                        Start Patrol Run
                      </button>
                      {activeExec && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            void runAction(
                              async () => {
                                const done = await apiRequest<{
                                  completedCheckpoints: number;
                                  totalCheckpoints: number;
                                  missedCheckpoints: unknown[];
                                }>(`/security/patrols/executions/${activeExec.id}/complete`, {
                                  method: "POST",
                                  token,
                                  tenantId,
                                  body: { notes: "Completed via Control Room" },
                                });
                                setNotice(`Patrol completed (${done.completedCheckpoints}/${done.totalCheckpoints} scanned, ${done.missedCheckpoints.length} missed).`);
                              },
                              "Patrol execution completed."
                            )
                          }
                        >
                          Complete Active Run
                        </button>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4, wordBreak: "break-all" }}>
                    QR Tokens: {cps.map((c) => `${c.name}: ${c.qrToken}`).join(" | ") || "None"}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {section === "stations" && (
        <>
          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Create Security Station / Guard Post</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/stations", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        name: stationForm.name,
                        code: stationForm.code.toUpperCase(),
                        locationLabel: stationForm.locationLabel || undefined,
                        assignedGateIds: gates[0] ? [gates[0].id] : [],
                      },
                    });
                    setStationForm({ name: "", code: "", locationLabel: "" });
                  }, "Security station registered.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Station Name" required value={stationForm.name} onChange={(e) => setStationForm({ ...stationForm, name: e.target.value })} />
                <input className="input" placeholder="Code (e.g. POST_MAIN)" required value={stationForm.code} onChange={(e) => setStationForm({ ...stationForm, code: e.target.value })} />
                <input className="input" placeholder="Location Label" value={stationForm.locationLabel} onChange={(e) => setStationForm({ ...stationForm, locationLabel: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Create Station</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Register Vehicle / Log ANPR Movement</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const reg = vehicleForm.registrationNumber.trim().toUpperCase();
                    await apiRequest("/security/vehicles", {
                      method: "POST",
                      token,
                      tenantId,
                      body: { propertyId, registrationNumber: reg, category: vehicleForm.category },
                    }).catch(() => undefined);
                    await apiRequest("/security/vehicles/movements", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        gateId: gates[0]?.id,
                        registrationNumber: reg,
                        movementType: vehicleForm.movementType,
                        accessStatus: "APPROVED",
                        anprManualCorrection: vehicleForm.anprManualCorrection.trim() || undefined,
                      },
                    });
                    setVehicleForm({ ...vehicleForm, registrationNumber: "", anprManualCorrection: "" });
                  }, "Vehicle movement logged.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Registration Plate (e.g. MH12AB1234)" required value={vehicleForm.registrationNumber} onChange={(e) => setVehicleForm({ ...vehicleForm, registrationNumber: e.target.value })} />
                <div style={{ display: "flex", gap: 8 }}>
                  <select className="select" value={vehicleForm.category} onChange={(e) => setVehicleForm({ ...vehicleForm, category: e.target.value })}>
                    <option value="RESIDENT">Resident</option>
                    <option value="VISITOR">Visitor</option>
                    <option value="DELIVERY">Delivery</option>
                    <option value="CONTRACTOR">Contractor</option>
                    <option value="COMMERCIAL_TRANSPORT">Commercial Transport</option>
                  </select>
                  <select className="select" value={vehicleForm.movementType} onChange={(e) => setVehicleForm({ ...vehicleForm, movementType: e.target.value })}>
                    <option value="ENTRY">Entry</option>
                    <option value="EXIT">Exit</option>
                  </select>
                </div>
                <input className="input" placeholder="Manual ANPR Plate Override (if camera misread)" value={vehicleForm.anprManualCorrection} onChange={(e) => setVehicleForm({ ...vehicleForm, anprManualCorrection: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Record Vehicle Movement</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Security Stations ({stations.length}) &amp; Vehicle/ANPR Logs</h4>
            <ResponsiveTable
              rows={stations}
              rowKey={(s) => s.id}
              emptyMessage="No security stations registered yet."
              columns={[
                { key: "name", label: "Station", primary: true, render: (s) => <strong>{s.name} ({s.code})</strong> },
                { key: "loc", label: "Location", render: (s) => s.locationLabel ?? "Unspecified" },
              ]}
            />
            {vehicleLogs.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <h4 style={{ marginTop: 12, marginBottom: 6 }}>Recent Vehicle &amp; ANPR Movement Logs</h4>
                <ResponsiveTable
                  rows={vehicleLogs}
                  rowKey={(v) => v.id}
                  emptyMessage="No vehicle movements recorded."
                  columns={[
                    { key: "plate", label: "Plate", primary: true, render: (v) => <strong>{v.vehicle?.registrationNumber ?? v.registrationNumber ?? "N/A"}</strong> },
                    { key: "cat", label: "Category", render: (v) => v.vehicle?.vehicleCategory ?? "VISITOR" },
                    { key: "gate", label: "Gate", render: (v) => v.gate?.name ?? "Main" },
                    { key: "status", label: "Access", render: (v) => <span className="badge badge-active">{v.accessStatus}</span> },
                    { key: "anpr", label: "Verification", render: (v) => v.manualOverrideReason ? `Manual Override (${v.manualOverrideReason})` : "Unverified Manual Log" },
                  ]}
                />
              </div>
            )}
          </div>
        </>
      )}

      {section === "zones" && (
        <>
          <div className="card">
            <h4 style={{ marginTop: 0 }}>Define Restricted Area / Critical Zone</h4>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/security/restricted-areas", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId,
                      name: restrictedForm.name,
                      code: restrictedForm.code.toUpperCase(),
                      restrictionLevel: restrictedForm.restrictionLevel,
                      allowedRoleCodes: restrictedForm.allowedRoleCodes.split(",").map((s) => s.trim()).filter(Boolean),
                      instructions: restrictedForm.instructions || undefined,
                    },
                  });
                  setRestrictedForm({ ...restrictedForm, name: "", code: "", instructions: "" });
                }, "Restricted zone added.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}
            >
              <input className="input" placeholder="Zone Name (e.g. Server Room)" required value={restrictedForm.name} onChange={(e) => setRestrictedForm({ ...restrictedForm, name: e.target.value })} />
              <input className="input" placeholder="Code (e.g. SRV_01)" required value={restrictedForm.code} onChange={(e) => setRestrictedForm({ ...restrictedForm, code: e.target.value })} />
              <select className="select" value={restrictedForm.restrictionLevel} onChange={(e) => setRestrictedForm({ ...restrictedForm, restrictionLevel: e.target.value })}>
                <option value="RESTRICTED">Restricted</option>
                <option value="HIGH_SECURITY">High Security</option>
                <option value="CRITICAL">Critical</option>
              </select>
              <input className="input" placeholder="Entry Instructions" value={restrictedForm.instructions} onChange={(e) => setRestrictedForm({ ...restrictedForm, instructions: e.target.value })} />
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Add Restricted Area</button>
            </form>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Restricted Zones &amp; Critical Areas ({restrictedAreas.length})</h4>
            <ResponsiveTable
              rows={restrictedAreas}
              rowKey={(a) => a.id}
              emptyMessage="No restricted zones configured."
              columns={[
                { key: "name", label: "Zone", primary: true, render: (a) => <strong>{a.name}</strong> },
                { key: "type", label: "Level", render: (a) => <span className="badge badge-danger">{a.areaType}</span> },
                { key: "desc", label: "Instructions", render: (a) => a.description ?? "Escort required" },
              ]}
            />
          </div>
        </>
      )}

      {section === "guards" && (
        <>
          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Assign Guard Shift</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const now = new Date();
                    const end = new Date(now.getTime() + 8 * 3600000);
                    await apiRequest("/security/shifts", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        guardId: shiftForm.guardId,
                        gateId: shiftForm.gateId || undefined,
                        shiftDate: now.toISOString(),
                        startTime: now.toISOString(),
                        endTime: end.toISOString(),
                        shiftType: shiftForm.shiftType,
                      },
                    });
                  }, "Guard shift scheduled.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={shiftForm.guardId} onChange={(e) => setShiftForm({ ...shiftForm, guardId: e.target.value })}>
                  <option value="">Select Guard / Staff Member</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.user.id}>{e.user.profile?.fullName ?? e.employeeCode}</option>
                  ))}
                </select>
                <select className="select" value={shiftForm.gateId} onChange={(e) => setShiftForm({ ...shiftForm, gateId: e.target.value })}>
                  <option value="">Unassigned Gate</option>
                  {gates.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </select>
                <select className="select" value={shiftForm.shiftType} onChange={(e) => setShiftForm({ ...shiftForm, shiftType: e.target.value })}>
                  <option value="MORNING">Morning</option>
                  <option value="EVENING">Evening</option>
                  <option value="NIGHT">Night</option>
                  <option value="ROTATIONAL">Rotational</option>
                  <option value="WEEKEND">Weekend</option>
                  <option value="HOLIDAY">Holiday</option>
                  <option value="EMERGENCY">Emergency</option>
                  <option value="TEMPORARY_REPLACEMENT">Temporary Replacement</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Schedule 8h Shift</button>
              </form>
            </div>

            <div className="card">
              <h4 style={{ marginTop: 0 }}>Configure Guard Profile</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/guards/profiles", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        userId: guardProfileForm.userId,
                        securityRole: guardProfileForm.securityRole,
                        assignedPropertyId: propertyId,
                        eligibleGateIds: gates.map((g) => g.id),
                        employmentType: guardProfileForm.employmentType,
                      },
                    });
                  }, "Guard deployment profile saved.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={guardProfileForm.userId} onChange={(e) => setGuardProfileForm({ ...guardProfileForm, userId: e.target.value })}>
                  <option value="">Select Staff / Guard User</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.user.id}>{e.user.profile?.fullName ?? e.employeeCode}</option>
                  ))}
                </select>
                <select className="select" value={guardProfileForm.securityRole} onChange={(e) => setGuardProfileForm({ ...guardProfileForm, securityRole: e.target.value })}>
                  <option value="SECURITY_GUARD">Security Guard</option>
                  <option value="SECURITY_SUPERVISOR">Security Supervisor</option>
                  <option value="CONTROL_ROOM_OPERATOR">Control Room Operator</option>
                  <option value="RECEPTIONIST">Receptionist</option>
                </select>
                <select className="select" value={guardProfileForm.employmentType} onChange={(e) => setGuardProfileForm({ ...guardProfileForm, employmentType: e.target.value })}>
                  <option value="DIRECT_EMPLOYEE">Direct Employee</option>
                  <option value="CONTRACT_OUTSOURCED">Contract / Agency Guard</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Save Guard Eligibility</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Guard Deployment Profiles ({guardProfiles.length})</h4>
            <ResponsiveTable
              rows={guardProfiles}
              rowKey={(g) => g.id}
              emptyMessage="No guard profiles configured."
              columns={[
                { key: "name", label: "Guard", primary: true, render: (g) => <strong>{g.user?.profile?.fullName ?? "Unknown"}</strong> },
                { key: "role", label: "Role", render: (g) => g.securityRole },
                { key: "type", label: "Employment", render: (g) => g.employmentType },
                { key: "gates", label: "Eligible Gates", render: (g) => g.eligibleGateIds?.length ?? 0 },
              ]}
            />
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Guard Shifts</h4>
            <ResponsiveTable
              rows={shifts}
              rowKey={(s) => s.id}
              emptyMessage="No shifts scheduled."
              columns={[
                { key: "guard", label: "Guard", primary: true, render: (s) => <strong>{s.guard?.profile?.fullName ?? "Assigned Guard"}</strong> },
                { key: "type", label: "Shift", render: (s) => s.shiftType },
                { key: "gate", label: "Gate", render: (s) => s.gate?.name ?? "Roving" },
                { key: "status", label: "Status", render: (s) => <span className="badge badge-trial">{s.status}</span> },
                {
                  key: "actions",
                  label: "Shift Control",
                  render: (s) => (
                    <div style={{ display: "flex", gap: 6 }}>
                      {(s.status === "SCHEDULED" || s.status === "PUBLISHED") && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/security/shifts/${s.id}/start`, { method: "POST", token, tenantId, body: {} }), "Shift started.")}>Start</button>
                      )}
                      {s.status === "IN_PROGRESS" && (
                        <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/shifts/${s.id}/end`, { method: "POST", token, tenantId, body: {} }), "Shift ended.")}>End</button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Shift Handover Logbook</h4>
            <ResponsiveTable
              rows={handovers}
              rowKey={(h) => h.id}
              emptyMessage="No shift handovers submitted yet."
              columns={[
                { key: "time", label: "Time", primary: true, render: (h) => <strong>{new Date(h.handoverTime).toLocaleString("en-IN")}</strong> },
                {
                  key: "snap",
                  label: "Open Snapshot",
                  render: (h) => `Walk-ins: ${h.pendingVisitors?.count ?? 0}, Deliveries: ${h.pendingDeliveries?.count ?? 0}, Incidents: ${h.ongoingIncidents?.count ?? 0}`,
                },
                { key: "notes", label: "Notes", render: (h) => h.outgoingNotes ?? "—" },
                {
                  key: "ack",
                  label: "Review",
                  render: (h) =>
                    h.incomingAcknowledged ? (
                      <span className="badge badge-active">Acknowledged</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/security/handovers/${h.id}/acknowledge`, {
                                method: "POST",
                                token,
                                tenantId,
                                body: { reviewNotes: "Reviewed & acknowledged by control room" },
                              }),
                            "Shift handover acknowledged."
                          )
                        }
                      >
                        Acknowledge Handover
                      </button>
                    ),
                },
              ]}
            />
          </div>
          <div className="grid-split">
            <div className="card">
              <h4 style={{ marginTop: 0 }}>Report Security Incident</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/incidents", {
                      method: "POST",
                      token,
                      tenantId,
                      body: { propertyId, ...incidentForm },
                    });
                    setIncidentForm({ ...incidentForm, description: "" });
                  }, "Security incident logged.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" value={incidentForm.incidentCategory} onChange={(e) => setIncidentForm({ ...incidentForm, incidentCategory: e.target.value })}>
                  <option value="SUSPICIOUS_ACTIVITY">Suspicious Activity</option>
                  <option value="UNAUTHORISED_ENTRY">Unauthorised Entry</option>
                  <option value="PROPERTY_DAMAGE">Property Damage</option>
                  <option value="SECURITY_BREACH">Security Breach</option>
                  <option value="FIRE_SMOKE">Fire / Smoke</option>
                </select>
                <select className="select" value={incidentForm.priority} onChange={(e) => setIncidentForm({ ...incidentForm, priority: e.target.value })}>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
                <textarea className="input" placeholder="Detailed incident description..." required value={incidentForm.description} onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Log Incident</button>
              </form>
            </div>

            <div className="card" style={{ borderColor: "var(--danger)" }}>
              <h4 style={{ marginTop: 0, color: "var(--danger)" }}>Trigger Emergency Alert (SOS)</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/emergencies/sos", {
                      method: "POST",
                      token,
                      tenantId,
                      body: { propertyId, ...sosForm },
                    });
                    setSosForm({ ...sosForm, message: "" });
                  }, "Emergency SOS alert dispatched to control room & responders.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" value={sosForm.emergencyType} onChange={(e) => setSosForm({ ...sosForm, emergencyType: e.target.value })}>
                  <option value="SECURITY_THREAT">Security Threat</option>
                  <option value="FIRE">Fire</option>
                  <option value="MEDICAL">Medical Emergency</option>
                  <option value="SAFETY_HAZARD">Safety Hazard</option>
                </select>
                <input className="input" placeholder="Location Label" required value={sosForm.locationLabel} onChange={(e) => setSosForm({ ...sosForm, locationLabel: e.target.value })} />
                <input className="input" placeholder="Emergency details" required value={sosForm.message} onChange={(e) => setSosForm({ ...sosForm, message: e.target.value })} />
                <button type="submit" className="btn btn-sm" style={{ background: "var(--danger)", color: "#fff" }} disabled={busy}>
                  Trigger Emergency Alert
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <h4 style={{ marginTop: 0 }}>Security Incidents &amp; Evidence</h4>
            <ResponsiveTable
              rows={incidents}
              rowKey={(i) => i.id}
              emptyMessage="No security incidents logged."
              columns={[
                { key: "num", label: "Incident", primary: true, render: (i) => <strong>{i.incidentNumber}</strong> },
                { key: "cat", label: "Category", render: (i) => i.incidentCategory },
                { key: "prio", label: "Priority", render: (i) => <span className={`badge ${i.priority === "CRITICAL" ? "badge-danger" : "badge-warn"}`}>{i.priority}</span> },
                { key: "status", label: "Status", render: (i) => <span className="badge">{i.status}</span> },
                {
                  key: "act",
                  label: "Lifecycle",
                  render: (i) => (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {i.status === "REPORTED" && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/security/incidents/${i.id}/transition`, { method: "POST", token, tenantId, body: { toStatus: "ACKNOWLEDGED" } }), "Incident acknowledged.")}>Acknowledge</button>
                      )}
                      {["ACKNOWLEDGED", "TRIAGED", "ASSIGNED", "INVESTIGATION_IN_PROGRESS"].includes(i.status) && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/security/incidents/${i.id}/transition`, { method: "POST", token, tenantId, body: { toStatus: "RESOLVED" } }), "Incident resolved.")}>Resolve</button>
                      )}
                      {i.status === "RESOLVED" && (
                        <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/incidents/${i.id}/transition`, { method: "POST", token, tenantId, body: { toStatus: "CLOSED", closureNotes: "Closed by control room" } }), "Incident closed.")}>Close</button>
                      )}
                      <button type="button" className="btn btn-sm" onClick={() => setEvidenceTargetId(i.id)}>Attach Evidence</button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          void (async () => {
                            try {
                              const detail = await apiRequest<IncidentDetailRow>(`/security/incidents/${i.id}`, { token, tenantId });
                              setIncidentDetail(detail);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : "Failed to load incident timeline");
                            }
                          })()
                        }
                      >
                        Timeline ({i.status})
                      </button>
                    </div>
                  ),
                },
              ]}
            />
            {incidentDetail && (
              <div className="card" style={{ marginTop: 12, background: "var(--bg)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <strong>Incident Timeline &amp; Evidence — {incidentDetail.incidentNumber}</strong>
                  <button type="button" className="btn btn-sm" onClick={() => setIncidentDetail(null)}>Close</button>
                </div>
                <div style={{ fontSize: 13, marginBottom: 8 }}>{incidentDetail.description}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 6 }}>Immutable Timeline Events ({incidentDetail.timeline.length}):</div>
                {incidentDetail.timeline.map((t) => (
                  <div key={t.id} style={{ fontSize: 12, padding: "4px 0", borderBottom: "1px solid var(--border)" }}>
                    <strong>{t.eventType}</strong> — {t.description} ({new Date(t.createdAt).toLocaleString("en-IN")})
                  </div>
                ))}
                {incidentDetail.evidence.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Attached Evidence ({incidentDetail.evidence.length}):</div>
                    {incidentDetail.evidence.map((ev) => (
                      <div key={ev.id} style={{ fontSize: 12, padding: "4px 0" }}>
                        [{ev.evidenceType} / {ev.classification}] {ev.description}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {evidenceTargetId && (
              <div className="card" style={{ marginTop: 12, background: "var(--bg)" }}>
                <strong>Attach Evidence to Incident</strong>
                <MediaPicker
                  auth={{ token, tenantId }}
                  category="DOCUMENT"
                  entityType="SECURITY_INCIDENT"
                  entityId={evidenceTargetId}
                  propertyId={propertyId}
                  onChange={setEvidenceKeys}
                />
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={busy || evidenceKeys.length === 0}
                    onClick={() =>
                      void runAction(async () => {
                        await apiRequest(`/security/incidents/${evidenceTargetId}/evidence`, {
                          method: "POST",
                          token,
                          tenantId,
                          body: {
                            evidenceType: "DOCUMENT",
                            description: `Uploaded security evidence (${evidenceKeys[0]})`,
                          },
                        });
                        setEvidenceTargetId("");
                        setEvidenceKeys([]);
                      }, "Evidence attached to incident timeline.")
                    }
                  >
                    <CheckCircle2 size={14} /> Commit Evidence Record
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setEvidenceTargetId("")}>Cancel</button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {section === "policies" && (
        <div className="card">
          <h4 style={{ marginTop: 0 }}>Property Security Policy ({policySummary.source})</h4>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/security/policies", {
                  method: "PUT",
                  token,
                  tenantId,
                  body: {
                    propertyId,
                    visitorPolicyJson: {
                      requireWalkInHostApproval: policySummary.requireWalkInHostApproval,
                    },
                    gatePolicyJson: {
                      allowManualGateQrFallback: policySummary.allowManualGateQrFallback,
                    },
                    patrolPolicyJson: {
                      maxPatrolOfflineMinutes: policySummary.maxPatrolOfflineMinutes,
                    },
                    incidentPolicyJson: { notifyOnCritical: true },
                    emergencyPolicyJson: { escalateAfterMinutes: 5 },
                  },
                });
              }, "Property security policy updated.");
            }}
            style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 460 }}
          >
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <input
                type="checkbox"
                checked={policySummary.requireWalkInHostApproval}
                onChange={(e) => setPolicySummary({ ...policySummary, requireWalkInHostApproval: e.target.checked })}
              />
              Require host approval before checking in walk-in visitors
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <input
                type="checkbox"
                checked={policySummary.allowManualGateQrFallback}
                onChange={(e) => setPolicySummary({ ...policySummary, allowManualGateQrFallback: e.target.checked })}
              />
              Allow labeled manual QR fallback when camera hardware unavailable
            </label>
            <label style={{ fontSize: 13 }}>
              Max offline patrol checkpoint age (minutes)
              <input
                type="number"
                className="input"
                min={5}
                max={720}
                value={policySummary.maxPatrolOfflineMinutes}
                onChange={(e) => setPolicySummary({ ...policySummary, maxPatrolOfflineMinutes: Number(e.target.value) || 60 })}
              />
            </label>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              <KeyRound size={14} /> Save Property Security Policy
            </button>
          </form>
        </div>
      )}

      {section === "reports" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h4 style={{ marginTop: 0 }}>Scoped Security Operations Analytics</h4>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={busy || !reports}
                  onClick={() => {
                    if (!reports) return;
                    const csv = [
                      ["Metric", "Category", "Count"],
                      ...reports.visitorsByCategory.map(v => ["Visitor Passes", v.category, v.count]),
                      ...reports.deliveriesByStatus.map(d => ["Deliveries", d.status, d.count]),
                      ...reports.incidentsByCategory.map(i => ["Incidents", `${i.category} (${i.priority})`, i.count]),
                      ...reports.patrolsByStatus.map(p => ["Patrols", p.status, p.count]),
                    ].map(r => r.join(",")).join("\n");
                    const blob = new Blob([csv], { type: "text/csv" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `security-report-${new Date().toISOString().slice(0,10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>
            {!reports ? (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                Security analytics require <code>sec:reports:read</code> permission or contain no records yet.
              </div>
            ) : (
              <div className="grid-split">
                <div className="card" style={{ background: "var(--bg)" }}>
                  <strong style={{ fontSize: 13 }}>Visitor Passes by Category</strong>
                  {reports.visitorsByCategory.length === 0 ? (
                    <p style={{ fontSize: 12, color: "var(--text-muted)" }}>No passes logged yet.</p>
                  ) : (
                    reports.visitorsByCategory.map((v) => (
                      <div key={v.category} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0" }}>
                        <span>{v.category}</span>
                        <strong>{v.count}</strong>
                      </div>
                    ))
                  )}
                </div>
                <div className="card" style={{ background: "var(--bg)" }}>
                  <strong style={{ fontSize: 13 }}>Deliveries by Status</strong>
                  {reports.deliveriesByStatus.length === 0 ? (
                    <p style={{ fontSize: 12, color: "var(--text-muted)" }}>No deliveries logged yet.</p>
                  ) : (
                    reports.deliveriesByStatus.map((d) => (
                      <div key={d.status} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0" }}>
                        <span>{d.status}</span>
                        <strong>{d.count}</strong>
                      </div>
                    ))
                  )}
                </div>
                <div className="card" style={{ background: "var(--bg)" }}>
                  <strong style={{ fontSize: 13 }}>Incidents by Category &amp; Priority</strong>
                  {reports.incidentsByCategory.length === 0 ? (
                    <p style={{ fontSize: 12, color: "var(--text-muted)" }}>No incidents logged yet.</p>
                  ) : (
                    reports.incidentsByCategory.map((i, idx) => (
                      <div key={`${i.category}-${idx}`} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0" }}>
                        <span>{i.category} ({i.priority})</span>
                        <strong>{i.count}</strong>
                      </div>
                    ))
                  )}
                </div>
                <div className="card" style={{ background: "var(--bg)" }}>
                  <strong style={{ fontSize: 13 }}>Patrol Executions by Status</strong>
                  {reports.patrolsByStatus.length === 0 ? (
                    <p style={{ fontSize: 12, color: "var(--text-muted)" }}>No patrol runs logged yet.</p>
                  ) : (
                    reports.patrolsByStatus.map((p) => (
                      <div key={p.status} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "4px 0" }}>
                        <span>{p.status}</span>
                        <strong>{p.count}</strong>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
