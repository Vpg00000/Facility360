"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";
import { useToast } from "./Toast";
import { ResponsiveTable } from "./ui";

function StatusBadge({ status }: { status: string }) {
  return <span className="badge">{status}</span>;
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50,
        padding: 16,
      }}
    >
      <div className="card" style={{ width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function CommunityWorkspace({ activeSection }: { activeSection: string }) {
  const { token, tenantId } = useSession();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const [properties, setProperties] = useState<any[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [calendar, setCalendar] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [amenities, setAmenities] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [lostFound, setLostFound] = useState<any[]>([]);
  const [directory, setDirectory] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [committee, setCommittee] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);

  // Modals
  const [profileModal, setProfileModal] = useState(false);
  const [groupModal, setGroupModal] = useState(false);
  const [meetingModal, setMeetingModal] = useState(false);
  const [minutesModal, setMinutesModal] = useState<any | null>(null);
  const [minutesText, setMinutesText] = useState("");
  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({ propertyId: "", category: "RULES", title: "", storageKey: "", mimeType: "application/pdf" });
  const [lfModal, setLfModal] = useState(false);
  const [alertModal, setAlertModal] = useState(false);
  const [qrInput, setQrInput] = useState("");

  // Forms
  const [profileForm, setProfileForm] = useState({ code: "", name: "", communityType: "RESIDENTIAL_SOCIETY", propertyId: "" });
  const [groupForm, setGroupForm] = useState({ propertyId: "", name: "", category: "SPORTS", description: "" });
  const [meetingForm, setMeetingForm] = useState({
    propertyId: "",
    title: "",
    venue: "Clubhouse Hall",
    scheduledAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
  });
  const [lfForm, setLfForm] = useState({
    propertyId: "",
    reportType: "FOUND",
    category: "KEYS",
    title: "",
    description: "",
    location: "",
  });
  const [alertForm, setAlertForm] = useState({
    propertyId: "",
    alertType: "POWER_OUTAGE",
    severity: "WARNING",
    title: "",
    message: "",
  });

  const loadAll = useCallback(async () => {
    if (!token || !tenantId) return;
    setLoading(true);
    try {
      const [props, dash, profs, cal, grps, mtgs, ams, bks, lfs, dir, alts, comm, docs] = await Promise.all([
        apiRequest<any[]>("/properties", { token, tenantId }).catch(() => []),
        apiRequest<any>("/community/dashboard", { token, tenantId }).catch(() => null),
        apiRequest<any[]>("/community/profiles", { token, tenantId }).catch(() => []),
        apiRequest<{ items: any[] }>("/community/calendar", { token, tenantId }).catch(() => ({ items: [] })),
        apiRequest<any[]>("/community/groups", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/community/meetings", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/amenities", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/amenities/bookings", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/community/lost-found", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/community/directory", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/community/alerts", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/community/committee", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/community/documents", { token, tenantId }).catch(() => []),
      ]);
      setProperties(props);
      setDashboard(dash);
      setProfiles(profs);
      setCalendar(cal?.items ?? []);
      setGroups(grps);
      setMeetings(mtgs);
      setAmenities(ams);
      setBookings(bks);
      setLostFound(lfs);
      setDirectory(dir);
      setAlerts(alts);
      setCommittee(comm);
      setDocuments(docs);
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, msg: string) => {
    try {
      await fn();
      toast.success(msg);
      await loadAll();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Operation failed");
    }
  };

  if (activeSection === "overview") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Active Residents</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.activeResidents ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Households</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.households ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Upcoming Events</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.upcomingEvents ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Active Amenities</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.activeAmenities ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Groups &amp; Clubs</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.groupsCount ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Active Alerts</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{dashboard?.activeAlerts ?? 0}</div>
          </div>
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Community Profiles ({profiles.length})</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => void loadAll()} disabled={loading}>Refresh</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setProfileModal(true)}>+ New Community</button>
            </div>
          </div>
          <ResponsiveTable<any>
            rows={profiles}
            rowKey={(p) => p.id}
            emptyMessage="No community profiles created yet."
            columns={[
              { key: "code", label: "Code", render: (p) => <code>{p.code}</code> },
              { key: "name", label: "Community Name", primary: true, render: (p) => p.name },
              { key: "type", label: "Type", render: (p) => p.communityType },
              { key: "status", label: "Status", render: (p) => <StatusBadge status={p.status} /> },
            ]}
          />
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Integrated Community Calendar ({calendar.length})</h3>
          <ResponsiveTable<any>
            rows={calendar}
            rowKey={(c) => `${c.type}-${c.id}`}
            emptyMessage="No upcoming calendar items."
            columns={[
              { key: "type", label: "Type", render: (c) => <StatusBadge status={c.type} /> },
              { key: "title", label: "Title", primary: true, render: (c) => c.title },
              { key: "loc", label: "Location", render: (c) => c.location },
              { key: "date", label: "Date", render: (c) => new Date(c.startsAt).toLocaleString("en-IN") },
            ]}
          />
        </div>

        {profileModal && (
          <Modal title="Create Community Profile" onClose={() => setProfileModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/community/profiles", {
                    method: "POST",
                    token,
                    tenantId,
                    body: { ...profileForm, propertyId: profileForm.propertyId || undefined },
                  });
                  setProfileModal(false);
                }, "Community profile created");
              }}
            >
              <input className="input" placeholder="Code (e.g. COMM-01)" value={profileForm.code} onChange={(e) => setProfileForm({ ...profileForm, code: e.target.value })} required />
              <input className="input" placeholder="Community Name" value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} required />
              <select className="input" value={profileForm.communityType} onChange={(e) => setProfileForm({ ...profileForm, communityType: e.target.value })}>
                <option value="RESIDENTIAL_SOCIETY">Residential Society</option>
                <option value="GATED_COMMUNITY">Gated Community</option>
                <option value="TOWNSHIP">Township</option>
                <option value="OFFICE_CAMPUS">Office Campus</option>
                <option value="MIXED_USE">Mixed Use</option>
              </select>
              <select className="input" value={profileForm.propertyId} onChange={(e) => setProfileForm({ ...profileForm, propertyId: e.target.value })}>
                <option value="">Optional Linked Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <button type="submit" className="btn btn-primary">Create Community</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  if (activeSection === "groups") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Community Groups &amp; Clubs ({groups.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setGroupModal(true)}>+ New Group</button>
          </div>
          <ResponsiveTable<any>
            rows={groups}
            rowKey={(g) => g.id}
            emptyMessage="No community groups yet."
            columns={[
              { key: "name", label: "Group", primary: true, render: (g) => g.name },
              { key: "cat", label: "Category", render: (g) => g.category },
              { key: "mem", label: "Members", render: (g) => g._count?.members ?? 1 },
              {
                key: "act",
                label: "Action",
                render: (g) => (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/community/groups/${g.id}/join`, { method: "POST", token, tenantId }).then(() => undefined),
                        `Joined ${g.name}`
                      )
                    }
                  >
                    Join Group
                  </button>
                ),
              },
            ]}
          />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Committee Meetings &amp; Minutes ({meetings.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setMeetingModal(true)}>+ Schedule Meeting</button>
          </div>
          <ResponsiveTable<any>
            rows={meetings}
            rowKey={(m) => m.id}
            emptyMessage="No meetings scheduled."
            columns={[
              { key: "title", label: "Title", primary: true, render: (m) => m.title },
              { key: "venue", label: "Venue", render: (m) => m.venue },
              { key: "date", label: "Scheduled", render: (m) => new Date(m.scheduledAt).toLocaleString("en-IN") },
              { key: "st", label: "Status", render: (m) => <StatusBadge status={m.status} /> },
              {
                key: "min",
                label: "Minutes",
                render: (m) => (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setMinutesModal(m);
                      setMinutesText(m.minutesText ?? "");
                    }}
                  >
                    {m.minutesText ? "Edit Minutes" : "Record Minutes"}
                  </button>
                ),
              },
            ]}
          />
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Management Committee ({committee.length})</h3>
          <ResponsiveTable<any>
            rows={committee}
            rowKey={(c) => c.id}
            emptyMessage="No committee positions assigned."
            columns={[
              { key: "pos", label: "Position", primary: true, render: (c) => c.position },
              { key: "uid", label: "Member ID", render: (c) => <code>{c.userId}</code> },
              { key: "date", label: "Appointed", render: (c) => new Date(c.appointedAt).toLocaleDateString("en-IN") },
            ]}
          />
        </div>

        {minutesModal && (
          <Modal title={`Meeting Minutes — ${minutesModal.title}`} onClose={() => setMinutesModal(null)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest(`/community/meetings/${minutesModal.id}/minutes`, {
                    method: "PATCH",
                    token,
                    tenantId,
                    body: { minutesText },
                  });
                  setMinutesModal(null);
                }, "Meeting minutes saved");
              }}
            >
              <textarea className="input" rows={4} placeholder="Minutes & action items..." value={minutesText} onChange={(e) => setMinutesText(e.target.value)} required />
              <button type="submit" className="btn btn-primary">Save Minutes</button>
            </form>
          </Modal>
        )}

        {groupModal && (
          <Modal title="Create Community Group" onClose={() => setGroupModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/community/groups", { method: "POST", token, tenantId, body: groupForm });
                  setGroupModal(false);
                }, "Group created");
              }}
            >
              <select className="input" value={groupForm.propertyId} onChange={(e) => setGroupForm({ ...groupForm, propertyId: e.target.value })} required>
                <option value="">Select Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" placeholder="Group Name" value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} required />
              <input className="input" placeholder="Category (e.g. SPORTS, YOGA)" value={groupForm.category} onChange={(e) => setGroupForm({ ...groupForm, category: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Create Group</button>
            </form>
          </Modal>
        )}

        {meetingModal && (
          <Modal title="Schedule Committee Meeting" onClose={() => setMeetingModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/community/meetings", { method: "POST", token, tenantId, body: meetingForm });
                  setMeetingModal(false);
                }, "Meeting scheduled");
              }}
            >
              <select className="input" value={meetingForm.propertyId} onChange={(e) => setMeetingForm({ ...meetingForm, propertyId: e.target.value })} required>
                <option value="">Select Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" placeholder="Meeting Title" value={meetingForm.title} onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })} required />
              <input className="input" placeholder="Venue" value={meetingForm.venue} onChange={(e) => setMeetingForm({ ...meetingForm, venue: e.target.value })} required />
              <input className="input" type="datetime-local" value={meetingForm.scheduledAt} onChange={(e) => setMeetingForm({ ...meetingForm, scheduledAt: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Schedule</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  if (activeSection === "amenities") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Amenities Operational Control ({amenities.length})</h3>
          <ResponsiveTable<any>
            rows={amenities}
            rowKey={(a) => a.id}
            emptyMessage="No amenities configured."
            columns={[
              { key: "name", label: "Amenity", primary: true, render: (a) => a.name },
              { key: "cat", label: "Category", render: (a) => a.category },
              { key: "status", label: "Status", render: (a) => <StatusBadge status={a.operationalStatus ?? "ACTIVE"} /> },
              {
                key: "act",
                label: "Toggle Maintenance",
                render: (a) => (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/amenities/${a.id}/status`, {
                            method: "PATCH",
                            token,
                            tenantId,
                            body: {
                              operationalStatus: a.operationalStatus === "ACTIVE" ? "UNDER_MAINTENANCE" : "ACTIVE",
                              maintenanceReason: a.operationalStatus === "ACTIVE" ? "Scheduled maintenance" : undefined,
                            },
                          }).then(() => undefined),
                        `Updated ${a.name} status`
                      )
                    }
                  >
                    {a.operationalStatus === "ACTIVE" ? "Set Maintenance" : "Restore Active"}
                  </button>
                ),
              },
            ]}
          />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>Amenity Bookings &amp; QR Check-In ({bookings.length})</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <input className="input" placeholder="Scan / Enter Booking QR Token" value={qrInput} onChange={(e) => setQrInput(e.target.value)} />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!qrInput.trim()}
                onClick={() =>
                  void runAction(
                    async () => {
                      await apiRequest(`/amenities/bookings/check-in/${encodeURIComponent(qrInput.trim())}`, {
                        method: "POST",
                        token,
                        tenantId,
                      });
                      setQrInput("");
                    },
                    "Booking checked in"
                  )
                }
              >
                Check In QR
              </button>
            </div>
          </div>
          <ResponsiveTable<any>
            rows={bookings}
            rowKey={(b) => b.id}
            emptyMessage="No amenity bookings."
            columns={[
              { key: "am", label: "Amenity", primary: true, render: (b) => b.amenity?.name ?? "—" },
              { key: "qr", label: "QR Token", render: (b) => <code>{b.qrToken}</code> },
              { key: "st", label: "Status", render: (b) => <StatusBadge status={b.status} /> },
              {
                key: "act",
                label: "Approve",
                render: (b) =>
                  b.status === "PENDING_APPROVAL" ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/amenities/bookings/${b.id}/approve`, { method: "POST", token, tenantId }).then(() => undefined),
                          "Booking approved"
                        )
                      }
                    >
                      Approve
                    </button>
                  ) : null,
              },
            ]}
          />
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Emergency &amp; Community Alerts ({alerts.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setAlertModal(true)}>+ Issue Alert</button>
        </div>
        <ResponsiveTable<any>
          rows={alerts}
          rowKey={(a) => a.id}
          emptyMessage="No community alerts."
          columns={[
            { key: "sev", label: "Severity", render: (a) => <StatusBadge status={a.severity} /> },
            { key: "title", label: "Title", primary: true, render: (a) => a.title },
            { key: "msg", label: "Message", render: (a) => a.message },
            {
              key: "act",
              label: "Action",
              render: (a) =>
                a.isActive ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/community/alerts/${a.id}/resolve`, { method: "POST", token, tenantId }).then(() => undefined),
                        "Alert resolved"
                      )
                    }
                  >
                    Resolve
                  </button>
                ) : (
                  <StatusBadge status="RESOLVED" />
                ),
            },
          ]}
        />
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Lost &amp; Found ({lostFound.length}) · Resident Directory ({directory.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setLfModal(true)}>+ Report Item</button>
        </div>
        <ResponsiveTable<any>
          rows={lostFound}
          rowKey={(l) => l.id}
          emptyMessage="No lost & found reports."
          columns={[
            { key: "type", label: "Type", render: (l) => <StatusBadge status={l.reportType} /> },
            { key: "title", label: "Item", primary: true, render: (l) => l.title },
            { key: "loc", label: "Location", render: (l) => l.location },
            { key: "st", label: "Status", render: (l) => <StatusBadge status={l.status} /> },
            {
              key: "act",
              label: "Action",
              render: (l) =>
                l.status === "OPEN" ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/community/lost-found/${l.id}/claim`, { method: "POST", token, tenantId }).then(() => undefined),
                        "Item claimed"
                      )
                    }
                  >
                    Claim
                  </button>
                ) : null,
            },
          ]}
        />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Privacy-Controlled Resident Directory ({directory.length})</h3>
        <ResponsiveTable<any>
          rows={directory}
          rowKey={(d) => d.id}
          emptyMessage="No active residents in directory."
          columns={[
            { key: "name", label: "Resident", primary: true, render: (d) => d.fullName },
            { key: "unit", label: "Unit", render: (d) => d.unitNumber },
            { key: "cat", label: "Occupancy", render: (d) => d.occupancyCategory },
          ]}
        />
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Community Document Library ({documents.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDocModal(true)}>+ Add Document</button>
        </div>
        <ResponsiveTable<any>
          rows={documents}
          rowKey={(d) => d.id}
          emptyMessage="No community documents uploaded."
          columns={[
            { key: "cat", label: "Category", render: (d) => d.category },
            { key: "title", label: "Title", primary: true, render: (d) => d.title },
            { key: "vis", label: "Visibility", render: (d) => <StatusBadge status={d.visibility} /> },
          ]}
        />
      </div>

      {docModal && (
        <Modal title="Add Community Document" onClose={() => setDocModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/community/documents", { method: "POST", token, tenantId, body: docForm });
                setDocModal(false);
              }, "Document added");
            }}
          >
            <select className="input" value={docForm.propertyId} onChange={(e) => setDocForm({ ...docForm, propertyId: e.target.value })} required>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className="input" placeholder="Title" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} required />
            <input className="input" placeholder="Category (RULES, HANDBOOK, MINUTES)" value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })} required />
            <input className="input" placeholder="Storage Key / Path" value={docForm.storageKey} onChange={(e) => setDocForm({ ...docForm, storageKey: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Save Document</button>
          </form>
        </Modal>
      )}

      {alertModal && (
        <Modal title="Issue Community Alert" onClose={() => setAlertModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/community/alerts", { method: "POST", token, tenantId, body: alertForm });
                setAlertModal(false);
              }, "Alert issued");
            }}
          >
            <select className="input" value={alertForm.propertyId} onChange={(e) => setAlertForm({ ...alertForm, propertyId: e.target.value })} required>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className="input" placeholder="Alert Title" value={alertForm.title} onChange={(e) => setAlertForm({ ...alertForm, title: e.target.value })} required />
            <input className="input" placeholder="Message" value={alertForm.message} onChange={(e) => setAlertForm({ ...alertForm, message: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Publish Alert</button>
          </form>
        </Modal>
      )}

      {lfModal && (
        <Modal title="Report Lost / Found Item" onClose={() => setLfModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/community/lost-found", { method: "POST", token, tenantId, body: lfForm });
                setLfModal(false);
              }, "Lost & Found item reported");
            }}
          >
            <select className="input" value={lfForm.propertyId} onChange={(e) => setLfForm({ ...lfForm, propertyId: e.target.value })} required>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="input" value={lfForm.reportType} onChange={(e) => setLfForm({ ...lfForm, reportType: e.target.value })}>
              <option value="FOUND">Found</option>
              <option value="LOST">Lost</option>
            </select>
            <input className="input" placeholder="Item Title" value={lfForm.title} onChange={(e) => setLfForm({ ...lfForm, title: e.target.value })} required />
            <input className="input" placeholder="Location" value={lfForm.location} onChange={(e) => setLfForm({ ...lfForm, location: e.target.value })} required />
            <input className="input" placeholder="Description" value={lfForm.description} onChange={(e) => setLfForm({ ...lfForm, description: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Submit Report</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
