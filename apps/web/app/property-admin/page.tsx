"use client";

import { useEffect, useState } from "react";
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
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";

const NAV: NavItem[] = [
  { id: "dashboard", label: "Property Dashboard", icon: <LayoutDashboard size={16} /> },
  { id: "occupants", label: "Occupants & Units", icon: <Users size={16} /> },
  { id: "visitors", label: "Gate & Visitors", icon: <ShieldCheck size={16} /> },
  { id: "complaints", label: "Complaints Desk", icon: <MessageSquareWarning size={16} /> },
  { id: "work-orders", label: "Work Orders & PM", icon: <Wrench size={16} /> },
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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [properties, setProperties] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [selectedPropId, setSelectedPropId] = useState<string>("");
  const [units, setUnits] = useState<Array<{ id: string; unitNumber: string }>>([]);
  const [occupants, setOccupants] = useState<Array<{ id: string; occupancyRole: string; unit: { unitNumber: string }; user: { email: string; profile: { fullName: string } | null } }>>([]);
  const [visitors, setVisitors] = useState<Array<{ id: string; visitorName: string; visitorPhone: string; purpose: string; qrToken: string; status: string }>>([]);
  const [complaints, setComplaints] = useState<Array<{ id: string; ticketNumber: string; title: string; priority: string; status: string; reportedBy: { profile: { fullName: string } | null } }>>([]);
  const [bills, setBills] = useState<Array<{ id: string; billNumber: string; billingMonth: string; totalInr: string; paidInr: string; status: string; unit: { unitNumber: string } }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string; status: string; maxCapacity: number; registrations: Array<unknown> }>>([]);
  const [amenities, setAmenities] = useState<Array<{ id: string; name: string; category: string; capacity: number; feePerSlotInr: string }>>([]);
  const [notices, setNotices] = useState<Array<{ id: string; title: string; category: string; isPinned: boolean }>>([]);

  // Phase 3 State
  const [workOrders, setWorkOrders] = useState<Array<{ id: string; woNumber: string; title: string; type: string; priority: string; status: string; assignedTo: { profile: { fullName: string } | null } | null }>>([]);
  const [pmSchedules, setPmSchedules] = useState<Array<{ id: string; title: string; frequency: string; nextDueAt: string; asset: { name: string } }>>([]);
  const [assets, setAssets] = useState<Array<{ id: string; name: string; category: string; qrToken: string; locationLabel: string; condition: string }>>([]);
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
  const [woForm, setWoForm] = useState({ title: "", description: "", priority: "MEDIUM", assignedToId: "" });
  const [assetForm, setAssetForm] = useState({ name: "", category: "ELECTRICAL", locationLabel: "" });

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
      const [
        occRes,
        visRes,
        cmpRes,
        billRes,
        evRes,
        amRes,
        notRes,
        woRes,
        pmRes,
        astRes,
        hkRes,
        empRes,
        attRes,
        sosRes,
      ] = await Promise.all([
        apiRequest<typeof occupants>(`/occupants${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof visitors>(`/visitors${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof complaints>(`/complaints${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof bills>(`/society-billing/bills${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof events>(`/community/events${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof amenities>(`/amenities${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof notices>(`/community/notices${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof workOrders>(`/work-orders${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof pmSchedules>(`/work-orders/pm/schedules${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof assets>(`/assets${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof hkZones>(`/housekeeping/zones${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof employees>("/workforce/employees", { token, tenantId }).catch(() => []),
        apiRequest<typeof attendance>(`/workforce/attendance${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof sosEvents>(`/operations-security/sos${q}`, { token, tenantId }).catch(() => []),
      ]);
      setOccupants(occRes);
      setVisitors(visRes);
      setComplaints(cmpRes);
      setBills(billRes);
      setEvents(evRes);
      setAmenities(amRes);
      setNotices(notRes);
      setWorkOrders(woRes);
      setPmSchedules(pmRes);
      setAssets(astRes);
      setHkZones(hkRes);
      setEmployees(empRes);
      setAttendance(attRes);
      setSosEvents(sosRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load property operations");
    }
  };

  useEffect(() => {
    if (!loading && !token) router.push("/login");
    else if (token && tenantId) void loadData();
  }, [loading, token, tenantId]);

  if (loading || !me) return <main className="shell">Loading Property Operations...</main>;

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
            <div className="table-wrap">
              <table>
                <thead><tr><th>Unit</th><th>Name</th><th>Email</th><th>Role</th></tr></thead>
                <tbody>
                  {occupants.map((o) => (
                    <tr key={o.id}>
                      <td><strong>{o.unit.unitNumber}</strong></td>
                      <td>{o.user.profile?.fullName ?? o.user.email}</td>
                      <td>{o.user.email}</td>
                      <td><span className="badge badge-trial">{o.occupancyRole}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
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
            <div className="table-wrap">
              <table>
                <thead><tr><th>Visitor</th><th>Purpose</th><th>QR Pass</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {visitors.map((v) => (
                    <tr key={v.id}>
                      <td><strong>{v.visitorName}</strong><div style={{ fontSize: 11, color: "var(--text-muted)" }}>{v.visitorPhone}</div></td>
                      <td>{v.purpose}</td>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{v.qrToken}</td>
                      <td><span className="badge badge-trial">{v.status}</span></td>
                      <td>
                        {v.status === "EXPECTED" && (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAction(() => apiRequest(`/visitors/${v.id}/check-in`, { method: "POST", token, tenantId }), "Visitor checked in.")}>Check In</button>
                        )}
                        {v.status === "CHECKED_IN" && (
                          <button type="button" className="btn btn-sm" onClick={() => void handleAction(() => apiRequest(`/visitors/${v.id}/check-out`, { method: "POST", token, tenantId }), "Visitor checked out.")}>Check Out</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "complaints" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Helpdesk Triage &amp; Resolution</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Ticket</th><th>Title</th><th>Reporter</th><th>Priority</th><th>Status</th><th>Workflow</th></tr></thead>
              <tbody>
                {complaints.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{c.ticketNumber}</td>
                    <td><strong>{c.title}</strong></td>
                    <td>{c.reportedBy.profile?.fullName ?? "—"}</td>
                    <td><span className="badge badge-warn">{c.priority}</span></td>
                    <td><span className="badge badge-trial">{c.status}</span></td>
                    <td style={{ display: "flex", gap: 6 }}>
                      {c.status === "OPEN" && (
                        <button type="button" className="btn btn-sm" onClick={() => void handleAction(() => apiRequest(`/complaints/${c.id}/status`, { method: "PATCH", token, tenantId, body: { status: "IN_PROGRESS" } }), "Complaint moved to IN_PROGRESS.")}>Start Work</button>
                      )}
                      {(c.status === "IN_PROGRESS" || c.status === "REOPENED") && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAction(() => apiRequest(`/complaints/${c.id}/status`, { method: "PATCH", token, tenantId, body: { status: "RESOLVED", resolutionNotes: "Resolved by site team" } }), "Complaint marked RESOLVED.")}>Resolve</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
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
            <h3 style={{ marginTop: 0 }}>Unit Maintenance Ledger</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Bill #</th><th>Unit</th><th>Month</th><th>Total</th><th>Paid</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{b.billNumber}</td>
                      <td>{b.unit.unitNumber}</td>
                      <td>{b.billingMonth}</td>
                      <td>₹{Number(b.totalInr).toLocaleString("en-IN")}</td>
                      <td>₹{Number(b.paidInr).toLocaleString("en-IN")}</td>
                      <td><span className={`badge ${b.status === "PAID" ? "badge-active" : "badge-warn"}`}>{b.status}</span></td>
                      <td>
                        {b.status !== "PAID" && (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAction(() => apiRequest(`/society-billing/bills/${b.id}/pay`, { method: "POST", token, tenantId, body: { amountInr: Number(b.totalInr) - Number(b.paidInr), paymentMethod: "NEFT", referenceNo: `REF-${Date.now()}` } }), "Payment receipt recorded.")}>Record Full Payment</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "community" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}><Megaphone size={15} /> Post Notice</h3>
            <form onSubmit={(e) => { e.preventDefault(); void handleAction(async () => { await apiRequest("/community/notices", { method: "POST", token, tenantId, body: { propertyId: selectedPropId, ...noticeForm, isPinned: true } }); setNoticeForm({ title: "", body: "", category: "GENERAL" }); }, "Notice published."); }} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input className="input" placeholder="Notice Title" required value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} />
              <textarea className="input" rows={3} placeholder="Details" required value={noticeForm.body} onChange={(e) => setNoticeForm({ ...noticeForm, body: e.target.value })} />
              <button type="submit" className="btn btn-primary">Publish Notice</button>
            </form>
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
              {notices.map((n) => <div key={n.id} style={{ fontSize: 13 }}><strong>{n.title}</strong> <span className="badge">{n.category}</span></div>)}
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
                  <div key={a.id} style={{ fontSize: 13, display: "flex", justifyContent: "space-between" }}>
                    <span>{a.name} <span className="badge">{a.category}</span></span>
                    <span style={{ color: "var(--text-muted)" }}>₹{Number(a.feePerSlotInr).toLocaleString("en-IN")}/slot</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "community" && selectedPropId && token && tenantId && (
        <div style={{ marginTop: 16 }}>
          <CommunityManager token={token} tenantId={tenantId} propertyId={selectedPropId} />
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
                  setWoForm({ title: "", description: "", priority: "MEDIUM", assignedToId: "" });
                }, "Work order created.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginTop: 12 }}
            >
              <input className="input" placeholder="Work Order Title" required value={woForm.title} onChange={(e) => setWoForm({ ...woForm, title: e.target.value })} />
              <input className="input" placeholder="Instructions" required value={woForm.description} onChange={(e) => setWoForm({ ...woForm, description: e.target.value })} />
              <select className="select" value={woForm.priority} onChange={(e) => setWoForm({ ...woForm, priority: e.target.value })}>
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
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
            <div className="table-wrap">
              <table>
                <thead><tr><th>WO #</th><th>Title</th><th>Type</th><th>Assignee</th><th>Status</th><th>Verify</th></tr></thead>
                <tbody>
                  {workOrders.map((wo) => (
                    <tr key={wo.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{wo.woNumber}</td>
                      <td><strong>{wo.title}</strong></td>
                      <td><span className="badge">{wo.type}</span></td>
                      <td>{wo.assignedTo?.profile?.fullName ?? "Unassigned"}</td>
                      <td><span className="badge badge-trial">{wo.status}</span></td>
                      <td>
                        {wo.status === "PENDING_VERIFICATION" && (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAction(() => apiRequest(`/work-orders/${wo.id}`, { method: "PATCH", token, tenantId, body: { status: "COMPLETED" } }), "Work order verified & closed.")}>Approve Completion</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "assets" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Register Building Asset</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAction(async () => {
                  await apiRequest("/assets", { method: "POST", token, tenantId, body: { propertyId: selectedPropId, ...assetForm } });
                  setAssetForm({ name: "", category: "ELECTRICAL", locationLabel: "" });
                }, "Asset registered with QR code.");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Asset Name" required value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} />
              <select className="select" value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })}>
                <option value="ELECTRICAL">Electrical</option>
                <option value="HVAC">HVAC</option>
                <option value="PLUMBING">Plumbing</option>
                <option value="ELEVATOR">Elevator</option>
                <option value="DG_POWER">DG Power</option>
                <option value="FIRE_SAFETY">Fire Safety</option>
              </select>
              <input className="input" placeholder="Location (e.g. Basement 1)" required value={assetForm.locationLabel} onChange={(e) => setAssetForm({ ...assetForm, locationLabel: e.target.value })} />
              <button type="submit" className="btn btn-primary">Register Asset</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Asset Registry</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Asset</th><th>Category</th><th>Location</th><th>QR Token</th><th>Condition</th></tr></thead>
                <tbody>
                  {assets.map((a) => (
                    <tr key={a.id}>
                      <td><strong>{a.name}</strong></td>
                      <td>{a.category}</td>
                      <td>{a.locationLabel}</td>
                      <td style={{ fontFamily: "monospace", color: "var(--accent)" }}>{a.qrToken}</td>
                      <td><span className="badge badge-active">{a.condition}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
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
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => void handleAction(() => apiRequest(`/housekeeping/logs/${latest.id}/verify`, { method: "PATCH", token, tenantId, body: { qualityScore: 96, notes: "Supervisor QA passed" } }), "Housekeeping QA verified.")}>Verify QA (96%)</button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === "workforce" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Workforce Directory &amp; Geo-Attendance</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Employee</th><th>Check In</th><th>Geofence</th><th>Status</th></tr></thead>
              <tbody>
                {attendance.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.employee.user.profile?.fullName ?? a.employee.employeeCode}</strong></td>
                    <td>{new Date(a.checkInAt).toLocaleString("en-IN")}</td>
                    <td><span className={`badge ${a.withinGeofence ? "badge-active" : "badge-warn"}`}>{a.withinGeofence ? "Inside Site" : "Flagged"}</span></td>
                    <td><span className="badge">{a.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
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
