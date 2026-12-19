"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Calendar,
  CheckSquare,
  Cpu,
  CreditCard,
  LayoutDashboard,
  Megaphone,
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { CommunityManager } from "../../components/CommunityManager";
import { FeedModerationPanel } from "../../components/FeedModerationPanel";
import { SecurityControlRoomPanel } from "../../components/SecurityControlRoomPanel";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { PROPERTY_ADMIN_ACCESS_PERMS, PortalGuard, hasAnyPerm } from "../../components/PortalGuard";
import { ExportCsvButton, PageLoader, ResponsiveTable } from "../../components/ui";
import { DailyCheckinsChart, MonthlyBillingChart, StatusBreakdownChart } from "../../components/charts";
import { TaskCentre } from "../../components/TaskCentre";
import { MaintenanceWorkspace } from "../../components/MaintenanceWorkspace";
import { HelpdeskWorkspace } from "../../components/HelpdeskWorkspace";
import { OccupancyLifecycleWorkspace } from "../../components/OccupancyLifecycleWorkspace";
import { PropertyUniversalWorkspace } from "../../components/PropertyUniversalWorkspace";
import { MediaPicker } from "../../components/MediaPicker";
import { MediaGallery } from "../../components/MediaGallery";

const NAV: NavItem[] = [
  { id: "dashboard", label: "Property Dashboard", icon: <LayoutDashboard size={16} /> },
  { id: "security-control", label: "Security Control Room", icon: <ShieldAlert size={16} /> },
  { id: "occupants", label: "Occupants & Units", icon: <Users size={16} /> },
  { id: "structures", label: "Structures & Spaces", icon: <Building2 size={16} /> },
  { id: "visitors", label: "Gate & Visitors", icon: <ShieldCheck size={16} /> },
  { id: "complaints", label: "Complaints Desk", icon: <MessageSquareWarning size={16} /> },
  { id: "work-orders", label: "Work Orders & PM", icon: <Wrench size={16} /> },
  { id: "cmms", label: "Maintenance CMMS", icon: <Wrench size={16} /> },
  { id: "assets", label: "Assets & QR", icon: <Cpu size={16} /> },
  { id: "housekeeping", label: "Housekeeping QA", icon: <CheckSquare size={16} /> },
  { id: "workforce", label: "Workforce & Shifts", icon: <UserCheck size={16} /> },
  { id: "sos", label: "SLA, Patrols & SOS", icon: <ShieldAlert size={16} /> },
  { id: "billing", label: "Maintenance Billing", icon: <CreditCard size={16} /> },
  { id: "community", label: "Events, Amenities & Notices", icon: <Calendar size={16} /> },
  { id: "feed-moderation", label: "Feed Moderation", icon: <Megaphone size={16} /> },
];

export default function PropertyAdminPage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("dashboard");

  // Deep-link support: /page?tab=<id>&recordId=<id> opens a specific tab and
  // highlights the record (used by global search and task centre).
  const [recordId, setRecordId] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t) setTab(t);
    setRecordId(params.get("recordId"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modalPrompt, setModalPrompt] = useState<{
    title: string;
    label: string;
    scoreMode?: boolean;
    onConfirm: (text: string, score: number) => void;
  } | null>(null);
  const [modalText, setModalText] = useState("");
  const [modalScore, setModalScore] = useState("90");

  const [properties, setProperties] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [selectedPropId, setSelectedPropId] = useState<string>("");
  const [units, setUnits] = useState<Array<{ id: string; unitNumber: string }>>([]);
  const [occupants, setOccupants] = useState<Array<{ id: string; occupancyRole: string; unit: { unitNumber: string }; user: { email: string; profile: { fullName: string } | null } }>>([]);
  const [visitors, setVisitors] = useState<Array<{ id: string; visitorName: string; visitorPhone: string; purpose: string; qrToken: string; status: string }>>([]);
  const [complaints, setComplaints] = useState<Array<{ id: string; ticketNumber: string; title: string; priority: string; status: string; reportedBy: { profile: { fullName: string } | null } }>>([]);
  const [bills, setBills] = useState<Array<{ id: string; billNumber: string; billingMonth: string; totalInr: string; paidInr: string; status: string; unit: { unitNumber: string } }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string; status: string; maxCapacity: number; registrations: Array<unknown> }>>([]);
  const [amenities, setAmenities] = useState<Array<{ id: string; name: string; category: string; capacity: number; feePerSlotInr: string }>>([]);
  const [amenityBookings, setAmenityBookings] = useState<Array<{ id: string; startsAt: string; endsAt: string; status: string; feeInr: number; paymentStatus: string; purpose: string | null; qrToken: string; amenity: { name: string }; user: { profile: { fullName: string } | null } }>>([]);
  const [notices, setNotices] = useState<Array<{ id: string; title: string; category: string; isPinned: boolean }>>([]);

  // Phase 3 State
  const [workOrders, setWorkOrders] = useState<Array<{ id: string; woNumber: string; title: string; type: string; priority: string; status: string; assignedTo: { profile: { fullName: string } | null } | null }>>([]);
  const [pmSchedules, setPmSchedules] = useState<Array<{ id: string; title: string; frequency: string; nextDueAt?: string | null; asset?: { name: string } | null }>>([]);
  const [assets, setAssets] = useState<Array<{ id: string; assetCode: string | null; name: string; category: string; qrToken: string; locationLabel: string; condition: string; lifecycleStatus: string; criticality: string | null }>>([]);
  const [hkZones, setHkZones] = useState<Array<{ id: string; name: string; floorLabel: string; qrToken: string; logs: Array<{ id: string; status: string; qualityScore: number | null }> }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; department: string; designation: string; user: { id: string; profile: { fullName: string } | null } }>>([]);
  const [attendance, setAttendance] = useState<Array<{ id: string; checkInAt: string; status: string; withinGeofence: boolean; employee: { employeeCode: string; user: { profile: { fullName: string } | null } } }>>([]);
  const [sosEvents, setSosEvents] = useState<Array<{ id: string; locationLabel: string; message: string; status: string }>>([]);

  // Forms
  const [occForm, setOccForm] = useState({ unitId: "", fullName: "", email: "", occupancyRole: "TENANT" });
  const [billForm, setBillForm] = useState({ unitId: "", billingMonth: "2027-01", amountInr: 4500, taxInr: 810 });
  const [noticeForm, setNoticeForm] = useState({ title: "", body: "", category: "GENERAL" });
  const [amenityForm, setAmenityForm] = useState({ name: "", category: "CLUBHOUSE", capacity: 50, feePerSlotInr: 1000 });
  const [qrLookup, setQrLookup] = useState("");
  const [woForm, setWoForm] = useState({ title: "", description: "", priority: "NORMAL", assignedToId: "" });
  const [assetForm, setAssetForm] = useState({ name: "", assetCode: "", category: "ELECTRICAL", locationLabel: "", criticality: "MEDIUM", serialNumber: "" });

  const loadData = async (propId?: string) => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const props = await apiRequest<typeof properties>("/properties", { token, tenantId });
      setProperties(props);
      const activeId = propId || selectedPropId || props[0]?.id || "";
      if (activeId && activeId !== selectedPropId) setSelectedPropId(activeId);

      if (activeId) {
        const tree = await apiRequest<{
          buildings: Array<{ floors: Array<{ units: Array<{ id: string; unitNumber: string }> }> }>;
        }>(`/properties/${activeId}`, { token, tenantId });
        const flatUnits = tree.buildings.flatMap((b) => b.floors.flatMap((f) => f.units));
        setUnits(flatUnits);
        if (flatUnits[0]) {
          setOccForm((f) => ({ ...f, unitId: f.unitId || flatUnits[0].id }));
          setBillForm((f) => ({ ...f, unitId: f.unitId || flatUnits[0].id }));
        }
      }

      const q = activeId ? `?propertyId=${activeId}` : "";
      const hasPerm = (p: string) => Boolean(me?.permissions.includes(p));
      const loadErrors: string[] = [];
      const guard = <T,>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
        p.catch((err) => {
          const msg = err instanceof Error ? err.message : "Request failed";
          loadErrors.push(`${label} (${msg})`);
          return fallback;
        });

      const [
        occRes,
        visRes,
        cmpRes,
        billRes,
        evRes,
        amRes,
        abRes,
        notRes,
        woRes,
        pmRes,
        astRes,
        hkRes,
        empRes,
        attRes,
        sosRes,
      ] = await Promise.all([
        guard("Occupants", apiRequest<typeof occupants>(`/occupants${q}`, { token, tenantId }), []),
        guard("Visitors", apiRequest<typeof visitors>(`/visitors${q}`, { token, tenantId }), []),
        guard("Complaints", apiRequest<typeof complaints>(`/complaints${q}`, { token, tenantId }), []),
        hasPerm("fin:finance:view") ? guard("Bills", apiRequest<typeof bills>(`/society-billing/bills${q}`, { token, tenantId }), []) : Promise.resolve([]),
        guard("Events", apiRequest<typeof events>(`/community/events${q}`, { token, tenantId }), []),
        guard("Amenities", apiRequest<typeof amenities>(`/amenities${q}`, { token, tenantId }), []),
        guard("Amenity Bookings", apiRequest<typeof amenityBookings>("/amenities/bookings", { token, tenantId }), []),
        guard("Notices", apiRequest<typeof notices>(`/community/notices${q}`, { token, tenantId }), []),
        hasPerm("ops:work_orders:read") ? guard("Work Orders", apiRequest<{ items: typeof workOrders; total: number } | typeof workOrders>(`/work-orders${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasPerm("ops:work_orders:read") ? guard("PM Schedules", apiRequest<{ items: typeof pmSchedules; total: number } | typeof pmSchedules>(`/work-orders/pm/schedules${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasPerm("ops:assets:read") ? guard("Assets", apiRequest<{ items: typeof assets; total: number }>(`/assets${q}`, { token, tenantId }), { items: [] as typeof assets, total: 0 }) : Promise.resolve({ items: [] as typeof assets, total: 0 }),
        hasPerm("ops:housekeeping:read") ? guard("Housekeeping", apiRequest<typeof hkZones>(`/housekeeping/zones${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasPerm("hr:workforce:read") ? guard("Employees", apiRequest<typeof employees>("/workforce/employees", { token, tenantId }), []) : Promise.resolve([]),
        hasPerm("hr:workforce:read") ? guard("Attendance", apiRequest<typeof attendance>(`/workforce/attendance${q}`, { token, tenantId }), []) : Promise.resolve([]),
        guard("SOS Events", apiRequest<typeof sosEvents>(`/operations-security/sos${q}`, { token, tenantId }), []),
      ]);
      if (loadErrors.length > 0) {
        setError(`Some sections failed to load: ${loadErrors.join("; ")}`);
      }
      setOccupants(occRes);
      setVisitors(visRes);
      setComplaints(cmpRes);
      setBills(billRes);
      setEvents(evRes);
      setAmenities(amRes);
      setAmenityBookings(abRes);
      setNotices(notRes);
      setWorkOrders(Array.isArray(woRes) ? woRes : woRes?.items ?? []);
      setPmSchedules(Array.isArray(pmRes) ? pmRes : pmRes?.items ?? []);
      setAssets(astRes.items);
      setHkZones(hkRes);
      setEmployees(empRes);
      setAttendance(attRes);
      setSosEvents(sosRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load property operations");
    }
  };

  // Scroll the deep-linked record into view once its list has rendered.
  const scrolledRef = useRef(false);
  useEffect(() => {
    if (!recordId || scrolledRef.current) return;
    const el = document.getElementById(`rec-${recordId}`);
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      scrolledRef.current = true;
    }
  }, [
    recordId, tab,
    occupants.length, visitors.length, complaints.length, workOrders.length,
    pmSchedules.length, assets.length, employees.length, events.length,
    amenities.length, notices.length,
  ]);

  useEffect(() => {
    if (!loading && !token) router.push("/login");
    else if (token && tenantId && me && hasAnyPerm(me, PROPERTY_ADMIN_ACCESS_PERMS)) void loadData();
  }, [loading, token, tenantId, me]);

  if (loading || !me) return <PageLoader label="Loading Property Operations…" />;

  if (!hasAnyPerm(me, PROPERTY_ADMIN_ACCESS_PERMS)) {
    return (
      <PortalGuard
        requiredAnyPermissions={PROPERTY_ADMIN_ACCESS_PERMS}
        title="Property Operations Restricted"
        description="The Property Operations console is restricted to property managers, facility managers, society committee/admins, and authorised staff."
      >
        <div />
      </PortalGuard>
    );
  }

  const handleAction = async (fn: () => Promise<void>, okMsg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      await loadData(selectedPropId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  return (
    <PortalShell
      portalTitle="Property & Society Operations"
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Building2 size={18} color="var(--accent)" />
          <select
            className="select"
            style={{ width: "auto" }}
            value={selectedPropId}
            onChange={(e) => {
              setSelectedPropId(e.target.value);
              void loadData(e.target.value);
            }}
          >
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.code})
              </option>
            ))}
          </select>
        </div>
        <span className="badge badge-trial">Phase 2 Operations Live</span>
      </div>

      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}
      {modalPrompt && (
        <div className="card" style={{ marginBottom: 14, border: "1px solid var(--accent)" }}>
          <h4 style={{ marginTop: 0 }}>{modalPrompt.title}</h4>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {modalPrompt.scoreMode && (
              <input className="input" type="number" min={1} max={100} style={{ maxWidth: 120 }} value={modalScore} onChange={(e) => setModalScore(e.target.value)} placeholder="Score 1-100" />
            )}
            <input className="input" style={{ flex: 1, minWidth: 220 }} value={modalText} onChange={(e) => setModalText(e.target.value)} placeholder={modalPrompt.label} />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const s = Number.parseInt(modalScore, 10);
                modalPrompt.onConfirm(modalText, s);
                setModalPrompt(null);
              }}
            >
              Confirm
            </button>
            <button type="button" className="btn" onClick={() => setModalPrompt(null)}>Cancel</button>
          </div>
        </div>
      )}

      {tab === "dashboard" && (
        <div className="grid-kpi">
          <div className="card">
            <div className="kpi-label">Active Occupants</div>
            <div className="kpi-value">{occupants.length}</div>
          </div>
          <div className="card">
            <div className="kpi-label">Visitors (Expected / In)</div>
            <div className="kpi-value">
              {visitors.filter((v) => v.status === "EXPECTED").length} /{" "}
              {visitors.filter((v) => v.status === "CHECKED_IN").length}
            </div>
          </div>
          <div className="card">
            <div className="kpi-label">Open Complaints</div>
            <div className="kpi-value">{complaints.filter((c) => c.status !== "CLOSED").length}</div>
          </div>
          <div className="card">
            <div className="kpi-label">Pending Maintenance Bills</div>
            <div className="kpi-value">{bills.filter((b) => b.status !== "PAID").length}</div>
          </div>
          <div className="card">
            <div className="kpi-label">Events / Amenities</div>
            <div className="kpi-value">
              {events.length} / {amenities.length}
            </div>
          </div>
        </div>
      )}

      {tab === "dashboard" && token && tenantId && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 16 }}>
          <StatusBreakdownChart title="Complaints by Status" records={complaints} />
          <StatusBreakdownChart title="Complaints by Priority" records={complaints} field="priority" />
          <MonthlyBillingChart bills={bills} />
          <DailyCheckinsChart attendance={attendance} />
        </div>
      )}

      {tab === "dashboard" && token && tenantId && me && (
        <TaskCentre token={token} tenantId={tenantId} roles={me.roles} />
      )}

      {tab === "structures" && token && tenantId && (
        <PropertyUniversalWorkspace
          token={token}
          tenantId={tenantId}
          propertyId={selectedPropId || undefined}
          onMutated={() => void loadData()}
        />
      )}

      {tab === "security-control" && token && tenantId && selectedPropId && (
        <SecurityControlRoomPanel
          token={token}
          tenantId={tenantId}
          propertyId={selectedPropId}
          units={units}
          employees={employees}
          userPermissions={me.permissions}
          onRefreshParent={() => loadData(selectedPropId)}
        />
      )}

      {tab === "occupants" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Move-In Resident / Occupant</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAction(async () => {
                  await apiRequest("/occupants", {
                    method: "POST",
                    token,
                    tenantId,
                    body: { propertyId: selectedPropId, ...occForm },
                  });
                  setOccForm({ ...occForm, fullName: "", email: "" });
                }, "Occupant onboarded to unit.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}
            >
              <select className="select" value={occForm.unitId} onChange={(e) => setOccForm({ ...occForm, unitId: e.target.value })}>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>Unit {u.unitNumber}</option>
                ))}
              </select>
              <input className="input" placeholder="Full Name" required value={occForm.fullName} onChange={(e) => setOccForm({ ...occForm, fullName: e.target.value })} />
              <input className="input" type="email" placeholder="Email" required value={occForm.email} onChange={(e) => setOccForm({ ...occForm, email: e.target.value })} />
              <select className="select" value={occForm.occupancyRole} onChange={(e) => setOccForm({ ...occForm, occupancyRole: e.target.value })}>
                <option value="OWNER">Owner</option>
                <option value="TENANT">Tenant</option>
                <option value="RESIDENT">Resident</option>
                <option value="FAMILY_MEMBER">Family Member</option>
                <option value="OFFICE_EMPLOYEE">Office Employee</option>
              </select>
              <button type="submit" className="btn btn-primary">Move In</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Unit Occupant Directory</h3>
            <ResponsiveTable
              rows={occupants}
              highlightId={recordId}
              rowKey={(o) => o.id}
              emptyMessage="No occupants in this property yet."
              columns={[
                { key: "unit", label: "Unit", primary: true, render: (o) => <strong>{o.unit.unitNumber}</strong> },
                { key: "name", label: "Name", render: (o) => o.user.profile?.fullName ?? o.user.email },
                { key: "email", label: "Email", render: (o) => o.user.email },
                { key: "role", label: "Role", render: (o) => <span className="badge badge-trial">{o.occupancyRole}</span> },
              ]}
            />
          </div>
          {token && tenantId && (
            <OccupancyLifecycleWorkspace
              token={token}
              tenantId={tenantId}
              propertyId={selectedPropId || undefined}
              units={units}
            />
          )}
        </>
      )}

      {tab === "visitors" && (
        <>
          <div className="card" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <input
              className="input"
              style={{ maxWidth: 280 }}
              placeholder="Scan / Enter QR Token (F360-VIS-...)"
              value={qrLookup}
              onChange={(e) => setQrLookup(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                void handleAction(async () => {
                  const res = await apiRequest<{ id: string; visitorName: string; isWithinWindow: boolean }>(
                    `/visitors/verify/${encodeURIComponent(qrLookup.trim())}`,
                    { token, tenantId }
                  );
                  if (!res.isWithinWindow) throw new Error("Pass is outside valid time window");
                  await apiRequest(`/visitors/${res.id}/check-in`, { method: "POST", token, tenantId });
                  setQrLookup("");
                }, "Visitor QR verified and checked in!")
              }
            >
              Verify &amp; Check In
            </button>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Visitor Gate Log</h3>
            <ResponsiveTable
              rows={visitors}
              highlightId={recordId}
              rowKey={(v) => v.id}
              emptyMessage="No visitor passes issued yet."
              columns={[
                {
                  key: "visitor", label: "Visitor", primary: true,
                  render: (v) => <><strong>{v.visitorName}</strong><div style={{ fontSize: 11, color: "var(--text-muted)" }}>{v.visitorPhone}</div></>,
                },
                { key: "purpose", label: "Purpose", render: (v) => v.purpose },
                { key: "qr", label: "QR Pass", render: (v) => <span style={{ fontFamily: "monospace", fontSize: 12 }}>{v.qrToken}</span> },
                { key: "status", label: "Status", render: (v) => <span className="badge badge-trial">{v.status}</span> },
                {
                  key: "action", label: "Action",
                  render: (v) => (
                    <span>
                      {v.status === "EXPECTED" && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAction(() => apiRequest(`/visitors/${v.id}/check-in`, { method: "POST", token, tenantId }), "Visitor checked in.")}>Check In</button>
                      )}
                      {v.status === "CHECKED_IN" && (
                        <button type="button" className="btn btn-sm" onClick={() => void handleAction(() => apiRequest(`/visitors/${v.id}/check-out`, { method: "POST", token, tenantId }), "Visitor checked out.")}>Check Out</button>
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </div>
          {token && tenantId && (
            <OccupancyLifecycleWorkspace
              token={token}
              tenantId={tenantId}
              propertyId={selectedPropId || undefined}
              units={units}
            />
          )}
        </>
      )}

      {tab === "complaints" && (
        <>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <h3 style={{ margin: 0 }}>Helpdesk Triage &amp; Resolution</h3>
            <ExportCsvButton
              filename={`complaints-${selectedPropId}.csv`}
              headers={["Ticket", "Title", "Reporter", "Priority", "Status"]}
              rows={complaints.map((c) => [c.ticketNumber, c.title, c.reportedBy.profile?.fullName ?? "", c.priority, c.status])}
            />
          </div>
          <ResponsiveTable
            rows={complaints}
            highlightId={recordId}
            rowKey={(c) => c.id}
            emptyMessage="No complaints reported for this property."
            columns={[
              {
                key: "ticket", label: "Ticket", primary: true,
                render: (c) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{c.ticketNumber}</span> <strong>{c.title}</strong><MediaGallery auth={{ token, tenantId }} entityType="complaints" entityId={c.id} maxItems={3} /></>,
              },
              { key: "reporter", label: "Reporter", render: (c) => c.reportedBy.profile?.fullName ?? "—" },
              { key: "priority", label: "Priority", render: (c) => <span className="badge badge-warn">{c.priority}</span> },
              { key: "status", label: "Status", render: (c) => <span className="badge badge-trial">{c.status}</span> },
              {
                key: "attach", label: "Attach",
                render: (c) => c.status !== "CLOSED" && c.status !== "RESOLVED" ? (
                  <MediaPicker auth={{ token, tenantId }} category="COMPLAINT_ATTACHMENT" entityType="complaints" entityId={c.id} maxFiles={3} />
                ) : null,
              },
              {
                key: "actions", label: "Workflow",
                render: (c) => (
                  <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                    {c.status === "OPEN" && (
                      <button type="button" className="btn btn-sm" onClick={() => void handleAction(() => apiRequest(`/complaints/${c.id}/status`, { method: "PATCH", token, tenantId, body: { status: "IN_PROGRESS" } }), "Complaint moved to IN_PROGRESS.")}>Start Work</button>
                    )}
                    {(c.status === "IN_PROGRESS" || c.status === "REOPENED") && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                        setModalText("");
                        setModalPrompt({
                          title: "Resolve Complaint",
                          label: "Resolution notes (required):",
                          onConfirm: (notes) => {
                            if (!notes.trim()) { setError("Resolution notes are required."); return; }
                            void handleAction(() => apiRequest(`/complaints/${c.id}/status`, { method: "PATCH", token, tenantId, body: { status: "RESOLVED", resolutionNotes: notes.trim() } }), "Complaint marked RESOLVED.");
                          },
                        });
                      }}>Resolve</button>
                    )}
                  </span>
                ),
              },
            ]}
          />
        </div>
        {token && tenantId && (
          <HelpdeskWorkspace token={token} tenantId={tenantId} propertyId={selectedPropId || undefined} />
        )}
      </>
      )}

      {tab === "billing" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Issue Monthly Maintenance Bill</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAction(async () => {
                  await apiRequest("/society-billing/bills", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId: selectedPropId,
                      unitId: billForm.unitId,
                      billingMonth: billForm.billingMonth,
                      amountInr: Number(billForm.amountInr),
                      taxInr: Number(billForm.taxInr),
                      dueDate: new Date(Date.now() + 15 * 86400000).toISOString(),
                    },
                  });
                }, "Immutable maintenance bill issued.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}
            >
              <select className="select" value={billForm.unitId} onChange={(e) => setBillForm({ ...billForm, unitId: e.target.value })}>
                {units.map((u) => <option key={u.id} value={u.id}>Unit {u.unitNumber}</option>)}
              </select>
              <input className="input" value={billForm.billingMonth} onChange={(e) => setBillForm({ ...billForm, billingMonth: e.target.value })} placeholder="YYYY-MM" />
              <input className="input" type="number" value={billForm.amountInr} onChange={(e) => setBillForm({ ...billForm, amountInr: Number(e.target.value) })} placeholder="Base ₹" />
              <input className="input" type="number" value={billForm.taxInr} onChange={(e) => setBillForm({ ...billForm, taxInr: Number(e.target.value) })} placeholder="Tax ₹" />
              <button type="submit" className="btn btn-primary">Issue Bill</button>
            </form>
          </div>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>Unit Maintenance Ledger</h3>
              <ExportCsvButton
                filename={`maintenance-bills-${selectedPropId}.csv`}
                headers={["Bill #", "Unit", "Month", "Total (INR)", "Paid (INR)", "Status"]}
                rows={bills.map((b) => [b.billNumber, b.unit.unitNumber, b.billingMonth, Number(b.totalInr), Number(b.paidInr), b.status])}
              />
            </div>
            <ResponsiveTable
              rows={bills}
              rowKey={(b) => b.id}
              emptyMessage="No bills issued yet."
              columns={[
                { key: "bill", label: "Bill #", primary: true, render: (b) => <span style={{ fontFamily: "monospace", fontSize: 12 }}>{b.billNumber} · {b.unit.unitNumber}</span> },
                { key: "month", label: "Month", render: (b) => b.billingMonth },
                { key: "total", label: "Total", render: (b) => `₹${Number(b.totalInr).toLocaleString("en-IN")}` },
                { key: "paid", label: "Paid", render: (b) => `₹${Number(b.paidInr).toLocaleString("en-IN")}` },
                { key: "status", label: "Status", render: (b) => <span className={`badge ${b.status === "PAID" ? "badge-active" : "badge-warn"}`}>{b.status}</span> },
                {
                  key: "action", label: "Action",
                  render: (b) =>
                    b.status !== "PAID" ? (
                      <button type="button" className="btn btn-sm" disabled title="Provider-verified payment/refund workflow is pending">Payment Gateway Required</button>
                    ) : null,
                },
              ]}
            />
          </div>
          {token && tenantId && (
            <OccupancyLifecycleWorkspace
              token={token}
              tenantId={tenantId}
              propertyId={selectedPropId || undefined}
              units={units}
            />
          )}
        </>
      )}

      {tab === "community" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}><Megaphone size={15} /> Post Notice</h3>
            <form onSubmit={(e) => { e.preventDefault(); void handleAction(async () => { await apiRequest("/community/notices", { method: "POST", token, tenantId, body: { propertyId: selectedPropId, ...noticeForm, isPinned: true } }); setNoticeForm({ title: "", body: "", category: "GENERAL" }); }, "Notice published."); }} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input className="input" placeholder="Notice Title" required value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} />
              <textarea className="input" rows={3} placeholder="Details" required value={noticeForm.body} onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })} />
              <button type="submit" className="btn btn-primary">Publish Notice</button>
            </form>
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
              {notices.map((n) => <div key={n.id} id={recordId === n.id ? `rec-${n.id}` : undefined} className={recordId === n.id ? "record-hit" : undefined} style={{ fontSize: 13, padding: "4px 6px", borderRadius: 6 }}><strong>{n.title}</strong> <span className="badge">{n.category}</span></div>)}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Amenity</h3>
            <form onSubmit={(e) => { e.preventDefault(); void handleAction(async () => { await apiRequest("/amenities", { method: "POST", token, tenantId, body: { propertyId: selectedPropId, ...amenityForm } }); setAmenityForm({ name: "", category: "CLUBHOUSE", capacity: 50, feePerSlotInr: 1000 }); }, "Amenity created."); }} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input className="input" placeholder="Amenity Name" required value={amenityForm.name} onChange={(e) => setAmenityForm({ ...amenityForm, name: e.target.value })} />
              <input className="input" type="number" placeholder="Fee ₹" value={amenityForm.feePerSlotInr} onChange={(e) => setAmenityForm({ ...amenityForm, feePerSlotInr: Number(e.target.value) })} />
              <button type="submit" className="btn btn-primary">Add Amenity</button>
            </form>
            <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: 13 }}>Amenities ({amenities.length})</strong>
              <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                {amenities.map((a) => (
                  <div key={a.id} id={recordId === a.id ? `rec-${a.id}` : undefined} className={recordId === a.id ? "record-hit" : undefined} style={{ fontSize: 13, display: "flex", justifyContent: "space-between", padding: "4px 6px", borderRadius: 6 }}>
                    <span>{a.name} <span className="badge">{a.category}</span></span>
                    <span style={{ color: "var(--text-muted)" }}>₹{Number(a.feePerSlotInr).toLocaleString("en-IN")}/slot</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <strong style={{ fontSize: 13 }}>Reservations ({amenityBookings.length})</strong>
              <ResponsiveTable
                rows={amenityBookings}
                rowKey={(b) => b.id}
                emptyMessage="No amenity reservations yet."
                columns={[
                  { key: "slot", label: "Slot", primary: true, render: (b) => <><strong>{b.amenity.name}</strong> <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{new Date(b.startsAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span></> },
                  { key: "user", label: "Resident", render: (b) => b.user.profile?.fullName ?? "—" },
                  { key: "fee", label: "Fee", render: (b) => Number(b.feeInr) > 0 ? `₹${Number(b.feeInr).toLocaleString("en-IN")}` : "Free" },
                  { key: "pay", label: "Payment", render: (b) => <span className={`badge ${b.paymentStatus === "PAID" ? "badge-active" : b.paymentStatus === "PENDING" ? "badge-warn" : ""}`}>{b.paymentStatus}</span> },
                  { key: "status", label: "Status", render: (b) => <span className="badge badge-trial">{b.status}</span> },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {tab === "community" && selectedPropId && token && tenantId && (
        <div style={{ marginTop: 16 }}>
          <CommunityManager token={token} tenantId={tenantId} propertyId={selectedPropId} focusEventId={recordId} />
        </div>
      )}
      {tab === "work-orders" && (
        <>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <h3 style={{ margin: 0 }}>Create Work Order</h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void handleAction(() => apiRequest("/work-orders/pm/generate-due", { method: "POST", token, tenantId }), "Due preventive maintenance work orders generated.")}
              >
                Run Due PM Sweep
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAction(async () => {
                  await apiRequest("/work-orders", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId: selectedPropId,
                      title: woForm.title,
                      description: woForm.description,
                      priority: woForm.priority,
                      ...(woForm.assignedToId ? { assignedToId: woForm.assignedToId } : {}),
                    },
                  });
                  setWoForm({ title: "", description: "", priority: "NORMAL", assignedToId: "" });
                }, "Work order created.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginTop: 12 }}
            >
              <input className="input" placeholder="Work Order Title" required value={woForm.title} onChange={(e) => setWoForm({ ...woForm, title: e.target.value })} />
              <input className="input" placeholder="Instructions" required value={woForm.description} onChange={(e) => setWoForm({ ...woForm, description: e.target.value })} />
              <select className="select" value={woForm.priority} onChange={(e) => setWoForm({ ...woForm, priority: e.target.value })}>
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
                <option value="CRITICAL">Critical</option>
              </select>
              <select className="select" value={woForm.assignedToId} onChange={(e) => setWoForm({ ...woForm, assignedToId: e.target.value })}>
                <option value="">Unassigned</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.user.id}>{emp.user.profile?.fullName ?? emp.employeeCode}</option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary">Issue Work Order</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Active Work Orders &amp; PM Schedules ({pmSchedules.length} active plans)</h3>
            <ResponsiveTable
              rows={workOrders}
              highlightId={recordId}
              rowKey={(wo) => wo.id}
              emptyMessage="No work orders issued yet."
              columns={[
                { key: "wo", label: "WO #", primary: true, render: (wo) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{wo.woNumber}</span> <strong>{wo.title}</strong></> },
                { key: "type", label: "Type", render: (wo) => <span className="badge">{wo.type}</span> },
                { key: "assignee", label: "Assignee", render: (wo) => wo.assignedTo?.profile?.fullName ?? "Unassigned" },
                { key: "status", label: "Status", render: (wo) => <span className="badge badge-trial">{wo.status}</span> },
                {
                  key: "verify", label: "Verify",
                  render: (wo) =>
                    wo.status === "PENDING_VERIFICATION" ? (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                        setModalText("");
                        setModalPrompt({
                          title: `Verify Work Order ${wo.woNumber}`,
                          label: "Verification notes (required):",
                          onConfirm: (notes) => {
                            if (!notes.trim()) { setError("Verification notes are required."); return; }
                            void handleAction(() => apiRequest(`/work-orders/${wo.id}`, { method: "PATCH", token, tenantId, body: { status: "COMPLETED", completionNotes: notes.trim() } }), "Work order verified & closed.");
                          },
                        });
                      }}>Approve Completion</button>
                    ) : null,
                },
              ]}
            />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Preventive Maintenance Schedules</h3>
            <ResponsiveTable
              rows={pmSchedules}
              rowKey={(s) => s.id}
              highlightId={recordId}
              emptyMessage="No preventive maintenance schedules configured."
              columns={[
                { key: "plan", label: "Schedule", primary: true, render: (s) => <strong>{s.title}</strong> },
                { key: "asset", label: "Asset", render: (s) => s.asset?.name ?? "—" },
                { key: "frequency", label: "Frequency", render: (s) => <span className="badge">{s.frequency}</span> },
                { key: "due", label: "Next Due", render: (s) => (s.nextDueAt ? new Date(s.nextDueAt).toLocaleDateString("en-IN") : "—") },
              ]}
            />
          </div>
          {token && tenantId && (
            <OccupancyLifecycleWorkspace
              token={token}
              tenantId={tenantId}
              propertyId={selectedPropId || undefined}
              units={units}
            />
          )}
        </>
      )}

      {tab === "cmms" && token && tenantId && selectedPropId && (
        <MaintenanceWorkspace token={token} tenantId={tenantId} propertyId={selectedPropId} />
      )}

      {tab === "assets" && (
        <>
          <div style={{ marginBottom: 10, display: "flex", justifyContent: "flex-end" }}>
            <a href="/assets" className="btn btn-sm">Open Full Enterprise Asset Workspace →</a>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Register Building Asset</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAction(async () => {
                  await apiRequest("/assets", { method: "POST", token, tenantId, body: {
                    propertyId: selectedPropId,
                    name: assetForm.name,
                    category: assetForm.category,
                    locationLabel: assetForm.locationLabel,
                    ...(assetForm.assetCode ? { assetCode: assetForm.assetCode } : {}),
                    ...(assetForm.serialNumber ? { serialNumber: assetForm.serialNumber } : {}),
                    criticality: assetForm.criticality,
                  } });
                  setAssetForm({ name: "", assetCode: "", category: "ELECTRICAL", locationLabel: "", criticality: "MEDIUM", serialNumber: "" });
                  await loadData(selectedPropId);
                }, "Asset registered with QR code.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Asset Name" required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} />
              <input className="input" placeholder="Asset Code (optional)" value={assetForm.assetCode} onChange={(e) => setAssetForm({ ...assetForm, assetCode: e.target.value })} />
              <input className="input" placeholder="Serial Number" value={assetForm.serialNumber} onChange={(e) => setAssetForm({ ...assetForm, serialNumber: e.target.value })} />
              <select className="select" value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })}>
                <option value="ELECTRICAL">Electrical</option>
                <option value="HVAC">HVAC</option>
                <option value="PLUMBING">Plumbing</option>
                <option value="ELEVATOR">Elevator</option>
                <option value="DG_POWER">DG Power</option>
                <option value="FIRE_SAFETY">Fire Safety</option>
              </select>
              <select className="select" value={assetForm.criticality} onChange={(e) => setAssetForm({ ...assetForm, criticality: e.target.value })}>
                <option value="LOW">Low Criticality</option>
                <option value="MEDIUM">Medium Criticality</option>
                <option value="HIGH">High Criticality</option>
                <option value="CRITICAL">Critical</option>
              </select>
              <input className="input" placeholder="Location (e.g. Basement 1)" required value={assetForm.locationLabel} onChange={(e) => setAssetForm({ ...assetForm, locationLabel: e.target.value })} />
              <button type="submit" className="btn btn-primary">Register Asset</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Asset Registry</h3>
            <ResponsiveTable
              rows={assets}
              highlightId={recordId}
              rowKey={(a) => a.id}
              emptyMessage="No assets registered yet."
              columns={[
                { key: "asset", label: "Asset", primary: true, render: (a) => <strong>{a.name}</strong> },
                { key: "code", label: "Asset Code", render: (a) => <span style={{ fontFamily: "monospace" }}>{a.assetCode ?? "—"}</span> },
                { key: "category", label: "Category", render: (a) => a.category },
                { key: "location", label: "Location", render: (a) => a.locationLabel },
                { key: "qr", label: "QR Token", render: (a) => <span style={{ fontFamily: "monospace", color: "var(--accent)" }}>{a.qrToken}</span> },
                { key: "condition", label: "Condition", render: (a) => <span className="badge badge-active">{a.condition}</span> },
                { key: "lifecycle", label: "Lifecycle", render: (a) => <span className="badge">{a.lifecycleStatus}</span> },
              ]}
            />
          </div>
          {token && tenantId && (
            <OccupancyLifecycleWorkspace
              token={token}
              tenantId={tenantId}
              propertyId={selectedPropId || undefined}
              units={units}
            />
          )}
        </>
      )}

      {tab === "housekeeping" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Housekeeping Zones &amp; QA Verification</h3>
          {hkZones.map((z) => {
            const latest = z.logs[0];
            return (
              <div key={z.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
                <div>
                  <strong>{z.name}</strong> ({z.floorLabel}) &bull; <span style={{ fontFamily: "monospace", fontSize: 12 }}>{z.qrToken}</span>
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    Latest: {latest ? `${latest.status} ${latest.qualityScore ? `(Score: ${latest.qualityScore}/100)` : ""}` : "No logs yet"}
                  </div>
                </div>
                {latest?.status === "COMPLETED" && (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                    setModalText("");
                    setModalScore("90");
                    setModalPrompt({
                      title: `Verify QA — ${z.name}`,
                      label: "Inspection notes:",
                      scoreMode: true,
                      onConfirm: (notes, score) => {
                        if (!Number.isInteger(score) || score < 1 || score > 100) { setError("Enter a quality score between 1 and 100."); return; }
                        void handleAction(() => apiRequest(`/housekeeping/logs/${latest.id}/verify`, { method: "PATCH", token, tenantId, body: { qualityScore: score, notes: notes || undefined } }), "Housekeeping QA verified.");
                      },
                    });
                  }}>Verify QA</button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "workforce" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Employee Directory</h3>
            <ResponsiveTable
              rows={employees}
              rowKey={(e) => e.id}
              highlightId={recordId}
              emptyMessage="No employees found."
              columns={[
                { key: "emp", label: "Employee", primary: true, render: (e) => <strong>{e.user.profile?.fullName ?? e.employeeCode}</strong> },
                { key: "code", label: "Code", render: (e) => <span style={{ fontFamily: "monospace", fontSize: 12 }}>{e.employeeCode}</span> },
                { key: "dept", label: "Department", render: (e) => e.department },
                { key: "desig", label: "Designation", render: (e) => e.designation },
              ]}
            />
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Geo-Attendance</h3>
          <ResponsiveTable
            rows={attendance}
            highlightId={recordId}
            rowKey={(a) => a.id}
            emptyMessage="No attendance records yet."
            columns={[
              { key: "employee", label: "Employee", primary: true, render: (a) => <strong>{a.employee.user.profile?.fullName ?? a.employee.employeeCode}</strong> },
              { key: "checkin", label: "Check In", render: (a) => new Date(a.checkInAt).toLocaleString("en-IN") },
              { key: "geofence", label: "Geofence", render: (a) => <span className={`badge ${a.withinGeofence ? "badge-active" : "badge-warn"}`}>{a.withinGeofence ? "Inside Site" : "Flagged"}</span> },
              { key: "status", label: "Status", render: (a) => <span className="badge">{a.status}</span> },
            ]}
          />
          </div>
        </>
      )}

      {tab === "sos" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Emergency SOS &amp; Incident Escalations</h3>
          {sosEvents.map((s) => (
            <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
              <div>
                <strong>{s.locationLabel}</strong> — {s.message}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className={`badge ${s.status === "ACTIVE" ? "badge-danger" : "badge-active"}`}>{s.status}</span>
                {s.status === "ACTIVE" && (
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAction(() => apiRequest(`/operations-security/sos/${s.id}/status`, { method: "PATCH", token, tenantId, body: { status: "ACKNOWLEDGED" } }), "SOS acknowledged.")}>Acknowledge</button>
                )}
                {s.status === "ACKNOWLEDGED" && (
                  <button type="button" className="btn btn-sm" onClick={() => void handleAction(() => apiRequest(`/operations-security/sos/${s.id}/status`, { method: "PATCH", token, tenantId, body: { status: "RESOLVED" } }), "SOS resolved.")}>Resolve</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "feed-moderation" && token && tenantId && selectedPropId && (
        <FeedModerationPanel
          token={token}
          tenantId={tenantId}
          propertyId={selectedPropId}
        />
      )}
    </PortalShell>
  );
}
