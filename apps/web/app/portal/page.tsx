"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Calendar,
  Car,
  Coffee,
  CreditCard,
  Home,
  Laptop,
  Megaphone,
  MessageSquareWarning,
  QrCode,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { CommunityFeed } from "../../components/CommunityFeed";
import { DepartmentsPanel } from "../../components/DepartmentsPanel";
import { apiRequest } from "../../lib/api";
import { zonedDateKey } from "../../lib/dates";
import { useSession } from "../../lib/session";
import { PageLoader, ResponsiveTable } from "../../components/ui";
import { TaskCentre } from "../../components/TaskCentre";
import { MediaPicker } from "../../components/MediaPicker";
import { MediaGallery } from "../../components/MediaGallery";

const RESIDENTIAL_NAV: NavItem[] = [
  { id: "home", label: "My Dashboard", icon: <Home size={16} /> },
  { id: "feed", label: "Community Feed", icon: <Sparkles size={16} /> },
  { id: "visitors", label: "Visitor Passes", icon: <QrCode size={16} /> },
  { id: "security", label: "Safety & SOS", icon: <ShieldAlert size={16} /> },
  { id: "complaints", label: "My Complaints", icon: <MessageSquareWarning size={16} /> },
  { id: "dues", label: "Dues & Receipts", icon: <CreditCard size={16} /> },
  { id: "amenities", label: "Amenities & Events", icon: <Calendar size={16} /> },
  { id: "notices", label: "Notices & Polls", icon: <Megaphone size={16} /> },
];

const OFFICE_NAV: NavItem[] = [
  { id: "home", label: "My Workplace", icon: <Briefcase size={16} /> },
  { id: "feed", label: "Community Feed", icon: <Sparkles size={16} /> },
  { id: "desks", label: "Desks & Meeting Rooms", icon: <Laptop size={16} /> },
  { id: "parking-req", label: "Parking & Office Requests", icon: <Car size={16} /> },
  { id: "directory", label: "Office Directory", icon: <Users size={16} /> },
  { id: "visitors", label: "Guest Invites", icon: <QrCode size={16} /> },
  { id: "security", label: "Safety & SOS", icon: <ShieldAlert size={16} /> },
  { id: "complaints", label: "Facility Helpdesk", icon: <MessageSquareWarning size={16} /> },
  { id: "notices", label: "Office Notices", icon: <Megaphone size={16} /> },
];

export default function OccupantPortalPage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("home");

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

  // Scroll the deep-linked record into view once its list has rendered.
  useEffect(() => {
    if (!recordId) return;
    let tries = 0;
    const timer = setInterval(() => {
      const el = document.getElementById(`rec-${recordId}`);
      if (el || ++tries > 24) {
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
        clearInterval(timer);
      }
    }, 250);
    return () => clearInterval(timer);
  }, [recordId, tab]);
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
  const [bookings, setBookings] = useState<Array<{ id: string; startsAt: string; endsAt: string; qrToken: string; status: string; feeInr: number; paymentStatus: string; amenity: { name: string } }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string; location: string; startsAt: string; status: string; maxCapacity: number; registrationFeeInr: number; registrations: Array<{ userId: string; status: string; qrTicketToken: string; paymentStatus: string; feeInr: number }> }>>([]);
  const [notices, setNotices] = useState<Array<{ id: string; title: string; body: string; category: string }>>([]);
  const [polls, setPolls] = useState<Array<{ id: string; question: string; options: Array<{ id: string; label: string; _count: { votes: number } }>; votes: Array<{ optionId: string }> }>>([]);

  // Phase 4 Workplace State
  const [workstations, setWorkstations] = useState<Array<{ id: string; deskCode: string; isHotDesk: boolean; hasMonitor: boolean }>>([]);
  const [deskBookings, setDeskBookings] = useState<Array<{ id: string; startsAt: string; endsAt: string; workstation: { deskCode: string }; user: { profile: { fullName: string } | null } }>>([]);
  const [meetingRooms, setMeetingRooms] = useState<Array<{ id: string; name: string; roomCode: string; capacity: number; hasVideoConf: boolean }>>([]);
  const [roomBookings, setRoomBookings] = useState<Array<{ id: string; title: string; startsAt: string; endsAt: string; meetingRoom: { name: string } }>>([]);
  const [parkingSpaces, setParkingSpaces] = useState<Array<{ id: string; slotCode: string; evEnabled: boolean }>>([]);
  const [parkingReservations, setParkingReservations] = useState<Array<{ id: string; vehicleNumber: string; startsAt: string; parkingSpace: { slotCode: string } }>>([]);
  const [workplaceRequests, setWorkplaceRequests] = useState<Array<{ id: string; requestType: string; title: string; status: string }>>([]);
  const [directory, setDirectory] = useState<Array<{ id: string; unit: { unitNumber: string }; user: { email: string; profile: { fullName: string } | null } }>>([]);
  const [wpAnalytics, setWpAnalytics] = useState<{ totalDesks: number; activeDeskBookings: number; totalRooms: number; activeRoomBookings: number; openRequests: number } | null>(null);

  // Forms
  const [visForm, setVisForm] = useState({ visitorName: "", visitorPhone: "", purpose: "Guest Visit" });
  const [secPasses, setSecPasses] = useState<Array<{ id: string; visitorName: string; visitorPhone: string | null; purpose: string; qrToken: string; status: string; validTo: string }>>([]);
  const [secWalkIns, setSecWalkIns] = useState<Array<{ id: string; visitorName: string; visitorPhone: string; purpose: string; approvalStatus: string; visitStatus: string }>>([]);
  const [secDeliveries, setSecDeliveries] = useState<Array<{ id: string; deliveryCategory: string; deliveryCompany: string | null; status: string; requireOtp: boolean }>>([]);
  const [secIncidents, setSecIncidents] = useState<Array<{ id: string; incidentNumber: string; incidentCategory: string; priority: string; status: string; description: string }>>([]);
  const [secIncidentForm, setSecIncidentForm] = useState({ incidentCategory: "SUSPICIOUS_ACTIVITY", priority: "MEDIUM", description: "" });
  const [sosForm, setSosForm] = useState({ emergencyType: "SECURITY_THREAT", locationLabel: "", message: "" });
  const [cmpForm, setCmpForm] = useState({ title: "", description: "", priority: "MEDIUM" });
  const [myTickets, setMyTickets] = useState<Array<{ id: string; ticketNumber: string; title: string; status: string; priority: string; slaStatus?: string | null; csatRating?: number | null }>>([]);
  const [occSummary, setOccSummary] = useState<{
    ownerships: Array<{ id: string; ownershipType: string; sharePercentage: string | number; unit?: { unitNumber: string } | null; property?: { name: string } | null }>;
    tenancies: Array<{ id: string; tenancyType: string; status: string; endDate?: string | null; unit?: { unitNumber: string } | null }>;
    households: Array<{ id: string; name?: string | null; members: Array<{ id: string; relationship: string; person?: { fullName: string } | null }> }>;
    occupancies: Array<{ id: string; occupancyCategory: string; status: string; unit?: { unitNumber: string } | null }>;
  } | null>(null);
  const [ratingTicketId, setRatingTicketId] = useState<string | null>(null);
  const [ticketCsat, setTicketCsat] = useState({ overallRating: 5, comments: "" });
  const [closingComplaintId, setClosingComplaintId] = useState<string | null>(null);
  const [csatDraft, setCsatDraft] = useState({ rating: 5, feedback: "" });
  const [kbArticles, setKbArticles] = useState<Array<{ id: string; title: string; summary?: string | null; body: string; helpfulCount: number }>>([]);
  const [kbSearch, setKbSearch] = useState("");
  const [catalogueItems, setCatalogueItems] = useState<Array<{ id: string; name: string; defaultPriority: string }>>([]);
  const [serviceReqForm, setServiceReqForm] = useState({ catalogueItemId: "", title: "", description: "" });
  const [bookForm, setBookForm] = useState({
    amenityId: "",
    date: zonedDateKey(new Date(Date.now() + 86400000)) ?? "",
    startHour: "17:00",
    endHour: "19:00",
  });
  const [deskForm, setDeskForm] = useState({ workstationId: "", date: zonedDateKey(new Date(Date.now() + 86400000)) ?? "" });
  const [roomForm, setRoomForm] = useState({ meetingRoomId: "", title: "Team Standup", date: zonedDateKey(new Date(Date.now() + 86400000)) ?? "", startHour: "10:00", endHour: "11:00", attendeeCount: 4 });
  const [parkForm, setParkForm] = useState({ parkingSpaceId: "", vehicleNumber: "KA01AB1234", date: zonedDateKey(new Date(Date.now() + 86400000)) ?? "" });
  const [reqForm, setReqForm] = useState({ requestType: "PANTRY", title: "", description: "" });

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
      const hasWorkplace = Boolean(
        me?.permissions.includes("workplace:spaces:read") ||
          me?.roles.some((r) => ["OFFICE_EMPLOYEE", "OFFICE_ADMIN", "DEPT_HEAD"].includes(r))
      );

      const loadErrors: string[] = [];
      const guard = <T,>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
        p.catch((err) => {
          const msg = err instanceof Error ? err.message : "Request failed";
          loadErrors.push(`${label} (${msg})`);
          return fallback;
        });

      const [
        visRes,
        cmpRes,
        tktRes,
        occSumRes,
        kbRes,
        catRes,
        amRes,
        bkRes,
        evRes,
        notRes,
        pollRes,
        wsRes,
        wsBkRes,
        mrRes,
        mrBkRes,
        pkRes,
        pkBkRes,
        reqRes,
        dirRes,
        anRes,
        spRes,
        swRes,
        sdRes,
        siRes,
      ] = await Promise.all([
        guard("Visitors", apiRequest<typeof visitors>(`/visitors${q}`, { token, tenantId }), []),
        guard("Complaints", apiRequest<typeof complaints>(`/complaints${q}`, { token, tenantId }), []),
        guard("Tickets", apiRequest<typeof myTickets>(`/tickets${q}`, { token, tenantId }), []),
        guard("Occupancy Summary", apiRequest<NonNullable<typeof occSummary>>("/occupancy/my-summary", { token, tenantId }), null as never),
        guard("KB", apiRequest<typeof kbArticles>("/tickets/kb", { token, tenantId }), []),
        guard("Catalogue", apiRequest<typeof catalogueItems>("/tickets/catalogue?activeOnly=true", { token, tenantId }), []),
        guard("Amenities", apiRequest<typeof amenities>(`/amenities${q}`, { token, tenantId }), []),
        guard("Amenity Bookings", apiRequest<typeof bookings>("/amenities/bookings", { token, tenantId }), []),
        guard("Events", apiRequest<typeof events>(`/community/events${q}`, { token, tenantId }), []),
        guard("Notices", apiRequest<typeof notices>(`/community/notices${q}`, { token, tenantId }), []),
        guard("Polls", apiRequest<typeof polls>(`/community/polls${q}`, { token, tenantId }), []),
        hasWorkplace ? guard("Workstations", apiRequest<typeof workstations>(`/workplace/workstations${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Desk Bookings", apiRequest<typeof deskBookings>("/workplace/workstations/bookings", { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Meeting Rooms", apiRequest<typeof meetingRooms>(`/workplace/meeting-rooms${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Room Bookings", apiRequest<typeof roomBookings>("/workplace/meeting-rooms/bookings", { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Parking", apiRequest<typeof parkingSpaces>(`/workplace/parking${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Parking Reservations", apiRequest<typeof parkingReservations>("/workplace/parking/reservations", { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Workplace Requests", apiRequest<typeof workplaceRequests>(`/workplace/requests${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Directory", apiRequest<typeof directory>(`/workplace/directory${q}`, { token, tenantId }), []) : Promise.resolve([]),
        hasWorkplace ? guard("Workplace Analytics", apiRequest<typeof wpAnalytics>(`/workplace/analytics${q}`, { token, tenantId }), null) : Promise.resolve(null),
        guard("Security Passes", apiRequest<typeof secPasses>(`/security/passes${q}`, { token, tenantId }), []),
        guard("Walk-Ins", apiRequest<typeof secWalkIns>(`/security/walk-ins${q}`, { token, tenantId }), []),
        guard("Deliveries", apiRequest<typeof secDeliveries>(`/security/deliveries${q}`, { token, tenantId }), []),
        guard("Incidents", apiRequest<typeof secIncidents>(`/security/incidents${q}`, { token, tenantId }), []),
      ]);
      if (loadErrors.length > 0) {
        setError(`Some sections failed to load: ${loadErrors.join("; ")}`);
      }

      setVisitors(visRes);
      setComplaints(cmpRes);
      setMyTickets(tktRes);
      setOccSummary(occSumRes);
      setKbArticles(kbRes);
      setCatalogueItems(catRes);
      setAmenities(amRes);
      if (amRes[0]) setBookForm((b) => ({ ...b, amenityId: b.amenityId || amRes[0].id }));
      setBookings(bkRes);
      setEvents(evRes);
      setNotices(notRes);
      setPolls(pollRes);
      setWorkstations(wsRes);
      if (wsRes[0]) setDeskForm((d) => ({ ...d, workstationId: d.workstationId || wsRes[0].id }));
      setDeskBookings(wsBkRes);
      setMeetingRooms(mrRes);
      if (mrRes[0]) setRoomForm((r) => ({ ...r, meetingRoomId: r.meetingRoomId || mrRes[0].id }));
      setRoomBookings(mrBkRes);
      setParkingSpaces(pkRes);
      if (pkRes[0]) setParkForm((p) => ({ ...p, parkingSpaceId: p.parkingSpaceId || pkRes[0].id }));
      setParkingReservations(pkBkRes);
      setWorkplaceRequests(reqRes);
      setDirectory(dirRes);
      setWpAnalytics(anRes);
      setSecPasses(spRes);
      setSecWalkIns(swRes);
      setSecDeliveries(sdRes);
      setSecIncidents(siRes);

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
    else if (token && tenantId && me) void loadAll();
  }, [loading, token, tenantId, me?.user.id]);

  if (loading || !me) return <PageLoader label="Loading Occupant Portal…" />;

  const isOffice =
    me.roles.includes("OFFICE_EMPLOYEE") ||
    me.roles.includes("OFFICE_ADMIN") ||
    me.roles.includes("DEPT_HEAD");
  const isOfficeAdmin = me.roles.includes("OFFICE_ADMIN");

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
      navItems={isOffice ? OFFICE_NAV : RESIDENTIAL_NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      {tab === "feed" && token && tenantId && (
        activePropId ? (
          <CommunityFeed
            token={token}
            tenantId={tenantId}
            propertyId={activePropId}
            currentUserId={me.user.id}
            canPost={me.permissions?.includes("comm:feed:create") ?? true}
            canModerate={me.permissions?.includes("comm:feed:moderate") ?? false}
          />
        ) : (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Community Feed</h3>
            <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
              You do not have an active unit or workspace property assignment yet. Once linked to a property, your community feed and birthday celebrations will appear here.
            </p>
          </div>
        )
      )}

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

          {token && tenantId && (
            <TaskCentre token={token} tenantId={tenantId} roles={me.roles} />
          )}

          {occSummary && (occSummary.occupancies.length > 0 || occSummary.ownerships.length > 0 || occSummary.tenancies.length > 0 || occSummary.households.length > 0) && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>My Occupancy, Ownership, Tenancy &amp; Household</h3>
              <div className="grid-split" style={{ fontSize: 13 }}>
                <div>
                  <strong>Active Occupancies ({occSummary.occupancies.length})</strong>
                  {occSummary.occupancies.map((o) => (
                    <div key={o.id}>• Unit {o.unit?.unitNumber ?? "—"} — {o.occupancyCategory} [{o.status}]</div>
                  ))}
                  {occSummary.ownerships.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <strong>Ownerships ({occSummary.ownerships.length})</strong>
                      {occSummary.ownerships.map((ow) => (
                        <div key={ow.id}>• {ow.unit?.unitNumber ?? ow.property?.name ?? "Unit"} — {ow.sharePercentage}% ({ow.ownershipType})</div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  {occSummary.tenancies.length > 0 && (
                    <div>
                      <strong>Tenancies ({occSummary.tenancies.length})</strong>
                      {occSummary.tenancies.map((t) => (
                        <div key={t.id}>• Unit {t.unit?.unitNumber ?? "—"} — {t.tenancyType} [{t.status}]</div>
                      ))}
                    </div>
                  )}
                  {occSummary.households.length > 0 && (
                    <div style={{ marginTop: 8 }}>
                      <strong>Households ({occSummary.households.length})</strong>
                      {occSummary.households.map((h) => (
                        <div key={h.id}>• {h.name ?? "Household"} ({h.members.length} members)</div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid-kpi">
            <div className="card">
              <div className="kpi-label">Active Visitor Passes</div>
              <div className="kpi-value">{visitors.filter((v) => v.status === "EXPECTED").length}</div>
            </div>
            <div className="card">
              <div className="kpi-label">My Open Complaints</div>
              <div className="kpi-value">{complaints.filter((c) => c.status !== "CLOSED").length}</div>
            </div>
            {isOffice ? (
              <>
                <div className="card">
                  <div className="kpi-label">Hot Desks (Booked / Total)</div>
                  <div className="kpi-value">
                    {wpAnalytics?.activeDeskBookings ?? 0} / {wpAnalytics?.totalDesks ?? 0}
                  </div>
                </div>
                <div className="card">
                  <div className="kpi-label">Meeting Rooms Active</div>
                  <div className="kpi-value">
                    {wpAnalytics?.activeRoomBookings ?? 0} / {wpAnalytics?.totalRooms ?? 0}
                  </div>
                </div>
              </>
            ) : (
              <>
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
              </>
            )}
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
            <h3 style={{ marginTop: 0 }}>Pre-Register Visitor (Signed Cryptographic QR Pass)</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/security/passes", {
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
                }, "Signed Visitor QR pass generated!");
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
            <h3 style={{ marginTop: 0 }}>Signed Visitor Passes</h3>
            <ResponsiveTable
              rows={secPasses}
              highlightId={recordId}
              rowKey={(v) => v.id}
              emptyMessage="No signed visitor passes issued yet."
              columns={[
                { key: "visitor", label: "Visitor", primary: true, render: (v) => <strong>{v.visitorName}</strong> },
                { key: "purpose", label: "Purpose", render: (v) => v.purpose },
                { key: "qr", label: "QR Pass Token", render: (v) => <span style={{ fontFamily: "monospace", color: "var(--accent)", fontSize: 12, wordBreak: "break-all", overflowWrap: "anywhere" }}>{v.qrToken}</span> },
                { key: "status", label: "Status", render: (v) => <span className="badge badge-trial">{v.status}</span> },
                {
                  key: "cancel",
                  label: "Action",
                  render: (v) =>
                    ["APPROVED", "PENDING_APPROVAL", "DRAFT"].includes(v.status) ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/security/passes/${v.id}/cancel`, { method: "POST", token, tenantId, body: { reason: "Cancelled by host" } }),
                            "Visitor pass cancelled."
                          )
                        }
                      >
                        Cancel
                      </button>
                    ) : null,
                },
              ]}
            />
          </div>

          {secWalkIns.length > 0 && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Gate Walk-In Requests</h3>
              <ResponsiveTable
                rows={secWalkIns}
                rowKey={(w) => w.id}
                emptyMessage="No walk-in approvals pending."
                columns={[
                  { key: "visitor", label: "Visitor", primary: true, render: (w) => <strong>{w.visitorName}</strong> },
                  { key: "phone", label: "Phone", render: (w) => w.visitorPhone },
                  { key: "approval", label: "Approval", render: (w) => <span className="badge">{w.approvalStatus}</span> },
                  {
                    key: "act",
                    label: "Decision",
                    render: (w) =>
                      w.approvalStatus === "PENDING" ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/security/walk-ins/${w.id}/decision`, { method: "POST", token, tenantId, body: { decision: "APPROVED" } }), "Walk-in approved.")}>Approve</button>
                          <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/walk-ins/${w.id}/decision`, { method: "POST", token, tenantId, body: { decision: "REJECTED", reason: "Declined by resident" } }), "Walk-in rejected.")}>Reject</button>
                        </div>
                      ) : (
                        <span>{w.visitStatus}</span>
                      ),
                  },
                ]}
              />
            </div>
          )}

          {secDeliveries.length > 0 && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Deliveries &amp; Parcels</h3>
              <ResponsiveTable
                rows={secDeliveries}
                rowKey={(d) => d.id}
                emptyMessage="No deliveries waiting."
                columns={[
                  { key: "co", label: "Delivery", primary: true, render: (d) => <strong>{d.deliveryCompany ?? d.deliveryCategory}</strong> },
                  { key: "status", label: "Status", render: (d) => <span className="badge">{d.status}</span> },
                  {
                    key: "act",
                    label: "Action",
                    render: (d) =>
                      ["ARRIVED", "NOTIFIED", "IN_HOLDING"].includes(d.status) ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/security/deliveries/${d.id}/action`, { method: "POST", token, tenantId, body: { action: "APPROVE_HANDOVER" } }), "Handover approved for gate.")}>Approve Gate Handover</button>
                          <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/security/deliveries/${d.id}/action`, { method: "POST", token, tenantId, body: { action: "REFUSE", reason: "Refused by occupant" } }), "Delivery refused.")}>Refuse</button>
                        </div>
                      ) : null,
                  },
                ]}
              />
            </div>
          )}

          {visitors.length > 0 && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Legacy Visitor Invitations</h3>
              <ResponsiveTable
                rows={visitors}
                highlightId={recordId}
                rowKey={(v) => v.id}
                emptyMessage="No legacy visitor passes issued yet."
                columns={[
                  { key: "visitor", label: "Visitor", primary: true, render: (v) => <strong>{v.visitorName}</strong> },
                  { key: "purpose", label: "Purpose", render: (v) => v.purpose },
                  { key: "qr", label: "QR Pass Token", render: (v) => <span style={{ fontFamily: "monospace", color: "var(--accent)" }}>{v.qrToken}</span> },
                  { key: "status", label: "Status", render: (v) => <span className="badge badge-trial">{v.status}</span> },
                ]}
              />
            </div>
          )}
        </>
      )}

      {tab === "security" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="grid-split">
            <div className="card" style={{ borderColor: "var(--danger)" }}>
              <h3 style={{ marginTop: 0, color: "var(--danger)" }}>Trigger Emergency SOS</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/security/emergencies/sos", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId: activePropId,
                        emergencyType: sosForm.emergencyType,
                        locationLabel: sosForm.locationLabel || (myUnits[0]?.unit.unitNumber ? `Unit ${myUnits[0].unit.unitNumber}` : "Occupant Location"),
                        message: sosForm.message,
                        priority: "CRITICAL",
                      },
                    });
                    setSosForm({ ...sosForm, message: "" });
                  }, "Emergency SOS dispatched to security control room!");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" value={sosForm.emergencyType} onChange={(e) => setSosForm({ ...sosForm, emergencyType: e.target.value })}>
                  <option value="SECURITY_THREAT">Security Threat</option>
                  <option value="MEDICAL">Medical Emergency</option>
                  <option value="FIRE">Fire / Smoke</option>
                  <option value="SAFETY_HAZARD">Safety Hazard</option>
                </select>
                <input className="input" placeholder="Location (e.g. Tower A Unit 302)" value={sosForm.locationLabel} onChange={(e) => setSosForm({ ...sosForm, locationLabel: e.target.value })} />
                <input className="input" placeholder="Emergency message" required value={sosForm.message} onChange={(e) => setSosForm({ ...sosForm, message: e.target.value })} />
                <button type="submit" className="btn btn-sm" style={{ background: "var(--danger)", color: "#fff" }} disabled={!activePropId}>
                  Send Emergency SOS
                </button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Report Security Incident</h3>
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
                        unitId: activeUnitId || undefined,
                        ...secIncidentForm,
                      },
                    });
                    setSecIncidentForm({ ...secIncidentForm, description: "" });
                  }, "Security incident submitted.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" value={secIncidentForm.incidentCategory} onChange={(e) => setSecIncidentForm({ ...secIncidentForm, incidentCategory: e.target.value })}>
                  <option value="SUSPICIOUS_ACTIVITY">Suspicious Activity</option>
                  <option value="UNAUTHORISED_ENTRY">Unauthorised Entry</option>
                  <option value="LOST_PROPERTY">Lost Property</option>
                  <option value="VEHICLE_INCIDENT">Vehicle Incident</option>
                  <option value="SAFETY_INCIDENT">Safety Incident</option>
                </select>
                <select className="select" value={secIncidentForm.priority} onChange={(e) => setSecIncidentForm({ ...secIncidentForm, priority: e.target.value })}>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
                <textarea className="input" placeholder="Describe the security concern..." required value={secIncidentForm.description} onChange={(e) => setSecIncidentForm({ ...secIncidentForm, description: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!activePropId}>Submit Security Incident</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>My Reported Security Incidents</h3>
            <ResponsiveTable
              rows={secIncidents}
              rowKey={(i) => i.id}
              emptyMessage="No security incidents reported by your account."
              columns={[
                { key: "num", label: "Incident", primary: true, render: (i) => <strong>{i.incidentNumber}</strong> },
                { key: "cat", label: "Category", render: (i) => i.incidentCategory },
                { key: "prio", label: "Priority", render: (i) => <span className="badge badge-warn">{i.priority}</span> },
                { key: "status", label: "Status", render: (i) => <span className="badge">{i.status}</span> },
              ]}
            />
          </div>
        </div>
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
              <div className="grid-split">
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
            <ResponsiveTable
              rows={complaints}
              highlightId={recordId}
              rowKey={(c) => c.id}
              emptyMessage="No complaints raised yet."
              columns={[
                {
                  key: "ticket", label: "Ticket #", primary: true,
                  render: (c) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{c.ticketNumber}</span> <strong>{c.title}</strong><MediaGallery auth={{ token, tenantId }} entityType="complaints" entityId={c.id} maxItems={3} /></>,
                },
                { key: "priority", label: "Priority", render: (c) => c.priority },
                { key: "status", label: "Status", render: (c) => <span className="badge badge-trial">{c.status}</span> },
                {
                  key: "attach", label: "Attach",
                  render: (c) => c.status !== "CLOSED" ? (
                    <MediaPicker auth={{ token, tenantId }} category="COMPLAINT_ATTACHMENT" entityType="complaints" entityId={c.id} maxFiles={3} />
                  ) : null,
                },
                {
                  key: "confirm", label: "Confirm",
                  render: (c) =>
                    c.status === "RESOLVED" ? (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => {
                        setClosingComplaintId(c.id);
                        setCsatDraft({ rating: 5, feedback: "" });
                      }}>Confirm &amp; Close</button>
                    ) : null,
                },
              ]}
            />
            {closingComplaintId && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const id = closingComplaintId;
                  setClosingComplaintId(null);
                  void runAction(
                    () =>
                      apiRequest(`/complaints/${id}/status`, {
                        method: "PATCH",
                        token,
                        tenantId,
                        body: {
                          status: "CLOSED",
                          rating: csatDraft.rating,
                          feedback: csatDraft.feedback.trim() || undefined,
                        },
                      }),
                    "Ticket confirmed & closed."
                  );
                }}
                style={{ marginTop: 12, padding: 12, border: "1px solid var(--border)", borderRadius: 8, display: "flex", flexDirection: "column", gap: 8 }}
              >
                <strong>Rate &amp; Close Ticket</strong>
                <div className="grid-split">
                  <select className="select" value={csatDraft.rating} onChange={(e) => setCsatDraft({ ...csatDraft, rating: Number(e.target.value) })}>
                    <option value={5}>5 - Excellent</option>
                    <option value={4}>4 - Good</option>
                    <option value={3}>3 - Average</option>
                    <option value={2}>2 - Poor</option>
                    <option value={1}>1 - Very Poor</option>
                  </select>
                  <input className="input" placeholder="Feedback (optional)" value={csatDraft.feedback} onChange={(e) => setCsatDraft({ ...csatDraft, feedback: e.target.value })} />
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" className="btn btn-sm btn-primary">Confirm &amp; Close</button>
                  <button type="button" className="btn btn-sm" onClick={() => setClosingComplaintId(null)}>Cancel</button>
                </div>
              </form>
            )}
          </div>
          {catalogueItems.length > 0 && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Service Catalogue Request</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId: activePropId,
                        unitId: activeUnitId || undefined,
                        catalogueItemId: serviceReqForm.catalogueItemId || undefined,
                        title: serviceReqForm.title,
                        description: serviceReqForm.description,
                        type: "SERVICE_REQUEST",
                        channel: "WEB_PORTAL",
                      },
                    });
                    setServiceReqForm({ catalogueItemId: "", title: "", description: "" });
                  }, "Service request submitted!");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select
                  className="select"
                  value={serviceReqForm.catalogueItemId}
                  onChange={(e) => {
                    const item = catalogueItems.find((i) => i.id === e.target.value);
                    setServiceReqForm({
                      ...serviceReqForm,
                      catalogueItemId: e.target.value,
                      title: serviceReqForm.title || item?.name || "",
                    });
                  }}
                >
                  <option value="">-- Select Service --</option>
                  {catalogueItems.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.defaultPriority})</option>)}
                </select>
                <input className="input" placeholder="Request Title" required value={serviceReqForm.title} onChange={(e) => setServiceReqForm({ ...serviceReqForm, title: e.target.value })} />
                <textarea className="input" rows={2} placeholder="Details" required value={serviceReqForm.description} onChange={(e) => setServiceReqForm({ ...serviceReqForm, description: e.target.value })} />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!activePropId}>Submit Service Request</button>
              </form>
            </div>
          )}
          {myTickets.length > 0 && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>My Helpdesk &amp; Service Tickets</h3>
              <ResponsiveTable
                rows={myTickets}
                rowKey={(t) => t.id}
                emptyMessage="No service tickets yet."
                columns={[
                  { key: "title", label: "Ticket", primary: true, render: (t) => <><span style={{ fontFamily: "monospace", fontSize: 12 }}>{t.ticketNumber}</span> <strong>{t.title}</strong></> },
                  { key: "prio", label: "Priority", render: (t) => <span className="badge badge-warn">{t.priority}</span> },
                  { key: "status", label: "Status", render: (t) => <span className="badge badge-trial">{t.status}</span> },
                  { key: "sla", label: "SLA", render: (t) => <span className="badge">{t.slaStatus ?? "ON_TRACK"}</span> },
                  {
                    key: "csat",
                    label: "CSAT",
                    render: (t) =>
                      t.csatRating ? (
                        <span className="badge">{t.csatRating} / 5</span>
                      ) : ["RESOLVED", "CLOSED"].includes(t.status) ? (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => { setRatingTicketId(t.id); setTicketCsat({ overallRating: 5, comments: "" }); }}>
                          Rate Service
                        </button>
                      ) : null,
                  },
                ]}
              />
              {ratingTicketId && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const id = ratingTicketId;
                    setRatingTicketId(null);
                    void runAction(
                      () =>
                        apiRequest(`/tickets/${id}/csat`, {
                          method: "POST",
                          token,
                          tenantId,
                          body: {
                            overallRating: ticketCsat.overallRating,
                            comments: ticketCsat.comments.trim() || undefined,
                          },
                        }),
                      "CSAT feedback submitted."
                    );
                  }}
                  style={{ marginTop: 12, padding: 12, border: "1px solid var(--border)", borderRadius: 8, display: "flex", flexDirection: "column", gap: 8 }}
                >
                  <strong>Rate Helpdesk Service</strong>
                  <div className="grid-split">
                    <select className="select" value={ticketCsat.overallRating} onChange={(e) => setTicketCsat({ ...ticketCsat, overallRating: Number(e.target.value) })}>
                      <option value={5}>5 - Excellent</option>
                      <option value={4}>4 - Good</option>
                      <option value={3}>3 - Average</option>
                      <option value={2}>2 - Poor</option>
                      <option value={1}>1 - Very Poor</option>
                    </select>
                    <input className="input" placeholder="Comments (optional)" value={ticketCsat.comments} onChange={(e) => setTicketCsat({ ...ticketCsat, comments: e.target.value })} />
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="submit" className="btn btn-sm btn-primary">Submit Rating</button>
                    <button type="button" className="btn btn-sm" onClick={() => setRatingTicketId(null)}>Cancel</button>
                  </div>
                </form>
              )}
            </div>
          )}
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>Knowledge Base &amp; Self-Help</h3>
              <input className="input" style={{ maxWidth: 240 }} placeholder="Search articles..." value={kbSearch} onChange={(e) => setKbSearch(e.target.value)} />
            </div>
            {kbArticles
              .filter((a) => !kbSearch.trim() || a.title.toLowerCase().includes(kbSearch.toLowerCase()) || a.body.toLowerCase().includes(kbSearch.toLowerCase()))
              .slice(0, 8)
              .map((a) => (
                <div key={a.id} style={{ padding: "8px 0", borderTop: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>{a.title}</strong>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/tickets/kb/${a.id}/feedback`, { method: "POST", token, tenantId, body: { isHelpful: true } }),
                          "Marked article as helpful."
                        )
                      }
                    >
                      Helpful ({a.helpfulCount})
                    </button>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>{a.summary || a.body}</div>
                </div>
              ))}
            {kbArticles.length === 0 && <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No published knowledge articles yet.</p>}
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
            <ResponsiveTable
              rows={bills}
              highlightId={recordId}
              rowKey={(b) => b.id}
              emptyMessage="No maintenance bills found."
              columns={[
                { key: "bill", label: "Bill #", primary: true, render: (b) => <span style={{ fontFamily: "monospace", fontSize: 12 }}>{b.billNumber} · {b.billingMonth}</span> },
                { key: "total", label: "Total", render: (b) => `₹${Number(b.totalInr).toLocaleString("en-IN")}` },
                { key: "paid", label: "Paid", render: (b) => `₹${Number(b.paidInr).toLocaleString("en-IN")}` },
                { key: "status", label: "Status", render: (b) => <span className={`badge ${b.status === "PAID" ? "badge-active" : "badge-warn"}`}>{b.status}</span> },
                {
                  key: "action", label: "Action",
                  render: (b) =>
                    b.status !== "PAID" ? (
                      <button type="button" className="btn btn-sm" disabled title="Verified Razorpay or authorised manual settlement is required">Payment Gateway Required</button>
                    ) : (
                      <span style={{ fontSize: 12, color: "var(--success)" }}>{b.receipts[0]?.receiptNumber}</span>
                    ),
                },
              ]}
            />
          )}
        </div>
      )}

      {tab === "amenities" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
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
              <div className="grid-2">
                <input className="input" type="time" value={bookForm.startHour} onChange={(e) => setBookForm({ ...bookForm, startHour: e.target.value })} />
                <input className="input" type="time" value={bookForm.endHour} onChange={(e) => setBookForm({ ...bookForm, endHour: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={!bookForm.amenityId}>Book Slot</button>
            </form>
            <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: 13 }}>My Reservations</strong>
              {bookings.map((bk) => (
                <div key={bk.id} id={recordId === bk.id ? `rec-${bk.id}` : undefined} className={recordId === bk.id ? "record-hit" : undefined} style={{ fontSize: 12, marginTop: 6 }}>
                  {bk.amenity.name} &bull; <span style={{ fontFamily: "monospace" }}>{bk.qrToken}</span> ({bk.status})
                  {Number(bk.feeInr) > 0 && <> &bull; Fee: ₹{Number(bk.feeInr).toLocaleString("en-IN")}</>}
                  {bk.paymentStatus === "PENDING" && <> &bull; <strong style={{ color: "var(--warn, #b45309)" }}>Payment due</strong></>}
                  {bk.paymentStatus === "PAID" && <> &bull; Paid</>}
                  {bk.paymentStatus === "PENDING" && bk.status !== "CANCELLED" && (
                    <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => {
                      void runAction(
                        () => apiRequest("/finance/payments/manual-declare", {
                          method: "POST",
                          token,
                          tenantId,
                          body: {
                            payerName: me.user.fullName,
                            paymentMethod: "UPI_MANUAL",
                            amountInr: Number(bk.feeInr),
                            manualReference: `AMENITY-${bk.qrToken}`,
                          },
                        }),
                        "Payment declaration submitted for finance verification."
                      );
                    }}>Submit Payment Declaration</button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}><Sparkles size={15} /> Community Events</h3>
            {events.map((ev) => {
              const myReg = ev.registrations.find((r) => r.userId === me.user.id);
              return (
                <div key={ev.id} id={recordId === ev.id ? `rec-${ev.id}` : undefined} className={`card${recordId === ev.id ? " record-hit" : ""}`} style={{ background: "var(--bg)", marginBottom: 10 }}>
                  <strong>{ev.title}</strong>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", margin: "4px 0" }}>
                    {ev.location} &bull; {new Date(ev.startsAt).toLocaleDateString("en-IN")}
                    {Number(ev.registrationFeeInr) > 0 && <> &bull; Fee: ₹{Number(ev.registrationFeeInr).toLocaleString("en-IN")}/seat</>}
                  </div>
                  {myReg ? (
                    <div style={{ fontSize: 12, color: "var(--accent)" }}>
                      Status: {myReg.status} &bull; QR: {myReg.qrTicketToken}
                      {myReg.paymentStatus === "PENDING" && <> &bull; <strong style={{ color: "var(--warn, #b45309)" }}>Payment due: ₹{Number(myReg.feeInr).toLocaleString("en-IN")}</strong></>}
                      {myReg.paymentStatus === "PAID" && <> &bull; Paid</>}
                      {myReg.paymentStatus === "REFUNDED" && <> &bull; Refunded</>}
                    </div>
                  ) : null}
                  {myReg?.paymentStatus === "PENDING" ? (
                    <button type="button" className="btn btn-sm btn-primary" style={{ marginTop: 6 }} onClick={() => {
                      void runAction(
                        () => apiRequest("/finance/payments/manual-declare", {
                          method: "POST",
                          token,
                          tenantId,
                          body: {
                            payerName: me.user.fullName,
                            paymentMethod: "UPI_MANUAL",
                            amountInr: Number(myReg.feeInr),
                            manualReference: `EVENT-${myReg.qrTicketToken}`,
                          },
                        }),
                        "Payment declaration submitted for finance verification."
                      );
                    }}>Submit Payment Declaration</button>
                  ) : null}
                  {!myReg && ev.status === "PUBLISHED" ? (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(async () => {
                      await apiRequest<{ paymentStatus?: string }>(`/community/events/${ev.id}/register`, { method: "POST", token, tenantId, body: { guestCount: 0 } });
                    }, "Registered for event! Complete payment verification if a fee applies.")}>Register{Number(ev.registrationFeeInr) > 0 ? ` (₹${Number(ev.registrationFeeInr).toLocaleString("en-IN")})` : ""}</button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "notices" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Community Notices</h3>
            {notices.map((n) => (
              <div key={n.id} id={recordId === n.id ? `rec-${n.id}` : undefined} className={recordId === n.id ? "record-hit" : undefined} style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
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
      {tab === "desks" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Reserve Hot Desk</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/workplace/workstations/book", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      workstationId: deskForm.workstationId,
                      startsAt: `${deskForm.date}T09:00:00.000Z`,
                      endsAt: `${deskForm.date}T18:00:00.000Z`,
                    },
                  });
                }, "Hot desk booked!");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <select className="select" value={deskForm.workstationId} onChange={(e) => setDeskForm({ ...deskForm, workstationId: e.target.value })}>
                {workstations.map((w) => (
                  <option key={w.id} value={w.id}>{w.deskCode} {w.hasMonitor ? "(Monitor)" : ""}</option>
                ))}
              </select>
              <input className="input" type="date" value={deskForm.date} onChange={(e) => setDeskForm({ ...deskForm, date: e.target.value })} />
              <button type="submit" className="btn btn-primary" disabled={!deskForm.workstationId}>Book Full-Day Desk</button>
            </form>
            <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: 13 }}>Desk Bookings</strong>
              {deskBookings.map((b) => (
                <div key={b.id} style={{ fontSize: 12, marginTop: 6 }}>
                  {b.workstation.deskCode} &bull; {new Date(b.startsAt).toLocaleDateString("en-IN")} ({b.user.profile?.fullName})
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Book Meeting / Conference Room</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/workplace/meeting-rooms/book", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      meetingRoomId: roomForm.meetingRoomId,
                      title: roomForm.title,
                      startsAt: `${roomForm.date}T${roomForm.startHour}:00.000Z`,
                      endsAt: `${roomForm.date}T${roomForm.endHour}:00.000Z`,
                      attendeeCount: Number(roomForm.attendeeCount),
                    },
                  });
                }, "Meeting room booked!");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <select className="select" value={roomForm.meetingRoomId} onChange={(e) => setRoomForm({ ...roomForm, meetingRoomId: e.target.value })}>
                {meetingRooms.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} (Cap: {m.capacity})</option>
                ))}
              </select>
              <input className="input" placeholder="Meeting Title" required value={roomForm.title} onChange={(e) => setRoomForm({ ...roomForm, title: e.target.value })} />
              <input className="input" type="date" value={roomForm.date} onChange={(e) => setRoomForm({ ...roomForm, date: e.target.value })} />
              <div className="grid-3">
                <input className="input" type="time" value={roomForm.startHour} onChange={(e) => setRoomForm({ ...roomForm, startHour: e.target.value })} />
                <input className="input" type="time" value={roomForm.endHour} onChange={(e) => setRoomForm({ ...roomForm, endHour: e.target.value })} />
                <input className="input" type="number" value={roomForm.attendeeCount} onChange={(e) => setRoomForm({ ...roomForm, attendeeCount: Number(e.target.value) })} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={!roomForm.meetingRoomId}>Reserve Room</button>
            </form>
            <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: 13 }}>Upcoming Meetings</strong>
              {roomBookings.map((rb) => (
                <div key={rb.id} style={{ fontSize: 12, marginTop: 6 }}>
                  <strong>{rb.title}</strong> @ {rb.meetingRoom.name}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "parking-req" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Office Parking Reservation</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/workplace/parking/reserve", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      parkingSpaceId: parkForm.parkingSpaceId,
                      vehicleNumber: parkForm.vehicleNumber,
                      startsAt: `${parkForm.date}T08:00:00.000Z`,
                      endsAt: `${parkForm.date}T20:00:00.000Z`,
                    },
                  });
                }, "Parking slot reserved!");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <select className="select" value={parkForm.parkingSpaceId} onChange={(e) => setParkForm({ ...parkForm, parkingSpaceId: e.target.value })}>
                {parkingSpaces.map((p) => (
                  <option key={p.id} value={p.id}>{p.slotCode} {p.evEnabled ? "(EV)" : ""}</option>
                ))}
              </select>
              <input className="input" placeholder="Vehicle Number" required value={parkForm.vehicleNumber} onChange={(e) => setParkForm({ ...parkForm, vehicleNumber: e.target.value })} />
              <input className="input" type="date" value={parkForm.date} onChange={(e) => setParkForm({ ...parkForm, date: e.target.value })} />
              <button type="submit" className="btn btn-primary" disabled={!parkForm.parkingSpaceId}>Reserve Parking</button>
            </form>
            <div style={{ marginTop: 12 }}>
              {parkingReservations.map((pr) => (
                <div key={pr.id} style={{ fontSize: 12, marginTop: 6 }}>
                  {pr.parkingSpace.slotCode} &bull; {pr.vehicleNumber}
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}><Coffee size={15} /> Pantry, IT &amp; Office Requests</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/workplace/requests", {
                    method: "POST",
                    token,
                    tenantId,
                    body: { propertyId: activePropId, ...reqForm },
                  });
                  setReqForm({ requestType: "PANTRY", title: "", description: "" });
                }, "Office request submitted!");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
            >
              <select className="select" value={reqForm.requestType} onChange={(e) => setReqForm({ ...reqForm, requestType: e.target.value })}>
                <option value="PANTRY">Pantry Refreshments</option>
                <option value="IT_SUPPORT">IT Support</option>
                <option value="OFFICE_EQUIPMENT">Office Equipment</option>
                <option value="HOUSEKEEPING">Desk Housekeeping</option>
              </select>
              <input className="input" placeholder="Request Title" required value={reqForm.title} onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })} />
              <input className="input" placeholder="Details" required value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} />
              <button type="submit" className="btn btn-primary" disabled={!activePropId}>Submit Request</button>
            </form>
            <div style={{ marginTop: 12 }}>
              {workplaceRequests.map((r) => (
                <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginTop: 8 }}>
                  <span><strong>[{r.requestType}]</strong> {r.title}</span>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <span className="badge">{r.status}</span>
                    {isOfficeAdmin && r.status !== "FULFILLED" && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/workplace/requests/${r.id}/status`, { method: "PATCH", token, tenantId, body: { status: "FULFILLED" } }), "Request fulfilled.")}>Fulfill</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "directory" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Office Employee Directory</h3>
          <ResponsiveTable
            rows={directory}
            rowKey={(d) => d.id}
            emptyMessage="No employees in this office yet."
            columns={[
              { key: "name", label: "Name", primary: true, render: (d) => <strong>{d.user.profile?.fullName ?? d.user.email}</strong> },
              { key: "email", label: "Email", render: (d) => d.user.email },
              { key: "unit", label: "Suite / Unit", render: (d) => d.unit.unitNumber },
            ]}
          />
        </div>
        {token && tenantId && (
          <DepartmentsPanel
            token={token}
            tenantId={tenantId}
            propertyId={activePropId || undefined}
            canManage={Boolean(me?.permissions.includes("workplace:spaces:manage") || me?.user.isPlatformUser)}
          />
        )}
        </div>
      )}
    </PortalShell>
  );
}
