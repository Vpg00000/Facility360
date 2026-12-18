"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  HardHat,
  LayoutDashboard,
  Wrench,
  XCircle,
} from "lucide-react";
import { apiRequest, ApiClientError } from "../lib/api";
import { KpiCard, PageLoader, ResponsiveTable } from "./ui";

// ---------------------------------------------------------------------------
// Types (loose — API returns Prisma models)
// ---------------------------------------------------------------------------

type Wo = {
  id: string;
  woNumber: string;
  title: string;
  type: string;
  priority: string;
  status: string;
  verificationStatus?: string | null;
  propertyId: string;
  createdAt: string;
  slaDueAt?: string | null;
  assignedTo?: { profile?: { fullName?: string } | null } | null;
  team?: { name: string } | null;
  asset?: { name: string } | null;
};

type PmPlan = {
  id: string;
  code: string;
  name: string;
  frequency: string;
  priority: string;
  category: string;
  isActive: boolean;
  asset?: { name: string } | null;
  property?: { name: string } | null;
};

type Occurrence = {
  id: string;
  scheduledAt: string;
  dueAt: string;
  status: string;
  generatedWorkOrderId?: string | null;
  plan?: { name: string; code: string } | null;
};

type Meter = {
  id: string;
  code: string;
  name: string;
  meterType: string;
  unitOfMeasurement: string;
  currentReading?: string | null;
  nextServiceThreshold?: string | null;
  thresholdWarning?: string | null;
};

type Inspection = {
  id: string;
  inspectionNumber?: string;
  status: string;
  overallResult?: string | null;
  scheduledAt?: string;
  completedAt?: string | null;
  template?: { name: string } | null;
  property?: { name: string } | null;
};

type Team = { id: string; code: string; name: string; type: string; isActive: boolean };
type Technician = {
  id: string;
  userId: string;
  tradeDiscipline: string;
  skillLevel: string;
  user?: { profile?: { fullName?: string } | null; email?: string } | null;
  team?: { name: string } | null;
};

type Breakdown = {
  id: string;
  breakdownNumber?: string;
  title: string;
  status: string;
  severity?: string | null;
  downtimeMinutes?: number | null;
  detectedAt: string;
  asset?: { name: string } | null;
};

type Downtime = {
  id: string;
  startAt: string;
  endAt?: string | null;
  durationMinutes?: number | null;
  reason?: string | null;
  asset?: { name: string } | null;
};

type Permit = {
  id: string;
  permitNumber: string;
  permitType: string;
  status: string;
  validFrom?: string;
  validUntil?: string;
};

type JobPlan = { id: string; code: string; name: string; version: number; category: string; isActive: boolean };
type InspectionTemplate = { id: string; code: string; name: string; version: number; category: string };
type ChecklistTemplate = { id: string; code: string; name: string; category: string };

type Dashboard = {
  workOrders: {
    totalOpen: number;
    overdue: number;
    pendingVerification: number;
    completedLast30d: number;
    avgCompletionHours: number | null;
    openByStatus: Record<string, number>;
  };
  preventiveMaintenance: {
    dueOccurrences: number;
    overdueOccurrences: number;
    generatedLast30d: number;
    compliancePercent: number | null;
  };
  operations: {
    pendingDispatches: number;
    pendingMaterialApprovals: number;
    pendingSafetyPermits: number;
    breakdownsLast30d: number;
    downtimeMinutesLast30d: number;
    downtimeEventsLast30d: number;
  };
  meters: { tracked: number; alerting: number };
};

const SUB_TABS = [
  { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={14} /> },
  { id: "workorders", label: "Work Orders", icon: <Wrench size={14} /> },
  { id: "pm", label: "PM Plans", icon: <CalendarClock size={14} /> },
  { id: "meters", label: "Meters", icon: <Gauge size={14} /> },
  { id: "inspections", label: "Inspections", icon: <ClipboardCheck size={14} /> },
  { id: "teams", label: "Teams & Techs", icon: <HardHat size={14} /> },
  { id: "breakdowns", label: "Breakdowns", icon: <AlertTriangle size={14} /> },
  { id: "permits", label: "Safety Permits", icon: <CheckCircle2 size={14} /> },
  { id: "templates", label: "Templates", icon: <ClipboardCheck size={14} /> },
  { id: "schedule", label: "Schedule & Reports", icon: <CalendarClock size={14} /> },
];

const WO_STATUSES = [
  "DRAFT", "SUBMITTED", "PENDING_APPROVAL", "APPROVED", "REJECTED", "PLANNED",
  "READY_FOR_DISPATCH", "ASSIGNED", "ACCEPTED", "IN_PROGRESS", "ON_HOLD",
  "WAITING_FOR_PARTS", "WAITING_FOR_VENDOR", "WAITING_FOR_ACCESS",
  "WAITING_FOR_APPROVAL", "COMPLETION_SUBMITTED", "PENDING_VERIFICATION",
  "VERIFICATION_REJECTED", "VERIFIED", "COMPLETED", "CLOSED", "CANCELLED",
];

const WO_TYPES = ["CORRECTIVE", "PREVENTIVE", "INSPECTION", "REACTIVE", "PREDICTIVE", "SHUTDOWN"];
const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT", "CRITICAL"];
const CATEGORIES = [
  "ELECTRICAL", "PLUMBING", "HVAC", "LIFT", "FIRE_SAFETY", "CIVIL",
  "SECURITY", "IT_NETWORK", "ELEVATOR", "GENERATOR", "SOLAR", "WATER_TREATMENT",
  "CLEANING", "PEST_CONTROL", "LANDSCAPING", "OTHER",
];

function errMsg(err: unknown): string {
  return err instanceof ApiClientError ? err.message : err instanceof Error ? err.message : "Request failed";
}

export function MaintenanceWorkspace({
  token,
  tenantId,
  propertyId,
}: {
  token: string | null;
  tenantId: string | null;
  propertyId: string;
}) {
  const [sub, setSub] = useState("dashboard");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const act = useCallback(
    async (fn: () => Promise<unknown>, okMsg?: string) => {
      setError(null);
      try {
        await fn();
        if (okMsg) setNotice(okMsg);
        setReloadTick((t) => t + 1);
      } catch (err) {
        setError(errMsg(err));
      }
    },
    []
  );

  const q = `?propertyId=${propertyId}`;
  const api = useCallback(
    <T,>(path: string, options: { method?: string; body?: unknown } = {}) =>
      apiRequest<T>(path, { token, tenantId, ...options }),
    [token, tenantId]
  );

  const [reloadTick, setReloadTick] = useState(0);

  // ---- Dashboard ----
  const [dash, setDash] = useState<Dashboard | null>(null);
  // ---- Work orders ----
  const [wos, setWos] = useState<{ items: Wo[]; total: number } | null>(null);
  const [woStatusFilter, setWoStatusFilter] = useState("");
  const [woTypeFilter, setWoTypeFilter] = useState("");
  const [woForm, setWoForm] = useState({ title: "", description: "", type: "CORRECTIVE", priority: "NORMAL", category: "OTHER" });
  const [woDetail, setWoDetail] = useState<Wo | null>(null);
  // ---- PM ----
  const [plans, setPlans] = useState<PmPlan[]>([]);
  const [occurrences, setOccurrences] = useState<Occurrence[]>([]);
  const [planForm, setPlanForm] = useState({ name: "", code: "", frequency: "MONTHLY", priority: "NORMAL", category: "OTHER" });
  // ---- Meters ----
  const [meters, setMeters] = useState<Meter[]>([]);
  const [readingForm, setReadingForm] = useState<Record<string, string>>({});
  const [meterForm, setMeterForm] = useState({ name: "", code: "", meterType: "RUNNING_HOURS", unitOfMeasurement: "hrs", currentReading: "0", nextServiceThreshold: "" });
  // ---- Inspections ----
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [inspTemplates, setInspTemplates] = useState<InspectionTemplate[]>([]);
  const [inspForm, setInspForm] = useState({ inspectionTemplateId: "", scheduledAt: "" });
  // ---- Teams ----
  const [teams, setTeams] = useState<Team[]>([]);
  const [techs, setTechs] = useState<Technician[]>([]);
  const [teamForm, setTeamForm] = useState({ name: "", code: "", type: "MULTI_SKILLED" });
  const [dispatchForm, setDispatchForm] = useState<Record<string, { technicianId: string; teamId: string }>>({});
  // ---- Breakdowns / downtime ----
  const [breakdowns, setBreakdowns] = useState<Breakdown[]>([]);
  const [downtimes, setDowntimes] = useState<Downtime[]>([]);
  const [breakdownForm, setBreakdownForm] = useState({ title: "", description: "", severity: "MEDIUM" });
  // ---- Permits ----
  const [permits, setPermits] = useState<Permit[]>([]);
  const [permitForm, setPermitForm] = useState({ permitType: "HOT_WORK", title: "", validFrom: "", validUntil: "" });
  // ---- Templates ----
  const [jobPlans, setJobPlans] = useState<JobPlan[]>([]);
  const [checklistTemplates, setChecklistTemplates] = useState<ChecklistTemplate[]>([]);
  // ---- Schedule & Reports ----
  const [scheduleRows, setScheduleRows] = useState<Array<{ id: string; woNumber: string; title: string; priority: string; status: string; plannedStartAt: string | null }>>([]);
  const [reportData, setReportData] = useState<{
    mttrHours: number | null;
    mtbfHours: number | null;
    pmCompliancePercent: number | null;
    totalDowntimeMinutes: number;
  } | null>(null);

  // Load data per sub-tab
  useEffect(() => {
    if (!token || !tenantId || !propertyId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        switch (sub) {
          case "dashboard": {
            const d = await api<Dashboard>(`/work-orders/dashboard${q}`);
            if (!cancelled) setDash(d);
            break;
          }
          case "workorders": {
            const params = new URLSearchParams({ propertyId });
            if (woStatusFilter) params.set("status", woStatusFilter);
            if (woTypeFilter) params.set("type", woTypeFilter);
            const w = await api<{ items: Wo[]; total: number }>(`/work-orders?${params.toString()}`);
            if (!cancelled) setWos(w);
            break;
          }
          case "pm": {
            const [p, o] = await Promise.all([
              api<PmPlan[]>(`/work-orders/pm/plans${q}`),
              api<Occurrence[]>(`/work-orders/pm/occurrences${q}&status=PENDING`),
            ]);
            if (!cancelled) {
              setPlans(p);
              setOccurrences(o);
            }
            break;
          }
          case "meters": {
            const m = await api<Meter[]>(`/work-orders/meters${q}`);
            if (!cancelled) setMeters(m);
            break;
          }
          case "inspections": {
            const [i, t] = await Promise.all([
              api<Inspection[]>(`/work-orders/inspections${q}`),
              api<InspectionTemplate[]>("/work-orders/inspection-templates"),
            ]);
            if (!cancelled) {
              setInspections(i);
              setInspTemplates(t);
            }
            break;
          }
          case "teams": {
            const [t, tech] = await Promise.all([
              api<Team[]>("/work-orders/teams"),
              api<Technician[]>("/work-orders/technicians"),
            ]);
            if (!cancelled) {
              setTeams(t);
              setTechs(tech);
            }
            break;
          }
          case "breakdowns": {
            const [b, d] = await Promise.all([
              api<Breakdown[]>(`/work-orders/breakdowns${q}`),
              api<Downtime[]>(`/work-orders/downtimes${q}`),
            ]);
            if (!cancelled) {
              setBreakdowns(b);
              setDowntimes(d);
            }
            break;
          }
          case "permits": {
            const p = await api<Permit[]>(`/work-orders/safety-permits${q}`);
            if (!cancelled) setPermits(p);
            break;
          }
          case "templates": {
            const [jp, ct, it] = await Promise.all([
              api<JobPlan[]>("/work-orders/job-plans"),
              api<ChecklistTemplate[]>("/work-orders/checklist-templates"),
              api<InspectionTemplate[]>("/work-orders/inspection-templates"),
            ]);
            if (!cancelled) {
              setJobPlans(jp);
              setChecklistTemplates(ct);
              setInspTemplates(it);
            }
            break;
          }
          case "schedule": {
            const [sch, rep] = await Promise.all([
              api<typeof scheduleRows>(`/work-orders/schedule${q}`),
              api<typeof reportData>(`/work-orders/reports${q}`),
            ]);
            if (!cancelled) {
              setScheduleRows(sch);
              setReportData(rep);
            }
            break;
          }
        }
      } catch (err) {
        if (!cancelled) setError(errMsg(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [sub, token, tenantId, propertyId, q, woStatusFilter, woTypeFilter, reloadTick, api]);

  const openWo = async (id: string) => {
    try {
      const detail = await api<Wo & Record<string, unknown>>(`/work-orders/${id}`);
      setWoDetail(detail as Wo);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {SUB_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`btn btn-sm ${sub === t.id ? "btn-primary" : ""}`}
            onClick={() => setSub(t.id)}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}
      {loading && <PageLoader label="Loading maintenance data…" />}

      {/* ============================ DASHBOARD ============================ */}
      {!loading && sub === "dashboard" && dash && (
        <>
          <div className="grid-kpi">
            <KpiCard label="Open Work Orders" value={dash.workOrders.totalOpen} />
            <KpiCard label="Overdue WOs" value={dash.workOrders.overdue} />
            <KpiCard label="Pending Verification" value={dash.workOrders.pendingVerification} />
            <KpiCard label="Completed (30d)" value={dash.workOrders.completedLast30d} />
            <KpiCard
              label="Avg Completion"
              value={dash.workOrders.avgCompletionHours != null ? `${dash.workOrders.avgCompletionHours}h` : "—"}
            />
            <KpiCard label="PM Compliance" value={dash.preventiveMaintenance.compliancePercent != null ? `${dash.preventiveMaintenance.compliancePercent}%` : "—"} />
            <KpiCard label="PM Due / Overdue" value={`${dash.preventiveMaintenance.dueOccurrences} / ${dash.preventiveMaintenance.overdueOccurrences}`} />
            <KpiCard label="Pending Dispatches" value={dash.operations.pendingDispatches} />
            <KpiCard label="Material Approvals" value={dash.operations.pendingMaterialApprovals} />
            <KpiCard label="Open Permits" value={dash.operations.pendingSafetyPermits} />
            <KpiCard label="Breakdowns (30d)" value={dash.operations.breakdownsLast30d} />
            <KpiCard label="Downtime (30d)" value={`${dash.operations.downtimeMinutesLast30d}m`} />
            <KpiCard label="Meters Tracked / Alerting" value={`${dash.meters.tracked} / ${dash.meters.alerting}`} />
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Open Work Orders by Status</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {Object.entries(dash.workOrders.openByStatus).map(([status, count]) => (
                <span key={status} className="badge badge-trial">
                  {status}: {count}
                </span>
              ))}
              {Object.keys(dash.workOrders.openByStatus).length === 0 && <span className="muted">No open work orders.</span>}
            </div>
          </div>
        </>
      )}

      {/* ============================ WORK ORDERS ============================ */}
      {!loading && sub === "workorders" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Work Order</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  await api("/work-orders", {
                    method: "POST",
                    body: { propertyId, ...woForm },
                  });
                  setWoForm({ title: "", description: "", type: "CORRECTIVE", priority: "NORMAL", category: "OTHER" });
                }, "Work order created.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Title" required value={woForm.title} onChange={(e) => setWoForm({ ...woForm, title: e.target.value })} />
              <input className="input" placeholder="Description" required value={woForm.description} onChange={(e) => setWoForm({ ...woForm, description: e.target.value })} />
              <select className="select" value={woForm.type} onChange={(e) => setWoForm({ ...woForm, type: e.target.value })}>
                {WO_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select className="select" value={woForm.priority} onChange={(e) => setWoForm({ ...woForm, priority: e.target.value })}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <select className="select" value={woForm.category} onChange={(e) => setWoForm({ ...woForm, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
              </select>
              <button type="submit" className="btn btn-primary">Create</button>
            </form>
          </div>

          <div className="card">
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ margin: 0, flex: 1 }}>Work Orders ({wos?.total ?? 0})</h3>
              <select className="select" style={{ width: "auto" }} value={woStatusFilter} onChange={(e) => setWoStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {WO_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select className="select" style={{ width: "auto" }} value={woTypeFilter} onChange={(e) => setWoTypeFilter(e.target.value)}>
                <option value="">All types</option>
                {WO_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <ResponsiveTable
              rows={wos?.items ?? []}
              rowKey={(wo) => wo.id}
              emptyMessage="No work orders found."
              columns={[
                { key: "wo", label: "WO #", primary: true, render: (wo) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{wo.woNumber}</span> <strong>{wo.title}</strong></> },
                { key: "type", label: "Type", render: (wo) => <span className="badge">{wo.type}</span> },
                { key: "priority", label: "Priority", render: (wo) => <span className="badge">{wo.priority}</span> },
                { key: "assignee", label: "Assignee", render: (wo) => wo.assignedTo?.profile?.fullName ?? wo.team?.name ?? "—" },
                { key: "status", label: "Status", render: (wo) => <span className="badge badge-trial">{wo.status}</span> },
                {
                  key: "actions", label: "Actions",
                  render: (wo) => (
                    <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-sm" onClick={() => void openWo(wo.id)}>Open</button>
                      {wo.status === "PENDING_VERIFICATION" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            const notes = window.prompt("Verification notes (required):", "");
                            if (!notes?.trim()) return;
                            void act(() => api(`/work-orders/${wo.id}`, { method: "PATCH", body: { status: "COMPLETED", completionNotes: notes.trim() } }), "Work order verified.");
                          }}
                        >
                          Verify
                        </button>
                      )}
                      {!["COMPLETED", "CLOSED", "CANCELLED"].includes(wo.status) && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            const status = window.prompt(`Set status (${WO_STATUSES.join(", ")}):`, "");
                            if (!status || !WO_STATUSES.includes(status)) return;
                            void act(() => api(`/work-orders/${wo.id}`, { method: "PATCH", body: { status } }), "Status updated.");
                          }}
                        >
                          Status
                        </button>
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </div>

          {woDetail && (
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0 }}>{woDetail.woNumber} — {woDetail.title}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setWoDetail(null)}>
                  <XCircle size={14} /> Close
                </button>
              </div>
              <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, background: "var(--bg-subtle, #f6f7f9)", padding: 12, borderRadius: 8 }}>
                {JSON.stringify(woDetail, null, 2)}
              </pre>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginTop: 10 }}>
                <div>
                  <label className="label">Dispatch to technician</label>
                  <DispatchRow
                    woId={woDetail.id}
                    techs={techs}
                    teams={teams}
                    value={dispatchForm[woDetail.id] ?? { technicianId: "", teamId: "" }}
                    onChange={(v) => setDispatchForm({ ...dispatchForm, [woDetail.id]: v })}
                    onSubmit={() =>
                      void act(async () => {
                        const d = dispatchForm[woDetail.id] ?? { technicianId: "", teamId: "" };
                        await api("/work-orders/dispatch", {
                          method: "POST",
                          body: { workOrderId: woDetail.id, technicianId: d.technicianId || undefined, teamId: d.teamId || undefined },
                        });
                        setWoDetail(null);
                      }, "Work order dispatched.")
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ============================ PM PLANS ============================ */}
      {!loading && sub === "pm" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create PM Plan</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  await api("/work-orders/pm/plans", { method: "POST", body: { propertyId, ...planForm } });
                  setPlanForm({ name: "", code: "", frequency: "MONTHLY", priority: "NORMAL", category: "OTHER" });
                }, "PM plan created.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Plan name" required value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} />
              <input className="input" placeholder="Code" required value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })} />
              <select className="select" value={planForm.frequency} onChange={(e) => setPlanForm({ ...planForm, frequency: e.target.value })}>
                {["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY", "CUSTOM"].map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <select className="select" value={planForm.priority} onChange={(e) => setPlanForm({ ...planForm, priority: e.target.value })}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <select className="select" value={planForm.category} onChange={(e) => setPlanForm({ ...planForm, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
              </select>
              <button type="submit" className="btn btn-primary">Create Plan</button>
            </form>
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void act(() => api("/work-orders/pm/generate-due", { method: "POST", body: {} }), "Due PM sweep complete.")}
              >
                Run Due PM Sweep
              </button>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Maintenance Plans ({plans.length})</h3>
            <ResponsiveTable
              rows={plans}
              rowKey={(p) => p.id}
              emptyMessage="No PM plans configured."
              columns={[
                { key: "plan", label: "Plan", primary: true, render: (p) => <><strong>{p.name}</strong> <span className="muted">({p.code})</span></> },
                { key: "frequency", label: "Frequency", render: (p) => <span className="badge">{p.frequency}</span> },
                { key: "category", label: "Category", render: (p) => p.category },
                { key: "property", label: "Property", render: (p) => p.property?.name ?? "—" },
                { key: "active", label: "Active", render: (p) => (p.isActive ? "Yes" : "No") },
              ]}
            />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Pending Occurrences ({occurrences.length})</h3>
            <ResponsiveTable
              rows={occurrences}
              rowKey={(o) => o.id}
              emptyMessage="No pending occurrences."
              columns={[
                { key: "plan", label: "Plan", primary: true, render: (o) => o.plan?.name ?? "—" },
                { key: "scheduled", label: "Scheduled", render: (o) => new Date(o.scheduledAt).toLocaleString("en-IN") },
                { key: "due", label: "Due", render: (o) => new Date(o.dueAt).toLocaleString("en-IN") },
                { key: "status", label: "Status", render: (o) => <span className="badge badge-trial">{o.status}</span> },
                {
                  key: "gen", label: "",
                  render: (o) => (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => void act(() => api(`/work-orders/pm/occurrences/${o.id}/generate-wo`, { method: "POST", body: {} }), "Work order generated from occurrence.")}
                    >
                      Generate WO
                    </button>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {/* ============================ METERS ============================ */}
      {!loading && sub === "meters" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Register Meter</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  await api("/work-orders/meters", {
                    method: "POST",
                    body: {
                      propertyId,
                      ...meterForm,
                      currentReading: Number(meterForm.currentReading),
                      nextServiceThreshold: meterForm.nextServiceThreshold ? Number(meterForm.nextServiceThreshold) : undefined,
                    },
                  });
                  setMeterForm({ name: "", code: "", meterType: "RUNNING_HOURS", unitOfMeasurement: "hrs", currentReading: "0", nextServiceThreshold: "" });
                }, "Meter registered.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Meter name" required value={meterForm.name} onChange={(e) => setMeterForm({ ...meterForm, name: e.target.value })} />
              <input className="input" placeholder="Code" required value={meterForm.code} onChange={(e) => setMeterForm({ ...meterForm, code: e.target.value })} />
              <select className="select" value={meterForm.meterType} onChange={(e) => setMeterForm({ ...meterForm, meterType: e.target.value })}>
                {["RUNNING_HOURS", "CYCLE_COUNT", "ENERGY_KWH", "WATER_LITRES", "PRESSURE_BAR", "TEMPERATURE_C", "CUSTOM"].map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
              </select>
              <input className="input" placeholder="Unit (hrs, kWh…)" required value={meterForm.unitOfMeasurement} onChange={(e) => setMeterForm({ ...meterForm, unitOfMeasurement: e.target.value })} />
              <input className="input" placeholder="Current reading" type="number" value={meterForm.currentReading} onChange={(e) => setMeterForm({ ...meterForm, currentReading: e.target.value })} />
              <input className="input" placeholder="Service threshold" type="number" value={meterForm.nextServiceThreshold} onChange={(e) => setMeterForm({ ...meterForm, nextServiceThreshold: e.target.value })} />
              <button type="submit" className="btn btn-primary">Add Meter</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Meters ({meters.length})</h3>
            <ResponsiveTable
              rows={meters}
              rowKey={(m) => m.id}
              emptyMessage="No meters registered."
              columns={[
                { key: "meter", label: "Meter", primary: true, render: (m) => <><strong>{m.name}</strong> <span className="muted">({m.code})</span></> },
                { key: "type", label: "Type", render: (m) => <span className="badge">{m.meterType}</span> },
                { key: "reading", label: "Reading", render: (m) => `${m.currentReading ?? "—"} ${m.unitOfMeasurement}` },
                { key: "threshold", label: "Threshold", render: (m) => (m.nextServiceThreshold ? `${m.nextServiceThreshold} ${m.unitOfMeasurement}` : "—") },
                {
                  key: "submit", label: "New Reading",
                  render: (m) => (
                    <span style={{ display: "flex", gap: 6 }}>
                      <input
                        className="input"
                        style={{ width: 110 }}
                        type="number"
                        placeholder="Value"
                        value={readingForm[m.id] ?? ""}
                        onChange={(e) => setReadingForm({ ...readingForm, [m.id]: e.target.value })}
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          const v = Number(readingForm[m.id]);
                          if (!v && v !== 0) return;
                          void act(() => api("/work-orders/meters/readings", {
                            method: "POST",
                            body: { meterId: m.id, readingValue: v, readingAt: new Date().toISOString(), source: "MANUAL" },
                          }), "Reading submitted.");
                        }}
                      >
                        Submit
                      </button>
                    </span>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {/* ============================ INSPECTIONS ============================ */}
      {!loading && sub === "inspections" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Schedule Inspection</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inspForm.inspectionTemplateId) return;
                void act(() => api("/work-orders/inspections", {
                  method: "POST",
                  body: { propertyId, inspectionTemplateId: inspForm.inspectionTemplateId, scheduledAt: inspForm.scheduledAt || undefined },
                }), "Inspection scheduled.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}
            >
              <select className="select" value={inspForm.inspectionTemplateId} onChange={(e) => setInspForm({ ...inspForm, inspectionTemplateId: e.target.value })}>
                <option value="">Select inspection template…</option>
                {inspTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} (v{t.version})</option>)}
              </select>
              <input className="input" type="datetime-local" value={inspForm.scheduledAt} onChange={(e) => setInspForm({ ...inspForm, scheduledAt: e.target.value })} />
              <button type="submit" className="btn btn-primary">Schedule</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Inspections ({inspections.length})</h3>
            <ResponsiveTable
              rows={inspections}
              rowKey={(i) => i.id}
              emptyMessage="No inspections scheduled."
              columns={[
                { key: "insp", label: "Inspection", primary: true, render: (i) => <strong>{i.template?.name ?? i.inspectionNumber ?? i.id.slice(0, 8)}</strong> },
                { key: "scheduled", label: "Scheduled", render: (i) => (i.scheduledAt ? new Date(i.scheduledAt).toLocaleString("en-IN") : "—") },
                { key: "status", label: "Status", render: (i) => <span className="badge badge-trial">{i.status}</span> },
                { key: "result", label: "Result", render: (i) => (i.overallResult ? <span className="badge">{i.overallResult}</span> : "—") },
                {
                  key: "complete", label: "",
                  render: (i) =>
                    i.status !== "COMPLETED" ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          const result = window.prompt("Overall result (PASS, PASS_WITH_OBSERVATION, FAIL, NOT_APPLICABLE):", "PASS");
                          if (!result) return;
                          void act(() => api(`/work-orders/inspections/${i.id}/complete`, {
                            method: "PATCH",
                            body: { overallResult: result, notes: "Completed via web console" },
                          }), "Inspection completed.");
                        }}
                      >
                        Complete
                      </button>
                    ) : null,
                },
              ]}
            />
          </div>
        </>
      )}

      {/* ============================ TEAMS & TECHS ============================ */}
      {!loading && sub === "teams" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Maintenance Team</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  await api("/work-orders/teams", { method: "POST", body: teamForm });
                  setTeamForm({ name: "", code: "", type: "MULTI_SKILLED" });
                }, "Team created.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Team name" required value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} />
              <input className="input" placeholder="Code" required value={teamForm.code} onChange={(e) => setTeamForm({ ...teamForm, code: e.target.value })} />
              <select className="select" value={teamForm.type} onChange={(e) => setTeamForm({ ...teamForm, type: e.target.value })}>
                {["GENERAL", "HVAC", "PLUMBING", "ELECTRICAL", "LIFT", "UTILITY", "MULTI_SKILLED", "VENDOR", "BUILDING_AUTOMATION", "SECURITY_SYSTEMS", "FIRE_SAFETY", "CLEANING"].map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
              </select>
              <button type="submit" className="btn btn-primary">Create Team</button>
            </form>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Teams ({teams.length})</h3>
              <ResponsiveTable
                rows={teams}
                rowKey={(t) => t.id}
                emptyMessage="No teams configured."
                columns={[
                  { key: "team", label: "Team", primary: true, render: (t) => <><strong>{t.name}</strong> <span className="muted">({t.code})</span></> },
                  { key: "type", label: "Type", render: (t) => <span className="badge">{t.type}</span> },
                  { key: "active", label: "Active", render: (t) => (t.isActive ? "Yes" : "No") },
                ]}
              />
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Technicians ({techs.length})</h3>
              <ResponsiveTable
                rows={techs}
                rowKey={(t) => t.id}
                emptyMessage="No technician profiles."
                columns={[
                  { key: "tech", label: "Technician", primary: true, render: (t) => <strong>{t.user?.profile?.fullName ?? t.user?.email ?? t.id.slice(0, 8)}</strong> },
                  { key: "trade", label: "Trade", render: (t) => t.tradeDiscipline },
                  { key: "level", label: "Level", render: (t) => <span className="badge">{t.skillLevel}</span> },
                  { key: "team", label: "Team", render: (t) => t.team?.name ?? "—" },
                ]}
              />
            </div>
          </div>
        </>
      )}

      {/* ============================ BREAKDOWNS ============================ */}
      {!loading && sub === "breakdowns" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Report Breakdown</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(() => api("/work-orders/breakdowns", {
                  method: "POST",
                  body: { propertyId, ...breakdownForm },
                }), "Breakdown reported.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Title" required value={breakdownForm.title} onChange={(e) => setBreakdownForm({ ...breakdownForm, title: e.target.value })} />
              <input className="input" placeholder="Description" value={breakdownForm.description} onChange={(e) => setBreakdownForm({ ...breakdownForm, description: e.target.value })} />
              <select className="select" value={breakdownForm.severity} onChange={(e) => setBreakdownForm({ ...breakdownForm, severity: e.target.value })}>
                {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <button type="submit" className="btn btn-primary">Report</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Breakdowns ({breakdowns.length})</h3>
            <ResponsiveTable
              rows={breakdowns}
              rowKey={(b) => b.id}
              emptyMessage="No breakdowns recorded."
              columns={[
                { key: "bd", label: "Breakdown", primary: true, render: (b) => <><strong>{b.title}</strong> <span className="muted">{b.breakdownNumber ?? ""}</span></> },
                { key: "asset", label: "Asset", render: (b) => b.asset?.name ?? "—" },
                { key: "severity", label: "Severity", render: (b) => <span className="badge">{b.severity ?? "—"}</span> },
                { key: "downtime", label: "Downtime", render: (b) => (b.downtimeMinutes != null ? `${b.downtimeMinutes}m` : "—") },
                { key: "status", label: "Status", render: (b) => <span className="badge badge-trial">{b.status}</span> },
                {
                  key: "resolve", label: "",
                  render: (b) =>
                    b.status !== "RESOLVED" && b.status !== "CLOSED" ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          const resolution = window.prompt("Resolution notes:", "");
                          if (!resolution) return;
                          void act(() => api(`/work-orders/breakdowns/${b.id}/resolve`, { method: "PATCH", body: { resolutionNotes: resolution } }), "Breakdown resolved.");
                        }}
                      >
                        Resolve
                      </button>
                    ) : null,
                },
              ]}
            />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Downtime Records ({downtimes.length})</h3>
            <ResponsiveTable
              rows={downtimes}
              rowKey={(d) => d.id}
              emptyMessage="No downtime recorded."
              columns={[
                { key: "start", label: "Start", primary: true, render: (d) => new Date(d.startAt).toLocaleString("en-IN") },
                { key: "end", label: "End", render: (d) => (d.endAt ? new Date(d.endAt).toLocaleString("en-IN") : "Ongoing") },
                { key: "duration", label: "Duration", render: (d) => (d.durationMinutes != null ? `${d.durationMinutes}m` : "—") },
                { key: "reason", label: "Reason", render: (d) => d.reason ?? "—" },
                { key: "asset", label: "Asset", render: (d) => d.asset?.name ?? "—" },
              ]}
            />
          </div>
        </>
      )}

      {/* ============================ PERMITS ============================ */}
      {!loading && sub === "permits" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Request Safety Permit</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(() => api("/work-orders/safety-permits", {
                  method: "POST",
                  body: {
                    propertyId,
                    permitType: permitForm.permitType,
                    title: permitForm.title,
                    validFrom: permitForm.validFrom || undefined,
                    validUntil: permitForm.validUntil || undefined,
                  },
                }), "Permit requested.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}
            >
              <select className="select" value={permitForm.permitType} onChange={(e) => setPermitForm({ ...permitForm, permitType: e.target.value })}>
                {["HOT_WORK", "CONFINED_SPACE", "ELECTRICAL", "HEIGHT", "EXCAVATION", "GENERAL"].map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
              </select>
              <input className="input" placeholder="Title / scope" required value={permitForm.title} onChange={(e) => setPermitForm({ ...permitForm, title: e.target.value })} />
              <input className="input" type="datetime-local" value={permitForm.validFrom} onChange={(e) => setPermitForm({ ...permitForm, validFrom: e.target.value })} />
              <input className="input" type="datetime-local" value={permitForm.validUntil} onChange={(e) => setPermitForm({ ...permitForm, validUntil: e.target.value })} />
              <button type="submit" className="btn btn-primary">Request</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Safety Permits ({permits.length})</h3>
            <ResponsiveTable
              rows={permits}
              rowKey={(p) => p.id}
              emptyMessage="No permits."
              columns={[
                { key: "permit", label: "Permit", primary: true, render: (p) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{p.permitNumber}</span> <strong>{p.permitType}</strong></> },
                { key: "status", label: "Status", render: (p) => <span className="badge badge-trial">{p.status}</span> },
                { key: "valid", label: "Valid", render: (p) => (p.validUntil ? `${new Date(p.validFrom ?? "").toLocaleDateString("en-IN")} → ${new Date(p.validUntil).toLocaleDateString("en-IN")}` : "—") },
                {
                  key: "approve", label: "",
                  render: (p) =>
                    p.status === "DRAFT" || p.status === "SUBMITTED" ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => void act(() => api(`/work-orders/safety-permits/${p.id}/approve`, { method: "PATCH", body: {} }), "Permit approved.")}
                      >
                        Approve
                      </button>
                    ) : null,
                },
              ]}
            />
          </div>
        </>
      )}

      {/* ============================ TEMPLATES ============================ */}
      {!loading && sub === "templates" && (
        <div className="grid-2">
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Job Plans ({jobPlans.length})</h3>
            <ResponsiveTable
              rows={jobPlans}
              rowKey={(j) => j.id}
              emptyMessage="No job plans."
              columns={[
                { key: "plan", label: "Job Plan", primary: true, render: (j) => <><strong>{j.name}</strong> <span className="muted">({j.code})</span></> },
                { key: "version", label: "Version", render: (j) => `v${j.version}` },
                { key: "category", label: "Category", render: (j) => j.category },
              ]}
            />
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Checklist Templates ({checklistTemplates.length})</h3>
            <ResponsiveTable
              rows={checklistTemplates}
              rowKey={(c) => c.id}
              emptyMessage="No checklist templates."
              columns={[
                { key: "tpl", label: "Template", primary: true, render: (c) => <><strong>{c.name}</strong> <span className="muted">({c.code})</span></> },
                { key: "category", label: "Category", render: (c) => c.category },
              ]}
            />
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Inspection Templates ({inspTemplates.length})</h3>
            <ResponsiveTable
              rows={inspTemplates}
              rowKey={(i) => i.id}
              emptyMessage="No inspection templates."
              columns={[
                { key: "tpl", label: "Template", primary: true, render: (i) => <><strong>{i.name}</strong> <span className="muted">({i.code})</span></> },
                { key: "version", label: "Version", render: (i) => `v${i.version}` },
                { key: "category", label: "Category", render: (i) => i.category },
              ]}
            />
          </div>
        </div>
      )}

      {/* ============================ SCHEDULE & REPORTS ============================ */}
      {!loading && sub === "schedule" && (
        <div style={{ display: "grid", gap: 14 }}>
          {reportData && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
              <KpiCard label="MTTR (hrs)" value={reportData.mttrHours != null ? reportData.mttrHours : "—"} />
              <KpiCard label="MTBF (hrs)" value={reportData.mtbfHours != null ? reportData.mtbfHours : "—"} />
              <KpiCard label="PM Compliance" value={reportData.pmCompliancePercent != null ? `${reportData.pmCompliancePercent}%` : "—"} />
              <KpiCard label="Total Downtime" value={`${reportData.totalDowntimeMinutes}m`} />
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Work Schedule ({scheduleRows.length})</h3>
            <ResponsiveTable
              rows={scheduleRows}
              rowKey={(w) => w.id}
              emptyMessage="No scheduled work orders."
              columns={[
                { key: "wo", label: "Work Order", primary: true, render: (w) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{w.woNumber}</span> <strong>{w.title}</strong></> },
                { key: "priority", label: "Priority", render: (w) => w.priority },
                { key: "start", label: "Planned Start", render: (w) => (w.plannedStartAt ? new Date(w.plannedStartAt).toLocaleString("en-IN") : "Unscheduled") },
                { key: "status", label: "Status", render: (w) => <span className="badge badge-trial">{w.status}</span> },
              ]}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function DispatchRow({
  woId,
  techs,
  teams,
  value,
  onChange,
  onSubmit,
}: {
  woId: string;
  techs: Technician[];
  teams: Team[];
  value: { technicianId: string; teamId: string };
  onChange: (v: { technicianId: string; teamId: string }) => void;
  onSubmit: () => void;
}) {
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      <select
        className="select"
        style={{ flex: 1, minWidth: 140 }}
        value={value.technicianId}
        onChange={(e) => onChange({ ...value, technicianId: e.target.value })}
      >
        <option value="">Select technician…</option>
        {techs.map((t) => (
          <option key={t.id} value={t.userId}>
            {t.user?.profile?.fullName ?? t.user?.email ?? t.id.slice(0, 8)}
          </option>
        ))}
      </select>
      <select
        className="select"
        style={{ flex: 1, minWidth: 120 }}
        value={value.teamId}
        onChange={(e) => onChange({ ...value, teamId: e.target.value })}
      >
        <option value="">Select team…</option>
        {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <button type="button" className="btn btn-sm btn-primary" onClick={onSubmit}>
        Dispatch
      </button>
      <span className="muted" style={{ fontSize: 11 }}>WO {woId.slice(0, 8)}</span>
    </div>
  );
}
