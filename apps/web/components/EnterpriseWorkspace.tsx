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

export function EnterpriseWorkspace({ activeSection }: { activeSection: string }) {
  const { token, tenantId } = useSession();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const [properties, setProperties] = useState<any[]>([]);
  const [controlRoom, setControlRoom] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [envReadings, setEnvReadings] = useState<any[]>([]);
  const [permits, setPermits] = useState<any[]>([]);
  const [docks, setDocks] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [selectedContractId, setSelectedContractId] = useState("");
  const [contractScopes, setContractScopes] = useState<any[]>([]);
  const [scopeModal, setScopeModal] = useState(false);
  const [scopeForm, setScopeForm] = useState({ serviceCategory: "HVAC", slaTargetMins: 240, responsibleTeam: "Engineering", chargeTreatment: "CONTRACTED" });

  // Modals
  const [siteModal, setSiteModal] = useState(false);
  const [reqModal, setReqModal] = useState(false);
  const [roomModal, setRoomModal] = useState(false);
  const [envModal, setEnvModal] = useState(false);
  const [permitModal, setPermitModal] = useState(false);
  const [dockModal, setDockModal] = useState(false);

  // Forms
  const [siteForm, setSiteForm] = useState({ siteCode: "", name: "", region: "NORTH", propertyId: "", industryType: "CORPORATE_OFFICE" });
  const [reqForm, setReqForm] = useState({ propertyId: "", serviceCategory: "HVAC", priority: "MEDIUM", description: "" });
  const [roomForm, setRoomForm] = useState({ propertyId: "", roomNumber: "", operationalStatus: "VACANT_CLEAN", maintenanceHold: false });
  const [envForm, setEnvForm] = useState({ propertyId: "", areaLabel: "OT / Cold Room", parameterType: "TEMPERATURE", value: 20, unit: "C", minThreshold: 18, maxThreshold: 24 });
  const [permitForm, setPermitForm] = useState({
    propertyId: "",
    permitType: "ELECTRICAL",
    location: "",
    workDescription: "",
    validFrom: new Date().toISOString().slice(0, 16),
    validUntil: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16),
  });
  const [dockForm, setDockForm] = useState({
    propertyId: "",
    dockCode: "DOCK-01",
    vehicleRef: "",
    purpose: "Inbound unloading",
    startsAt: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
    endsAt: new Date(Date.now() + 2 * 3600000).toISOString().slice(0, 16),
  });

  const loadAll = useCallback(async () => {
    if (!token || !tenantId) return;
    setLoading(true);
    try {
      const [props, cr, tpls, stList, reqList, rmList, envList, ptwList, dkList, ctrList] = await Promise.all([
        apiRequest<any[]>("/properties", { token, tenantId }).catch(() => []),
        apiRequest<any>("/enterprise/control-room", { token, tenantId }).catch(() => null),
        apiRequest<any[]>("/enterprise/templates", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/enterprise/sites", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/enterprise/service-requests", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/enterprise/hospitality/rooms", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/enterprise/environmental-readings", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/enterprise/permits", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/enterprise/warehouse/docks", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/procurement/contracts", { token, tenantId }).catch(() => []),
      ]);
      setProperties(props);
      setControlRoom(cr);
      setTemplates(tpls);
      setSites(stList);
      setRequests(reqList);
      setRooms(rmList);
      setEnvReadings(envList);
      setPermits(ptwList);
      setDocks(dkList);
      setContracts(ctrList);
      const cid = selectedContractId || ctrList[0]?.id || "";
      if (cid) {
        setSelectedContractId(cid);
        const sc = await apiRequest<any[]>(`/enterprise/contracts/${cid}/scopes`, { token, tenantId }).catch(() => []);
        setContractScopes(sc);
      }
      setDocks(dkList);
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

  if (activeSection === "control-room") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Active Sites</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{controlRoom?.activeSites ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Active Contracts</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{controlRoom?.activeContracts ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Open Work Orders</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{controlRoom?.openWorkOrders ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Active Permits</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{controlRoom?.activePermits ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Environmental Alerts</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{controlRoom?.envAlerts ?? 0}</div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Rooms on Maint. Hold</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{controlRoom?.roomsOnHold ?? 0}</div>
          </div>
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>Multi-Site Regional Operations ({sites.length})</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => void loadAll()} disabled={loading}>Refresh</button>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setSiteModal(true)}>+ Add Site</button>
            </div>
          </div>
          <ResponsiveTable<any>
            rows={sites}
            rowKey={(s) => s.id}
            emptyMessage="No enterprise site profiles configured."
            columns={[
              { key: "code", label: "Site Code", render: (s) => <code>{s.siteCode}</code> },
              { key: "name", label: "Site", primary: true, render: (s) => s.name },
              { key: "reg", label: "Region", render: (s) => s.region },
              { key: "ind", label: "Industry", render: (s) => s.industryType },
              { key: "st", label: "Status", render: (s) => <StatusBadge status={s.status} /> },
            ]}
          />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Industry Templates ({templates.length})</h3>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() =>
                void runAction(
                  () => apiRequest("/enterprise/templates/seed-defaults", { method: "POST", token, tenantId }).then(() => undefined),
                  "Default industry templates seeded"
                )
              }
            >
              Seed Industry Templates
            </button>
          </div>
          <ResponsiveTable<any>
            rows={templates}
            rowKey={(t) => t.id}
            emptyMessage="No industry templates seeded yet."
            columns={[
              { key: "code", label: "Code", render: (t) => <code>{t.code}</code> },
              { key: "name", label: "Template", primary: true, render: (t) => t.name },
              { key: "ind", label: "Industry", render: (t) => t.industryType },
              { key: "ver", label: "Version", render: (t) => `v${t.version}` },
            ]}
          />
        </div>

        {siteModal && (
          <Modal title="Add Enterprise Site Profile" onClose={() => setSiteModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/enterprise/sites", { method: "POST", token, tenantId, body: siteForm });
                  setSiteModal(false);
                }, "Site profile created");
              }}
            >
              <select className="input" value={siteForm.propertyId} onChange={(e) => setSiteForm({ ...siteForm, propertyId: e.target.value })} required>
                <option value="">Select Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" placeholder="Site Code (e.g. SITE-BLR-01)" value={siteForm.siteCode} onChange={(e) => setSiteForm({ ...siteForm, siteCode: e.target.value })} required />
              <input className="input" placeholder="Site Name" value={siteForm.name} onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })} required />
              <input className="input" placeholder="Region (NORTH, SOUTH, WEST)" value={siteForm.region} onChange={(e) => setSiteForm({ ...siteForm, region: e.target.value })} required />
              <select className="input" value={siteForm.industryType} onChange={(e) => setSiteForm({ ...siteForm, industryType: e.target.value })}>
                <option value="CORPORATE_OFFICE">Corporate Office</option>
                <option value="HOTEL">Hotel</option>
                <option value="HOSPITAL">Healthcare Facility</option>
                <option value="UNIVERSITY">Education Campus</option>
                <option value="FACTORY">Industrial Factory</option>
                <option value="WAREHOUSE">Warehouse</option>
              </select>
              <button type="submit" className="btn btn-primary">Save Site</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  if (activeSection === "services") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>Contract Service Matrix ({contractScopes.length})</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <select
                className="input"
                value={selectedContractId}
                onChange={async (e) => {
                  const cid = e.target.value;
                  setSelectedContractId(cid);
                  if (cid && token && tenantId) {
                    const sc = await apiRequest<any[]>(`/enterprise/contracts/${cid}/scopes`, { token, tenantId }).catch(() => []);
                    setContractScopes(sc);
                  }
                }}
              >
                <option value="">Select Service Contract</option>
                {contracts.map((c) => <option key={c.id} value={c.id}>{c.contractNumber} — {c.title}</option>)}
              </select>
              <button type="button" className="btn btn-primary btn-sm" disabled={!selectedContractId} onClick={() => setScopeModal(true)}>
                + Add Scope
              </button>
            </div>
          </div>
          <ResponsiveTable<any>
            rows={contractScopes}
            rowKey={(s) => s.id}
            emptyMessage="No service scopes configured for this contract."
            columns={[
              { key: "cat", label: "Service", primary: true, render: (s) => s.serviceCategory },
              { key: "team", label: "Team", render: (s) => s.responsibleTeam },
              { key: "sla", label: "SLA (mins)", render: (s) => s.slaTargetMins },
              { key: "chg", label: "Charge Treatment", render: (s) => <StatusBadge status={s.chargeTreatment} /> },
            ]}
          />
        </div>

        <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>IFM Service Delivery Requests ({requests.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setReqModal(true)}>+ New Service Request</button>
        </div>
        <ResponsiveTable<any>
          rows={requests}
          rowKey={(r) => r.id}
          emptyMessage="No facility service requests logged."
          columns={[
            { key: "num", label: "Request #", render: (r) => <code>{r.requestNumber}</code> },
            { key: "cat", label: "Category", render: (r) => r.serviceCategory },
            { key: "desc", label: "Description", primary: true, render: (r) => r.description },
            { key: "chg", label: "Billing", render: (r) => <StatusBadge status={r.chargeTreatment} /> },
            { key: "st", label: "Status", render: (r) => <StatusBadge status={r.status} /> },
            {
              key: "act",
              label: "Customer Approval",
              render: (r) =>
                r.customerApprovalStatus === "PENDING_CUSTOMER" ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/enterprise/service-requests/${r.id}/approve-additional`, { method: "POST", token, tenantId, body: { approved: true } }).then(() => undefined),
                        `Approved ${r.requestNumber}`
                      )
                    }
                  >
                    Approve Additional
                  </button>
                ) : null,
            },
          ]}
        />

        {reqModal && (
          <Modal title="New IFM Service Request" onClose={() => setReqModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/enterprise/service-requests", { method: "POST", token, tenantId, body: reqForm });
                  setReqModal(false);
                }, "Service request created");
              }}
            >
              <select className="input" value={reqForm.propertyId} onChange={(e) => setReqForm({ ...reqForm, propertyId: e.target.value })} required>
                <option value="">Select Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select className="input" value={reqForm.serviceCategory} onChange={(e) => setReqForm({ ...reqForm, serviceCategory: e.target.value })}>
                <option value="HVAC">HVAC</option>
                <option value="HOUSEKEEPING">Housekeeping</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="SECURITY">Security</option>
              </select>
              <input className="input" placeholder="Description" value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} required />
              <button type="submit" className="btn btn-primary">Submit Request</button>
            </form>
          </Modal>
        )}

        {scopeModal && (
          <Modal title="Add Contract Service Scope" onClose={() => setScopeModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest(`/enterprise/contracts/${selectedContractId}/scopes`, {
                    method: "POST",
                    token,
                    tenantId,
                    body: { ...scopeForm, slaTargetMins: Number(scopeForm.slaTargetMins) },
                  });
                  setScopeModal(false);
                }, "Contract service scope added");
              }}
            >
              <select className="input" value={scopeForm.serviceCategory} onChange={(e) => setScopeForm({ ...scopeForm, serviceCategory: e.target.value })}>
                <option value="HVAC">HVAC</option>
                <option value="HOUSEKEEPING">Housekeeping</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="SECURITY">Security</option>
                <option value="LANDSCAPING">Landscaping</option>
              </select>
              <input className="input" placeholder="Responsible Team" value={scopeForm.responsibleTeam} onChange={(e) => setScopeForm({ ...scopeForm, responsibleTeam: e.target.value })} required />
              <input className="input" type="number" min={15} placeholder="SLA Target (mins)" value={scopeForm.slaTargetMins} onChange={(e) => setScopeForm({ ...scopeForm, slaTargetMins: Number(e.target.value) })} required />
              <select className="input" value={scopeForm.chargeTreatment} onChange={(e) => setScopeForm({ ...scopeForm, chargeTreatment: e.target.value })}>
                <option value="CONTRACTED">CONTRACTED</option>
                <option value="ADDITIONAL_CHARGEABLE">ADDITIONAL_CHARGEABLE</option>
                <option value="EXCLUDED">EXCLUDED</option>
              </select>
              <button type="submit" className="btn btn-primary">Save Scope</button>
            </form>
          </Modal>
        )}
      </div>
      </div>
    );
  }

  if (activeSection === "hospitality") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Hospitality Room Readiness ({rooms.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setRoomModal(true)}>+ Update Room Status</button>
          </div>
          <ResponsiveTable<any>
            rows={rooms}
            rowKey={(r) => r.id}
            emptyMessage="No hospitality room records yet."
            columns={[
              { key: "room", label: "Room #", primary: true, render: (r) => r.roomNumber },
              { key: "st", label: "Operational Status", render: (r) => <StatusBadge status={r.operationalStatus} /> },
              { key: "hold", label: "Maint. Hold", render: (r) => (r.maintenanceHold ? "YES" : "NO") },
            ]}
          />
        </div>

        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Healthcare &amp; Cold-Storage Environmental Logs ({envReadings.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setEnvModal(true)}>+ Record Reading</button>
          </div>
          <ResponsiveTable<any>
            rows={envReadings}
            rowKey={(e) => e.id}
            emptyMessage="No environmental readings recorded."
            columns={[
              { key: "area", label: "Area", primary: true, render: (e) => e.areaLabel },
              { key: "param", label: "Parameter", render: (e) => e.parameterType },
              { key: "val", label: "Value", render: (e) => `${e.value} ${e.unit}` },
              { key: "alert", label: "Alert", render: (e) => <StatusBadge status={e.isAlert ? "ALERT" : "NORMAL"} /> },
            ]}
          />
        </div>

        {roomModal && (
          <Modal title="Update Room Readiness" onClose={() => setRoomModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/enterprise/hospitality/rooms", { method: "POST", token, tenantId, body: roomForm });
                  setRoomModal(false);
                }, "Room status updated");
              }}
            >
              <select className="input" value={roomForm.propertyId} onChange={(e) => setRoomForm({ ...roomForm, propertyId: e.target.value })} required>
                <option value="">Select Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" placeholder="Room Number (e.g. 101)" value={roomForm.roomNumber} onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })} required />
              <select className="input" value={roomForm.operationalStatus} onChange={(e) => setRoomForm({ ...roomForm, operationalStatus: e.target.value })}>
                <option value="VACANT_CLEAN">VACANT_CLEAN</option>
                <option value="VACANT_DIRTY">VACANT_DIRTY</option>
                <option value="CLEANING_IN_PROGRESS">CLEANING_IN_PROGRESS</option>
                <option value="READY_FOR_USE">READY_FOR_USE</option>
                <option value="MAINTENANCE_HOLD">MAINTENANCE_HOLD</option>
              </select>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                <input type="checkbox" checked={roomForm.maintenanceHold} onChange={(e) => setRoomForm({ ...roomForm, maintenanceHold: e.target.checked })} />
                Active Maintenance Hold
              </label>
              <button type="submit" className="btn btn-primary">Save Room Status</button>
            </form>
          </Modal>
        )}

        {envModal && (
          <Modal title="Record Environmental Reading" onClose={() => setEnvModal(false)}>
            <form
              style={{ display: "grid", gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/enterprise/environmental-readings", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      ...envForm,
                      value: Number(envForm.value),
                      minThreshold: Number(envForm.minThreshold),
                      maxThreshold: Number(envForm.maxThreshold),
                    },
                  });
                  setEnvModal(false);
                }, "Environmental reading logged");
              }}
            >
              <select className="input" value={envForm.propertyId} onChange={(e) => setEnvForm({ ...envForm, propertyId: e.target.value })} required>
                <option value="">Select Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" placeholder="Area Label" value={envForm.areaLabel} onChange={(e) => setEnvForm({ ...envForm, areaLabel: e.target.value })} required />
              <input className="input" type="number" step="0.1" placeholder="Value" value={envForm.value} onChange={(e) => setEnvForm({ ...envForm, value: Number(e.target.value) })} required />
              <button type="submit" className="btn btn-primary">Record Reading</button>
            </form>
          </Modal>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Industrial Permit-to-Work ({permits.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setPermitModal(true)}>+ Request Permit</button>
        </div>
        <ResponsiveTable<any>
          rows={permits}
          rowKey={(p) => p.id}
          emptyMessage="No work permits requested."
          columns={[
            { key: "num", label: "Permit #", render: (p) => <code>{p.permitNumber}</code> },
            { key: "type", label: "Type", render: (p) => p.permitType },
            { key: "loc", label: "Location", primary: true, render: (p) => p.location },
            { key: "st", label: "Status", render: (p) => <StatusBadge status={p.status} /> },
            {
              key: "act",
              label: "Actions",
              render: (p) => (
                <div style={{ display: "flex", gap: 6 }}>
                  {p.status === "REQUESTED" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/enterprise/permits/${p.id}/transition`, { method: "POST", token, tenantId, body: { action: "APPROVE" } }).then(() => undefined),
                          `Approved ${p.permitNumber}`
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                  {p.status === "APPROVED" && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/enterprise/permits/${p.id}/transition`, { method: "POST", token, tenantId, body: { action: "ACTIVATE" } }).then(() => undefined),
                          `Activated ${p.permitNumber}`
                        )
                      }
                    >
                      Activate
                    </button>
                  )}
                  {p.status === "ACTIVE" && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/enterprise/permits/${p.id}/transition`, { method: "POST", token, tenantId, body: { action: "CLOSE" } }).then(() => undefined),
                          `Closed ${p.permitNumber}`
                        )
                      }
                    >
                      Close
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Warehouse Dock Schedules ({docks.length})</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setDockModal(true)}>+ Schedule Dock</button>
        </div>
        <ResponsiveTable<any>
          rows={docks}
          rowKey={(d) => d.id}
          emptyMessage="No dock schedules yet."
          columns={[
            { key: "dock", label: "Dock", primary: true, render: (d) => d.dockCode },
            { key: "veh", label: "Vehicle", render: (d) => d.vehicleRef ?? "—" },
            { key: "purp", label: "Purpose", render: (d) => d.purpose },
            { key: "st", label: "Status", render: (d) => <StatusBadge status={d.status} /> },
          ]}
        />
      </div>

      {permitModal && (
        <Modal title="Request Work Permit" onClose={() => setPermitModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/enterprise/permits", { method: "POST", token, tenantId, body: permitForm });
                setPermitModal(false);
              }, "Work permit requested");
            }}
          >
            <select className="input" value={permitForm.propertyId} onChange={(e) => setPermitForm({ ...permitForm, propertyId: e.target.value })} required>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select className="input" value={permitForm.permitType} onChange={(e) => setPermitForm({ ...permitForm, permitType: e.target.value })}>
              <option value="ELECTRICAL">Electrical Work</option>
              <option value="HOT_WORK">Hot Work</option>
              <option value="HEIGHT">Work at Height</option>
              <option value="CONFINED_SPACE">Confined Space</option>
              <option value="ISOLATION">Equipment Isolation</option>
            </select>
            <input className="input" placeholder="Location" value={permitForm.location} onChange={(e) => setPermitForm({ ...permitForm, location: e.target.value })} required />
            <input className="input" placeholder="Work Description" value={permitForm.workDescription} onChange={(e) => setPermitForm({ ...permitForm, workDescription: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Submit Permit Request</button>
          </form>
        </Modal>
      )}

      {dockModal && (
        <Modal title="Schedule Warehouse Dock" onClose={() => setDockModal(false)}>
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest("/enterprise/warehouse/docks", { method: "POST", token, tenantId, body: dockForm });
                setDockModal(false);
              }, "Dock scheduled");
            }}
          >
            <select className="input" value={dockForm.propertyId} onChange={(e) => setDockForm({ ...dockForm, propertyId: e.target.value })} required>
              <option value="">Select Property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input className="input" placeholder="Dock Code" value={dockForm.dockCode} onChange={(e) => setDockForm({ ...dockForm, dockCode: e.target.value })} required />
            <input className="input" placeholder="Vehicle Ref" value={dockForm.vehicleRef} onChange={(e) => setDockForm({ ...dockForm, vehicleRef: e.target.value })} />
            <input className="input" placeholder="Purpose" value={dockForm.purpose} onChange={(e) => setDockForm({ ...dockForm, purpose: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Schedule Dock</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
