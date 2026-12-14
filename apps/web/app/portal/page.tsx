"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CreditCard,
  Home,
  Megaphone,
  MessageSquareWarning,
  QrCode,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";

const NAV: NavItem[] = [
  { id: "home", label: "My Dashboard", icon: <Home size={16} /> },
  { id: "visitors", label: "Visitor Passes", icon: <QrCode size={16} /> },
  { id: "complaints", label: "My Complaints", icon: <MessageSquareWarning size={16} /> },
  { id: "dues", label: "Dues & Receipts", icon: <CreditCard size={16} /> },
  { id: "amenities", label: "Amenities & Events", icon: <Calendar size={16} /> },
  { id: "notices", label: "Notices & Polls", icon: <Megaphone size={16} /> },
];

export default function OccupantPortalPage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("home");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [myUnits, setMyUnits] = useState<
    Array<{
      id: string;
      occupancyRole: string;
      property: { id: string; name: string; category: string; city: string };
      unit: {
        id: string;
        unitNumber: string;
        floor: { label: string; building: { name: string } };
        occupancies: Array<{
          id: string;
          occupancyRole: string;
          delegatedPermissions: { canViewDues?: boolean; canPayMaintenance?: boolean } | null;
          user: { id: string; email: string; profile: { fullName: string } | null };
        }>;
      };
    }>
  >([]);
  const [visitors, setVisitors] = useState<Array<{ id: string; visitorName: string; visitorPhone: string; purpose: string; qrToken: string; status: string }>>([]);
  const [complaints, setComplaints] = useState<Array<{ id: string; ticketNumber: string; title: string; priority: string; status: string }>>([]);
  const [bills, setBills] = useState<Array<{ id: string; billNumber: string; billingMonth: string; totalInr: string; paidInr: string; status: string; receipts: Array<{ receiptNumber: string; amountPaidInr: string }> }>>([]);
  const [duesDenied, setDuesDenied] = useState(false);
  const [amenities, setAmenities] = useState<Array<{ id: string; name: string; category: string; feePerSlotInr: string }>>([]);
  const [bookings, setBookings] = useState<Array<{ id: string; startsAt: string; endsAt: string; qrToken: string; status: string; amenity: { name: string } }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string; location: string; startsAt: string; status: string; maxCapacity: number; registrations: Array<{ userId: string; status: string; qrTicketToken: string }> }>>([]);
  const [notices, setNotices] = useState<Array<{ id: string; title: string; body: string; category: string }>>([]);
  const [polls, setPolls] = useState<Array<{ id: string; question: string; options: Array<{ id: string; label: string; _count: { votes: number } }>; votes: Array<{ optionId: string }> }>>([]);

  // Forms
  const [visForm, setVisForm] = useState({ visitorName: "", visitorPhone: "", purpose: "Guest Visit" });
  const [cmpForm, setCmpForm] = useState({ title: "", description: "", priority: "MEDIUM" });
  const [bookForm, setBookForm] = useState({
    amenityId: "",
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    startHour: "17:00",
    endHour: "19:00",
  });

  const activePropId = myUnits[0]?.property.id ?? "";
  const activeUnitId = myUnits[0]?.unit.id ?? "";

  const loadAll = async () => {
    if (!token || !tenantId) return;
    setError(null);
    setDuesDenied(false);
    try {
      const unitRes = await apiRequest<typeof myUnits>("/occupants/my-units", { token, tenantId });
      setMyUnits(unitRes);

      const propId = unitRes[0]?.property.id;
      const q = propId ? `?propertyId=${propId}` : "";

      const [visRes, cmpRes, amRes, bkRes, evRes, notRes, pollRes] = await Promise.all([
        apiRequest<typeof visitors>(`/visitors${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof complaints>(`/complaints${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof amenities>(`/amenities${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof bookings>("/amenities/bookings", { token, tenantId }).catch(() => []),
        apiRequest<typeof events>(`/community/events${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof notices>(`/community/notices${q}`, { token, tenantId }).catch(() => []),
        apiRequest<typeof polls>(`/community/polls${q}`, { token, tenantId }).catch(() => []),
      ]);

      setVisitors(visRes);
      setComplaints(cmpRes);
      setAmenities(amRes);
      if (amRes[0]) setBookForm((b) => ({ ...b, amenityId: b.amenityId || amRes[0].id }));
      setBookings(bkRes);
      setEvents(evRes);
      setNotices(notRes);
      setPolls(pollRes);

      try {
        const billRes = await apiRequest<typeof bills>(`/society-billing/bills${q}`, { token, tenantId });
        setBills(billRes);
      } catch {
        setDuesDenied(true);
        setBills([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load portal");
    }
  };

  useEffect(() => {
    if (!loading && !token) router.push("/login");
    else if (token && tenantId) void loadAll();
  }, [loading, token, tenantId]);

  if (loading || !me) return <main className="shell">Loading Occupant Portal...</main>;

  const isOffice = me.roles.includes("OFFICE_EMPLOYEE") || me.roles.includes("OFFICE_ADMIN");

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  return (
    <PortalShell
      portalTitle={isOffice ? "Workplace & Employee App" : "Resident & Community App"}
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      {tab === "home" && (
        <>
          <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <div>
              <h2 style={{ margin: "0 0 4px" }}>Welcome, {me.user.fullName}</h2>
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                {myUnits[0]
                  ? `${myUnits[0].property.name} • ${myUnits[0].unit.floor.building.name} • Unit ${myUnits[0].unit.unitNumber} (${myUnits[0].occupancyRole})`
                  : `${isOffice ? "Corporate Office" : "Residential"} Member`}
              </div>
            </div>
            <span className="badge badge-danger" style={{ gap: 6 }}>
              <ShieldAlert size={13} /> Emergency SOS Ready
            </span>
          </div>

          <div className="grid-kpi">
            <div className="card">
              <div className="kpi-label">Active Visitor Passes</div>
              <div className="kpi-value">{visitors.filter((v) => v.status === "EXPECTED").length}</div>
            </div>
            <div className="card">
              <div className="kpi-label">My Open Complaints</div>
              <div className="kpi-value">{complaints.filter((c) => c.status !== "CLOSED").length}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Maintenance Dues</div>
              <div className="kpi-value">
                {duesDenied
                  ? "Owner Only"
                  : `₹${bills
                      .reduce((s, b) => s + Math.max(0, Number(b.totalInr) - Number(b.paidInr)), 0)
                      .toLocaleString("en-IN")}`}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Upcoming Events</div>
              <div className="kpi-value">{events.filter((e) => e.status === "PUBLISHED").length}</div>
            </div>
          </div>

          {myUnits[0] && myUnits[0].occupancyRole === "OWNER" && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Household / Family Permission Controls</h3>
              {myUnits[0].unit.occupancies
                .filter((o) => o.occupancyRole === "FAMILY_MEMBER")
                .map((fam) => {
                  const canViewDues = Boolean(fam.delegatedPermissions?.canViewDues);
                  return (
                    <div key={fam.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                      <div>
                        <strong>{fam.user.profile?.fullName ?? fam.user.email}</strong>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Dues access: {canViewDues ? "Allowed" : "Restricted"}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          void runAction(
                            () =>
                              apiRequest(`/occupants/${fam.id}/permissions`, {
                                method: "PATCH",
                                token,
                                tenantId,
                                body: {
                                  canViewDues: !canViewDues,
                                  canPayMaintenance: !canViewDues,
                                  canApproveVisitors: true,
                                },
                              }),
                            "Household permissions updated."
                          )
                        }
                      >
                        {canViewDues ? "Revoke Dues Access" : "Grant Dues Access"}
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </>
      )}

      {tab === "visitors" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Pre-Register Visitor (Instant QR Pass)</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/visitors", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId: activePropId,
                      unitId: activeUnitId || undefined,
                      ...visForm,
                      validFrom: new Date().toISOString(),
                      validTo: new Date(Date.now() + 12 * 3600000).toISOString(),
                    },
                  });
                  setVisForm({ visitorName: "", visitorPhone: "", purpose: "Guest Visit" });
                }, "Visitor QR pass generated!");
              }}
              style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}
            >
              <input className="input" placeholder="Visitor Name" required value={visForm.visitorName} onChange={(e) => setVisForm({ ...visForm, visitorName: e.target.value })} />
              <input className="input" placeholder="Mobile Number" required value={visForm.visitorPhone} onChange={(e) => setVisForm({ ...visForm, visitorPhone: e.target.value })} />
              <input className="input" placeholder="Purpose" required value={visForm.purpose} onChange={(e) => setVisForm({ ...visForm, purpose: e.target.value })} />
              <button type="submit" className="btn btn-primary" disabled={!activePropId}>Generate QR Pass</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Visitor Invitations</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Visitor</th><th>Purpose</th><th>QR Pass Token</th><th>Status</th></tr></thead>
                <tbody>
                  {visitors.map((v) => (
                    <tr key={v.id}>
                      <td><strong>{v.visitorName}</strong></td>
                      <td>{v.purpose}</td>
                      <td style={{ fontFamily: "monospace", color: "var(--accent)" }}>{v.qrToken}</td>
                      <td><span className="badge badge-trial">{v.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "complaints" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Raise Service Request / Complaint</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/complaints", {
                    method: "POST",
                    token,
                    tenantId,
                    body: { propertyId: activePropId, unitId: activeUnitId || undefined, ...cmpForm },
                  });
                  setCmpForm({ title: "", description: "", priority: "MEDIUM" });
                }, "Complaint ticket logged!");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
                <input className="input" placeholder="Issue Title (e.g. Bathroom tap leakage)" required value={cmpForm.title} onChange={(e) => setCmpForm({ ...cmpForm, title: e.target.value })} />
                <select className="select" value={cmpForm.priority} onChange={(e) => setCmpForm({ ...cmpForm, priority: e.target.value })}>
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
              <textarea className="input" rows={3} placeholder="Describe the issue" required value={cmpForm.description} onChange={(e) => setCmpForm({ ...cmpForm, description: e.target.value })} />
              <button type="submit" className="btn btn-primary" disabled={!activePropId}>Submit Complaint</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Tickets</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Ticket #</th><th>Title</th><th>Priority</th><th>Status</th><th>Confirm</th></tr></thead>
                <tbody>
                  {complaints.map((c) => (
                    <tr key={c.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{c.ticketNumber}</td>
                      <td><strong>{c.title}</strong></td>
                      <td>{c.priority}</td>
                      <td><span className="badge badge-trial">{c.status}</span></td>
                      <td>
                        {c.status === "RESOLVED" && (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/complaints/${c.id}/status`, { method: "PATCH", token, tenantId, body: { status: "CLOSED", rating: 5, feedback: "Satisfied" } }), "Ticket closed with 5★ rating.")}>Confirm &amp; Close</button>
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

      {tab === "dues" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Maintenance Dues &amp; Digital Receipts</h3>
          {duesDenied ? (
            <div className="error-box">
              Financial dues and billing records are restricted to the Property Owner unless delegated.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Bill #</th><th>Month</th><th>Total</th><th>Paid</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{b.billNumber}</td>
                      <td>{b.billingMonth}</td>
                      <td>₹{Number(b.totalInr).toLocaleString("en-IN")}</td>
                      <td>₹{Number(b.paidInr).toLocaleString("en-IN")}</td>
                      <td><span className={`badge ${b.status === "PAID" ? "badge-active" : "badge-warn"}`}>{b.status}</span></td>
                      <td>
                        {b.status !== "PAID" ? (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/society-billing/bills/${b.id}/pay`, { method: "POST", token, tenantId, body: { amountInr: Number(b.totalInr) - Number(b.paidInr), paymentMethod: "UPI", referenceNo: `UPI-${Date.now()}` } }), "Payment successful! Receipt issued.")}>Pay via UPI</button>
                        ) : (
                          <span style={{ fontSize: 12, color: "var(--success)" }}>{b.receipts[0]?.receiptNumber}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "amenities" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Book Amenity Slot (Conflict-Free)</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/amenities/book", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      amenityId: bookForm.amenityId,
                      startsAt: `${bookForm.date}T${bookForm.startHour}:00.000Z`,
                      endsAt: `${bookForm.date}T${bookForm.endHour}:00.000Z`,
                    },
                  });
                }, "Amenity booked & QR confirmation generated!");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <select className="select" value={bookForm.amenityId} onChange={(e) => setBookForm({ ...bookForm, amenityId: e.target.value })}>
                {amenities.map((a) => <option key={a.id} value={a.id}>{a.name} (₹{a.feePerSlotInr})</option>)}
              </select>
              <input className="input" type="date" value={bookForm.date} onChange={(e) => setBookForm({ ...bookForm, date: e.target.value })} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <input className="input" type="time" value={bookForm.startHour} onChange={(e) => setBookForm({ ...bookForm, startHour: e.target.value })} />
                <input className="input" type="time" value={bookForm.endHour} onChange={(e) => setBookForm({ ...bookForm, endHour: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={!bookForm.amenityId}>Book Slot</button>
            </form>
            <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: 13 }}>My Reservations</strong>
              {bookings.map((bk) => (
                <div key={bk.id} style={{ fontSize: 12, marginTop: 6 }}>
                  {bk.amenity.name} &bull; <span style={{ fontFamily: "monospace" }}>{bk.qrToken}</span> ({bk.status})
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}><Sparkles size={15} /> Community Events</h3>
            {events.map((ev) => {
              const myReg = ev.registrations.find((r) => r.userId === me.user.id);
              return (
                <div key={ev.id} className="card" style={{ background: "var(--bg)", marginBottom: 10 }}>
                  <strong>{ev.title}</strong>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", margin: "4px 0" }}>
                    {ev.location} &bull; {new Date(ev.startsAt).toLocaleDateString("en-IN")}
                  </div>
                  {myReg ? (
                    <div style={{ fontSize: 12, color: "var(--accent)" }}>
                      Status: {myReg.status} &bull; QR: {myReg.qrTicketToken}
                    </div>
                  ) : ev.status === "PUBLISHED" ? (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/community/events/${ev.id}/register`, { method: "POST", token, tenantId, body: { guestCount: 0 } }), "Registered for event!")}>Register</button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "notices" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Community Notices</h3>
            {notices.map((n) => (
              <div key={n.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
                <strong>{n.title}</strong> <span className="badge">{n.category}</span>
                <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "6px 0 0" }}>{n.body}</p>
              </div>
            ))}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Polls &amp; Surveys</h3>
            {polls.map((poll) => {
              const voted = poll.votes[0]?.optionId;
              return (
                <div key={poll.id} style={{ marginBottom: 14 }}>
                  <strong>{poll.question}</strong>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
                    {poll.options.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={Boolean(voted)}
                        className={`btn btn-sm ${voted === opt.id ? "btn-primary" : ""}`}
                        onClick={() => void runAction(() => apiRequest(`/community/polls/${poll.id}/vote`, { method: "POST", token, tenantId, body: { optionId: opt.id } }), "Vote recorded!")}
                      >
                        {opt.label} ({opt._count.votes} votes)
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </PortalShell>
  );
}
