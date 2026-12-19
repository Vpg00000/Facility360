"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Users,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { PortalGuard, hasAnyPerm } from "../../components/PortalGuard";
import { PageLoader, ResponsiveTable } from "../../components/ui";

const NAV: NavItem[] = [
  { id: "dashboard", label: "HR Overview", icon: <Users size={16} /> },
  { id: "deployments", label: "Deployments", icon: <Briefcase size={16} /> },
  { id: "rosters", label: "Duty Rosters", icon: <CalendarDays size={16} /> },
  { id: "leave-holidays", label: "Leave & Holidays", icon: <ClipboardList size={16} /> },
  { id: "payroll", label: "Payroll Ready", icon: <DollarSign size={16} /> },
  { id: "self-service", label: "My Self-Service", icon: <CheckCircle2 size={16} /> },
];

export default function HrmsPage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("dashboard");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [summary, setSummary] = useState<{
    total: number;
    byCategory: Record<string, number>;
    byStatus: Record<string, number>;
    activeDeployments: number;
  } | null>(null);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; department: string; designation: string; workforceCategory?: string; lifecycleStatus?: string; user?: { profile?: { fullName?: string } | null } }>>([]);
  const [deployments, setDeployments] = useState<Array<{ id: string; propertyId: string; department: string | null; roleLabel: string | null; status: string; startDate: string; employee?: { employeeCode: string } }>>([]);
  const [rosters, setRosters] = useState<Array<{ id: string; rosterDate: string; status: string; shiftId: string; employee?: { employeeCode: string } }>>([]);
  const [holidays, setHolidays] = useState<Array<{ id: string; holidayDate: string; name: string; category: string }>>([]);
  const [payrollPeriods, setPayrollPeriods] = useState<Array<{ id: string; code: string; periodStart: string; periodEnd: string; status: string; _count?: { inputs: number } }>>([]);
  const [properties, setProperties] = useState<Array<{ id: string; name: string }>>([]);
  const [shifts, setShifts] = useState<Array<{ id: string; name: string }>>([]);
  const [posForm, setPosForm] = useState({ code: "", title: "", department: "OPERATIONS", grade: "L1" });
  const [rosterForm, setRosterForm] = useState({ employeeId: "", propertyId: "", shiftId: "", rosterDate: new Date().toISOString().slice(0, 10) });
  const [depForm, setDepForm] = useState({ employeeId: "", propertyId: "", startDate: new Date().toISOString().slice(0, 10), roleLabel: "" });
  const [holidayForm, setHolidayForm] = useState({ name: "", holidayDate: new Date().toISOString().slice(0, 10), category: "PUBLIC" });
  const [payrollForm, setPayrollForm] = useState({ code: "", periodStart: "", periodEnd: "", cutoffDate: "" });
  const [selfService, setSelfService] = useState<{
    employee: { employeeCode: string; department: string; designation: string; leaveBalances: Array<{ leaveType: string; closingDays: string }> } | null;
    recentAttendance: Array<{ id: string; checkInAt: string; status: string }>;
    upcomingRoster: Array<{ id: string; rosterDate: string; status: string }>;
  } | null>(null);

  const canSalary = Boolean(me?.permissions.includes("hr:workforce:view_sensitive"));
  const canHrRead = Boolean(me?.permissions.includes("hr:workforce:read"));

  const loadAll = async () => {
    if (!token || !tenantId) return;
    setError(null);
    const loadErrors: string[] = [];
    const guard = <T,>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
      p.catch((err) => {
        loadErrors.push(`${label} (${err instanceof Error ? err.message : "failed"})`);
        return fallback;
      });

    const [sumRes, empRes, depRes, rosRes, holRes, payRes, ssRes, propRes, shiftRes] = await Promise.all([
      canHrRead ? guard("HR Summary", apiRequest<typeof summary>("/hrms/summary", { token, tenantId }), null) : Promise.resolve(null),
      canHrRead ? guard("Employees", apiRequest<typeof employees>("/workforce/employees", { token, tenantId }), []) : Promise.resolve([]),
      canHrRead ? guard("Deployments", apiRequest<typeof deployments>("/hrms/deployments", { token, tenantId }), []) : Promise.resolve([]),
      canHrRead ? guard("Rosters", apiRequest<typeof rosters>("/workforce-ops/rosters", { token, tenantId }), []) : Promise.resolve([]),
      guard("Holidays", apiRequest<typeof holidays>("/workforce-ops/holidays", { token, tenantId }), []),
      canSalary ? guard("Payroll Periods", apiRequest<typeof payrollPeriods>("/workforce-ops/payroll/periods", { token, tenantId }), []) : Promise.resolve([]),
      guard("Self-Service", apiRequest<typeof selfService>("/workforce-ops/self-service", { token, tenantId }), null),
      guard("Properties", apiRequest<typeof properties>("/properties", { token, tenantId }), []),
      guard("Shifts", apiRequest<typeof shifts>("/workforce/shifts", { token, tenantId }), []),
    ]);

    setSummary(sumRes);
    setEmployees(empRes);
    setDeployments(depRes);
    setRosters(rosRes);
    setHolidays(holRes);
    setPayrollPeriods(payRes);
    setSelfService(ssRes);
    setProperties(propRes);
    setShifts(shiftRes);
    if (loadErrors.length > 0) {
      setError(`Some sections failed to load: ${loadErrors.join("; ")}`);
    }
  };

  useEffect(() => {
    if (!loading && !token) {
      router.replace("/login");
      return;
    }
    if (token && tenantId && me && hasAnyPerm(me, ["hr:workforce:read", "hr:workforce:manage"])) {
      void loadAll();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, token, tenantId, me]);

  const runAction = async (fn: () => Promise<unknown>, okMsg: string) => {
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

  if (loading || !me) return <PageLoader label="Loading HRMS & Workforce Console…" />;

  if (!hasAnyPerm(me, ["hr:workforce:read", "hr:workforce:manage"])) {
    return (
      <PortalGuard
        requiredAnyPermissions={["hr:workforce:read", "hr:workforce:manage"]}
        title="HRMS Console Restricted"
        description="Human resources and workforce management require HR permissions."
      >
        <div />
      </PortalGuard>
    );
  }

  return (
    <PortalShell
      portalTitle="Workforce & HRMS Console"
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="error-box" style={{ marginBottom: 12 }}>{error}</div>}
      {notice && <div className="notice-box" style={{ marginBottom: 12 }}>{notice}</div>}

      {tab === "dashboard" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div className="grid-3">
            <div className="card">
              <div className="muted">Total Workforce</div>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{summary?.total ?? employees.length}</div>
            </div>
            <div className="card">
              <div className="muted">Active Property Deployments</div>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{summary?.activeDeployments ?? deployments.length}</div>
            </div>
            <div className="card">
              <div className="muted">Direct vs Outsourced</div>
              <div style={{ fontSize: 14, marginTop: 6 }}>
                Direct: {summary?.byCategory?.DIRECT_EMPLOYEE ?? 0} · Outsourced: {summary?.byCategory?.OUTSOURCED ?? 0} · Contractors: {summary?.byCategory?.CONTRACTOR ?? 0}
              </div>
            </div>
          </div>

          {canHrRead && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(() => apiRequest("/hrms/positions", { method: "POST", token, tenantId, body: posForm }), "Job position created.");
              }}
            >
              <input className="input" placeholder="Position Code (e.g. TECH-L1)" value={posForm.code} onChange={(e) => setPosForm({ ...posForm, code: e.target.value })} required />
              <input className="input" placeholder="Title" value={posForm.title} onChange={(e) => setPosForm({ ...posForm, title: e.target.value })} required />
              <input className="input" placeholder="Department" value={posForm.department} onChange={(e) => setPosForm({ ...posForm, department: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Create Position</button>
            </form>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Employee Master Directory</h3>
            <ResponsiveTable
              rows={employees}
              rowKey={(e) => e.id}
              emptyMessage="No employees found."
              columns={[
                { key: "code", label: "Code", primary: true, render: (e) => <span style={{ fontFamily: "monospace" }}>{e.employeeCode}</span> },
                { key: "name", label: "Name", render: (e) => e.user?.profile?.fullName ?? "—" },
                { key: "dept", label: "Department", render: (e) => `${e.department} · ${e.designation}` },
                { key: "cat", label: "Category", render: (e) => e.workforceCategory ?? "DIRECT_EMPLOYEE" },
                { key: "status", label: "Lifecycle", render: (e) => <span className="badge badge-active">{e.lifecycleStatus ?? "ACTIVE"}</span> },
                {
                  key: "offboard",
                  label: "Action",
                  render: (e) =>
                    e.lifecycleStatus !== "SEPARATED" ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void runAction(() => apiRequest(`/hrms/employees/${e.id}/offboard`, { method: "POST", token, tenantId, body: { reason: "Separation processed via HRMS" } }), "Employee offboarded.")}
                      >
                        Offboard
                      </button>
                    ) : null,
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === "deployments" && (
        <div style={{ display: "grid", gap: 16 }}>
          {canHrRead && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiRequest("/hrms/deployments", { method: "POST", token, tenantId, body: { ...depForm, startDate: `${depForm.startDate}T00:00:00.000Z` } }),
                  "Deployment assigned."
                );
              }}
            >
              <select className="select" value={depForm.employeeId} onChange={(e) => setDepForm({ ...depForm, employeeId: e.target.value })} required>
                <option value="">Select Employee</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.employeeCode}</option>)}
              </select>
              <select className="select" value={depForm.propertyId} onChange={(e) => setDepForm({ ...depForm, propertyId: e.target.value })} required>
                <option value="">Select Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" type="date" value={depForm.startDate} onChange={(e) => setDepForm({ ...depForm, startDate: e.target.value })} required />
              <input className="input" placeholder="Role Label (optional)" value={depForm.roleLabel} onChange={(e) => setDepForm({ ...depForm, roleLabel: e.target.value })} />
              <button type="submit" className="btn btn-primary">Assign Deployment</button>
            </form>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Property Deployments</h3>
            <ResponsiveTable
              rows={deployments}
              rowKey={(d) => d.id}
              emptyMessage="No workforce deployments recorded."
              columns={[
                { key: "emp", label: "Employee", primary: true, render: (d) => d.employee?.employeeCode ?? "—" },
                { key: "role", label: "Role / Dept", render: (d) => `${d.roleLabel ?? "—"} (${d.department ?? "—"})` },
                { key: "start", label: "Start", render: (d) => new Date(d.startDate).toLocaleDateString("en-IN") },
                { key: "status", label: "Status", render: (d) => <span className="badge badge-active">{d.status}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {tab === "rosters" && (
        <div style={{ display: "grid", gap: 16 }}>
          {canHrRead && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiRequest("/workforce-ops/rosters", { method: "POST", token, tenantId, body: { ...rosterForm, rosterDate: `${rosterForm.rosterDate}T00:00:00.000Z` } }),
                  "Roster entry scheduled."
                );
              }}
            >
              <select className="select" value={rosterForm.employeeId} onChange={(e) => setRosterForm({ ...rosterForm, employeeId: e.target.value })} required>
                <option value="">Employee</option>
                {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.employeeCode}</option>)}
              </select>
              <select className="select" value={rosterForm.propertyId} onChange={(e) => setRosterForm({ ...rosterForm, propertyId: e.target.value })} required>
                <option value="">Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select className="select" value={rosterForm.shiftId} onChange={(e) => setRosterForm({ ...rosterForm, shiftId: e.target.value })} required>
                <option value="">Shift</option>
                {shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <input className="input" type="date" value={rosterForm.rosterDate} onChange={(e) => setRosterForm({ ...rosterForm, rosterDate: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Schedule Shift</button>
            </form>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Shift Duty Rosters</h3>
            <ResponsiveTable
              rows={rosters}
              rowKey={(r) => r.id}
              emptyMessage="No roster entries scheduled."
              columns={[
                { key: "emp", label: "Employee", primary: true, render: (r) => r.employee?.employeeCode ?? "—" },
                { key: "date", label: "Date", render: (r) => new Date(r.rosterDate).toLocaleDateString("en-IN") },
                { key: "status", label: "Status", render: (r) => <span className="badge">{r.status}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {tab === "leave-holidays" && (
        <div style={{ display: "grid", gap: 16 }}>
          {canHrRead && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiRequest("/workforce-ops/holidays", { method: "POST", token, tenantId, body: { ...holidayForm, holidayDate: `${holidayForm.holidayDate}T00:00:00.000Z` } }),
                  "Holiday added."
                );
              }}
            >
              <input className="input" placeholder="Holiday Name" value={holidayForm.name} onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })} required />
              <input className="input" type="date" value={holidayForm.holidayDate} onChange={(e) => setHolidayForm({ ...holidayForm, holidayDate: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Add Holiday</button>
            </form>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Holiday Calendar</h3>
            <ResponsiveTable
              rows={holidays}
              rowKey={(h) => h.id}
              emptyMessage="No holidays configured."
              columns={[
                { key: "name", label: "Holiday", primary: true, render: (h) => h.name },
                { key: "date", label: "Date", render: (h) => new Date(h.holidayDate).toLocaleDateString("en-IN") },
                { key: "cat", label: "Category", render: (h) => h.category },
              ]}
            />
          </div>
        </div>
      )}

      {tab === "payroll" && (
        <div style={{ display: "grid", gap: 16 }}>
          {canSalary && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () =>
                    apiRequest("/workforce-ops/payroll/periods", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        code: payrollForm.code,
                        periodStart: `${payrollForm.periodStart}T00:00:00.000Z`,
                        periodEnd: `${payrollForm.periodEnd}T23:59:59.000Z`,
                        cutoffDate: `${payrollForm.cutoffDate}T00:00:00.000Z`,
                      },
                    }),
                  "Payroll period created."
                );
              }}
            >
              <input className="input" placeholder="Period Code (e.g. JAN2027)" value={payrollForm.code} onChange={(e) => setPayrollForm({ ...payrollForm, code: e.target.value })} required />
              <input className="input" type="date" value={payrollForm.periodStart} onChange={(e) => setPayrollForm({ ...payrollForm, periodStart: e.target.value })} required />
              <input className="input" type="date" value={payrollForm.periodEnd} onChange={(e) => setPayrollForm({ ...payrollForm, periodEnd: e.target.value })} required />
              <input className="input" type="date" value={payrollForm.cutoffDate} onChange={(e) => setPayrollForm({ ...payrollForm, cutoffDate: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Create Period</button>
            </form>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Payroll-Ready Periods</h3>
          {!canSalary ? (
            <div className="error-box">Sensitive payroll data requires `hr:workforce:view_sensitive` permission.</div>
          ) : (
            <ResponsiveTable
              rows={payrollPeriods}
              rowKey={(p) => p.id}
              emptyMessage="No payroll periods created."
              columns={[
                { key: "code", label: "Period", primary: true, render: (p) => p.code },
                { key: "dates", label: "Window", render: (p) => `${new Date(p.periodStart).toLocaleDateString("en-IN")} – ${new Date(p.periodEnd).toLocaleDateString("en-IN")}` },
                { key: "count", label: "Employees", render: (p) => p._count?.inputs ?? 0 },
                { key: "status", label: "Status", render: (p) => <span className="badge">{p.status}</span> },
                {
                  key: "actions",
                  label: "Actions",
                  render: (p) => (
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void runAction(() => apiRequest(`/workforce-ops/payroll/periods/${p.id}/prepare`, { method: "POST", token, tenantId }), "Payroll inputs prepared.")}
                      >
                        Prepare Inputs
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => void runAction(() => apiRequest(`/workforce-ops/payroll/periods/${p.id}/export`, { method: "POST", token, tenantId }), "Payroll export generated.")}
                      >
                        Export
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          )}
          </div>
        </div>
      )}

      {tab === "self-service" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Employee Self-Service</h3>
          {!selfService?.employee ? (
            <div className="muted">No employee profile linked to your account in this organisation.</div>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <strong>{selfService.employee.employeeCode}</strong> · {selfService.employee.department} · {selfService.employee.designation}
              </div>
              <div>
                <strong>Leave Balances:</strong>{" "}
                {selfService.employee.leaveBalances.length === 0
                  ? "No leave ledger entries yet."
                  : selfService.employee.leaveBalances.map((b) => `${b.leaveType}: ${b.closingDays}d`).join(" · ")}
              </div>
              <div>
                <strong>Recent Attendance Punches:</strong> {selfService.recentAttendance.length} ·{" "}
                <strong>Upcoming Rostered Shifts:</strong> {selfService.upcomingRoster.length}
              </div>
            </div>
          )}
        </div>
      )}
    </PortalShell>
  );
}
