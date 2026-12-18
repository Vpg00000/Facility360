"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { ResponsiveTable } from "./ui";

interface PersonRow {
  id: string;
  fullName: string;
  primaryEmail?: string | null;
  primaryPhone?: string | null;
  status: string;
}

interface DuplicateCluster {
  matchKey: string;
  candidates: PersonRow[];
}

interface OwnershipRow {
  id: string;
  ownershipType: string;
  sharePercentage: string | number;
  isCurrent: boolean;
  startDate: string;
  person?: { id: string; fullName: string } | null;
  unit?: { id: string; unitNumber: string } | null;
  property?: { id: string; name: string } | null;
}

interface TenancyRow {
  id: string;
  tenancyType: string;
  status: string;
  startDate: string;
  endDate?: string | null;
  rentAmount?: string | number | null;
  unit?: { id: string; unitNumber: string } | null;
  property?: { id: string; name: string } | null;
}

interface HouseholdRow {
  id: string;
  name?: string | null;
  status: string;
  unit?: { id: string; unitNumber: string } | null;
  members?: Array<{ id: string; personId: string; relationship: string; person?: { fullName: string } }>;
}

interface OccupancyRow {
  id: string;
  occupancyCategory: string;
  status: string;
  isPrimaryOccupant: boolean;
  person?: { id: string; fullName: string } | null;
  unit?: { id: string; unitNumber: string } | null;
}

interface MoveRequestRow {
  id: string;
  requestType: string;
  status: string;
  scheduledDate?: string | null;
  person?: { fullName: string } | null;
  unit?: { unitNumber: string } | null;
}

export function OccupancyLifecycleWorkspace({
  token,
  tenantId,
  propertyId,
  units,
}: {
  token: string;
  tenantId: string;
  propertyId?: string;
  units?: Array<{ id: string; unitNumber: string }>;
}) {
  const [subTab, setSubTab] = useState<"people" | "ownership" | "tenancy" | "household" | "occupancy">("people");
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCluster[]>([]);
  const [ownerships, setOwnerships] = useState<OwnershipRow[]>([]);
  const [tenancies, setTenancies] = useState<TenancyRow[]>([]);
  const [households, setHouseholds] = useState<HouseholdRow[]>([]);
  const [occupancies, setOccupancies] = useState<OccupancyRow[]>([]);
  const [moveRequests, setMoveRequests] = useState<MoveRequestRow[]>([]);

  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [personForm, setPersonForm] = useState({ fullName: "", primaryEmail: "", primaryPhone: "" });
  const [ownerForm, setOwnerForm] = useState({ personId: "", unitId: "", ownershipType: "SOLE", sharePercentage: "100" });
  const [tenancyForm, setTenancyForm] = useState({ unitId: "", personId: "", tenancyType: "RESIDENTIAL", startDate: "", endDate: "", rentAmount: "" });
  const [householdForm, setHouseholdForm] = useState({ unitId: "", name: "" });
  const [memberForm, setMemberForm] = useState({ householdId: "", personId: "", relationship: "SPOUSE", memberType: "ADULT" });
  const [occForm, setOccForm] = useState({ personId: "", unitId: "", occupancyCategory: "TENANT_OCCUPANT", isPrimaryOccupant: true });
  const [moveForm, setMoveForm] = useState({ personId: "", unitId: "", requestType: "MOVE_IN", scheduledDate: "" });

  const loadAll = useCallback(async () => {
    if (!token || !tenantId) return;
    try {
      const pq = propertyId ? `?propertyId=${propertyId}` : "";
      const [pRes, dRes, oRes, tRes, hRes, occRes, mRes] = await Promise.all([
        apiRequest<PersonRow[]>(`/occupancy/people${search ? `?search=${encodeURIComponent(search)}` : ""}`, { token, tenantId }).catch(() => []),
        apiRequest<DuplicateCluster[]>("/occupancy/people/duplicates", { token, tenantId }).catch(() => []),
        apiRequest<OwnershipRow[]>(`/occupancy/ownerships${pq}`, { token, tenantId }).catch(() => []),
        apiRequest<TenancyRow[]>(`/occupancy/tenancies${pq}`, { token, tenantId }).catch(() => []),
        apiRequest<HouseholdRow[]>(`/occupancy/households${pq}`, { token, tenantId }).catch(() => []),
        apiRequest<OccupancyRow[]>(`/occupancy${pq}`, { token, tenantId }).catch(() => []),
        apiRequest<MoveRequestRow[]>(`/occupancy/move-requests${pq}`, { token, tenantId }).catch(() => []),
      ]);
      setPeople(pRes);
      setDuplicates(dRes);
      setOwnerships(oRes);
      setTenancies(tRes);
      setHouseholds(hRes);
      setOccupancies(occRes);
      setMoveRequests(mRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load occupancy lifecycle data");
    }
  }, [token, tenantId, propertyId, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<unknown>, msg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="notice-box">{notice}</div>}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(
          [
            ["people", `People (${people.length})`],
            ["ownership", `Ownerships (${ownerships.length})`],
            ["tenancy", `Tenancies (${tenancies.length})`],
            ["household", `Households (${households.length})`],
            ["occupancy", `Occupancies & Moves (${occupancies.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`btn btn-sm ${subTab === id ? "btn-primary" : ""}`}
            onClick={() => setSubTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === "people" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Create Person Record</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/occupancy/people", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        fullName: personForm.fullName,
                        contacts: [
                          ...(personForm.primaryEmail ? [{ contactType: "PRIMARY_EMAIL", value: personForm.primaryEmail, isPrimary: true }] : []),
                          ...(personForm.primaryPhone ? [{ contactType: "PRIMARY_PHONE", value: personForm.primaryPhone, isPrimary: true }] : []),
                        ],
                      },
                    });
                    setPersonForm({ fullName: "", primaryEmail: "", primaryPhone: "" });
                  }, "Person record created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Full Legal Name" required value={personForm.fullName} onChange={(e) => setPersonForm({ ...personForm, fullName: e.target.value })} />
                <input className="input" placeholder="Primary Email" value={personForm.primaryEmail} onChange={(e) => setPersonForm({ ...personForm, primaryEmail: e.target.value })} />
                <input className="input" placeholder="Primary Phone" value={personForm.primaryPhone} onChange={(e) => setPersonForm({ ...personForm, primaryPhone: e.target.value })} />
                <button type="submit" className="btn btn-sm btn-primary">Save Person</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Duplicate Candidates ({duplicates.length})</h3>
              {duplicates.length === 0 ? (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No duplicate person records detected.</p>
              ) : (
                duplicates.map((cl) => (
                  <div key={cl.matchKey} style={{ padding: "8px 0", borderTop: "1px solid var(--border)", fontSize: 13 }}>
                    <div><strong>{cl.matchKey}</strong></div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                      <span>{cl.candidates.map((c) => c.fullName).join(" vs ")}</span>
                      {cl.candidates.length >= 2 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            void runAction(
                              () =>
                                apiRequest("/occupancy/people/merge", {
                                  method: "POST",
                                  token,
                                  tenantId,
                                  body: {
                                    sourcePersonId: cl.candidates[1].id,
                                    targetPersonId: cl.candidates[0].id,
                                  },
                                }),
                              `Merged ${cl.candidates[1].fullName} into ${cl.candidates[0].fullName}.`
                            )
                          }
                        >
                          Merge into First
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>People Directory</h3>
              <input className="input" style={{ maxWidth: 240 }} placeholder="Search people..." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <ResponsiveTable
              rows={people}
              rowKey={(p) => p.id}
              emptyMessage="No people records found."
              columns={[
                { key: "name", label: "Name", primary: true, render: (p) => <strong>{p.fullName}</strong> },
                { key: "email", label: "Email", render: (p) => p.primaryEmail ?? "—" },
                { key: "phone", label: "Phone", render: (p) => p.primaryPhone ?? "—" },
                { key: "status", label: "Status", render: (p) => <span className="badge badge-trial">{p.status}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "ownership" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Record Property / Unit Ownership</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest("/occupancy/ownerships", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId: propertyId || undefined,
                      unitId: ownerForm.unitId || undefined,
                      personId: ownerForm.personId,
                      ownershipType: ownerForm.ownershipType,
                      sharePercentage: Number(ownerForm.sharePercentage),
                      startDate: new Date().toISOString(),
                    },
                  });
                  setOwnerForm({ personId: "", unitId: "", ownershipType: "SOLE", sharePercentage: "100" });
                }, "Ownership recorded.");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
            >
              <div className="grid-split">
                <select className="select" required value={ownerForm.personId} onChange={(e) => setOwnerForm({ ...ownerForm, personId: e.target.value })}>
                  <option value="">-- Select Owner (Person) --</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                </select>
                <select className="select" value={ownerForm.unitId} onChange={(e) => setOwnerForm({ ...ownerForm, unitId: e.target.value })}>
                  <option value="">-- Select Unit (optional) --</option>
                  {(units ?? []).map((u) => <option key={u.id} value={u.id}>{u.unitNumber}</option>)}
                </select>
              </div>
              <div className="grid-split">
                <select className="select" value={ownerForm.ownershipType} onChange={(e) => setOwnerForm({ ...ownerForm, ownershipType: e.target.value })}>
                  <option value="SOLE">Sole Owner</option>
                  <option value="JOINT_TENANTS">Joint Tenants</option>
                  <option value="TENANTS_IN_COMMON">Tenants in Common</option>
                  <option value="COMPANY">Company</option>
                </select>
                <input className="input" type="number" min="1" max="100" placeholder="Share %" value={ownerForm.sharePercentage} onChange={(e) => setOwnerForm({ ...ownerForm, sharePercentage: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-sm btn-primary">Save Ownership</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Ownership Registry</h3>
            <ResponsiveTable
              rows={ownerships}
              rowKey={(o) => o.id}
              emptyMessage="No ownership records found."
              columns={[
                { key: "owner", label: "Owner", primary: true, render: (o) => <strong>{o.person?.fullName ?? "Organisation"}</strong> },
                { key: "unit", label: "Unit", render: (o) => o.unit?.unitNumber ?? o.property?.name ?? "—" },
                { key: "share", label: "Share", render: (o) => `${o.sharePercentage}% (${o.ownershipType})` },
                { key: "status", label: "Current", render: (o) => <span className="badge">{o.isCurrent ? "ACTIVE" : "HISTORICAL"}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "tenancy" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Tenancy Agreement</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!propertyId) { setError("Select a property first."); return; }
                void runAction(async () => {
                  await apiRequest("/occupancy/tenancies", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId,
                      unitId: tenancyForm.unitId,
                      tenancyType: tenancyForm.tenancyType,
                      startDate: new Date(tenancyForm.startDate).toISOString(),
                      endDate: tenancyForm.endDate ? new Date(tenancyForm.endDate).toISOString() : undefined,
                      rentAmount: tenancyForm.rentAmount ? Number(tenancyForm.rentAmount) : undefined,
                      parties: tenancyForm.personId
                        ? [{ personId: tenancyForm.personId, partyRole: "PRIMARY_TENANT", isPrimaryContact: true }]
                        : [],
                    },
                  });
                  setTenancyForm({ unitId: "", personId: "", tenancyType: "RESIDENTIAL", startDate: "", endDate: "", rentAmount: "" });
                }, "Tenancy created.");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
            >
              <div className="grid-split">
                <select className="select" required value={tenancyForm.unitId} onChange={(e) => setTenancyForm({ ...tenancyForm, unitId: e.target.value })}>
                  <option value="">-- Select Unit --</option>
                  {(units ?? []).map((u) => <option key={u.id} value={u.id}>{u.unitNumber}</option>)}
                </select>
                <select className="select" required value={tenancyForm.personId} onChange={(e) => setTenancyForm({ ...tenancyForm, personId: e.target.value })}>
                  <option value="">-- Select Primary Tenant --</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                </select>
              </div>
              <select className="select" value={tenancyForm.tenancyType} onChange={(e) => setTenancyForm({ ...tenancyForm, tenancyType: e.target.value })}>
                <option value="RESIDENTIAL">Residential</option>
                <option value="COMMERCIAL">Commercial Lease</option>
                <option value="CORPORATE">Corporate Lease</option>
                <option value="STAFF_ACCOMMODATION">Staff Accommodation</option>
              </select>
              <div className="grid-split">
                <input className="input" type="date" required value={tenancyForm.startDate} onChange={(e) => setTenancyForm({ ...tenancyForm, startDate: e.target.value })} />
                <input className="input" type="date" value={tenancyForm.endDate} onChange={(e) => setTenancyForm({ ...tenancyForm, endDate: e.target.value })} />
              </div>
              <input className="input" type="number" placeholder="Monthly Rent (INR)" value={tenancyForm.rentAmount} onChange={(e) => setTenancyForm({ ...tenancyForm, rentAmount: e.target.value })} />
              <button type="submit" className="btn btn-sm btn-primary" disabled={!propertyId}>Create Tenancy</button>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Tenancies</h3>
            <ResponsiveTable
              rows={tenancies}
              rowKey={(t) => t.id}
              emptyMessage="No tenancies found."
              columns={[
                { key: "unit", label: "Unit", primary: true, render: (t) => <strong>{t.unit?.unitNumber ?? "—"}</strong> },
                { key: "type", label: "Type", render: (t) => t.tenancyType },
                { key: "status", label: "Status", render: (t) => <span className="badge badge-trial">{t.status}</span> },
                {
                  key: "actions",
                  label: "Lifecycle",
                  render: (t) => (
                    <span style={{ display: "flex", gap: 6 }}>
                      {["DRAFT", "PENDING_APPROVAL"].includes(t.status) && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/occupancy/tenancies/${t.id}/approve`, { method: "POST", token, tenantId }), "Tenancy approved.")}>Approve</button>
                      )}
                      {t.status === "ACTIVE" && (
                        <>
                          <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/occupancy/tenancies/${t.id}/renew`, { method: "POST", token, tenantId, body: { newEndDate: new Date(Date.now() + 365 * 86400000).toISOString() } }), "Tenancy renewed +1 year.")}>Renew +1Y</button>
                          <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/occupancy/tenancies/${t.id}/terminate`, { method: "POST", token, tenantId, body: { reason: "Terminated via Admin" } }), "Tenancy terminated.")}>Terminate</button>
                        </>
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "household" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Create Household</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!propertyId) { setError("Select a property first."); return; }
                  void runAction(async () => {
                    await apiRequest("/occupancy/households", {
                      method: "POST",
                      token,
                      tenantId,
                      body: { propertyId, unitId: householdForm.unitId, name: householdForm.name || undefined },
                    });
                    setHouseholdForm({ unitId: "", name: "" });
                  }, "Household created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={householdForm.unitId} onChange={(e) => setHouseholdForm({ ...householdForm, unitId: e.target.value })}>
                  <option value="">-- Select Unit --</option>
                  {(units ?? []).map((u) => <option key={u.id} value={u.id}>{u.unitNumber}</option>)}
                </select>
                <input className="input" placeholder="Household Name (e.g. Sharma Family)" value={householdForm.name} onChange={(e) => setHouseholdForm({ ...householdForm, name: e.target.value })} />
                <button type="submit" className="btn btn-sm btn-primary" disabled={!propertyId}>Create Household</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Add Household Member</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest(`/occupancy/households/${memberForm.householdId}/members`, {
                      method: "POST",
                      token,
                      tenantId,
                      body: { personId: memberForm.personId, relationship: memberForm.relationship, memberType: memberForm.memberType },
                    });
                    setMemberForm({ householdId: "", personId: "", relationship: "SPOUSE", memberType: "ADULT" });
                  }, "Member added to household.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={memberForm.householdId} onChange={(e) => setMemberForm({ ...memberForm, householdId: e.target.value })}>
                  <option value="">-- Select Household --</option>
                  {households.map((h) => <option key={h.id} value={h.id}>{h.name || h.unit?.unitNumber || h.id}</option>)}
                </select>
                <select className="select" required value={memberForm.personId} onChange={(e) => setMemberForm({ ...memberForm, personId: e.target.value })}>
                  <option value="">-- Select Person --</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                </select>
                <button type="submit" className="btn btn-sm btn-primary">Add Member</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Households</h3>
            <ResponsiveTable
              rows={households}
              rowKey={(h) => h.id}
              emptyMessage="No households created."
              columns={[
                { key: "name", label: "Household", primary: true, render: (h) => <strong>{h.name ?? h.unit?.unitNumber ?? "Household"}</strong> },
                { key: "unit", label: "Unit", render: (h) => h.unit?.unitNumber ?? "—" },
                { key: "members", label: "Members", render: (h) => h.members?.length ?? 0 },
                { key: "status", label: "Status", render: (h) => <span className="badge">{h.status}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "occupancy" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Create Occupancy</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!propertyId) { setError("Select a property first."); return; }
                  void runAction(async () => {
                    await apiRequest("/occupancy", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        unitId: occForm.unitId,
                        personId: occForm.personId,
                        occupancyCategory: occForm.occupancyCategory,
                        isPrimaryOccupant: occForm.isPrimaryOccupant,
                      },
                    });
                    setOccForm({ personId: "", unitId: "", occupancyCategory: "TENANT_OCCUPANT", isPrimaryOccupant: true });
                  }, "Occupancy created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={occForm.personId} onChange={(e) => setOccForm({ ...occForm, personId: e.target.value })}>
                  <option value="">-- Select Person --</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                </select>
                <select className="select" required value={occForm.unitId} onChange={(e) => setOccForm({ ...occForm, unitId: e.target.value })}>
                  <option value="">-- Select Unit --</option>
                  {(units ?? []).map((u) => <option key={u.id} value={u.id}>{u.unitNumber}</option>)}
                </select>
                <select className="select" value={occForm.occupancyCategory} onChange={(e) => setOccForm({ ...occForm, occupancyCategory: e.target.value })}>
                  <option value="OWNER_OCCUPANT">Owner Occupant</option>
                  <option value="TENANT_OCCUPANT">Tenant Occupant</option>
                  <option value="FAMILY_MEMBER">Family Member</option>
                  <option value="STAFF_ACCOMMODATION">Staff Accommodation</option>
                  <option value="COMPANY_EMPLOYEE">Company Employee</option>
                </select>
                <button type="submit" className="btn btn-sm btn-primary" disabled={!propertyId}>Create Occupancy</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Create Move-In / Move-Out Request</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!propertyId) { setError("Select a property first."); return; }
                  void runAction(async () => {
                    await apiRequest("/occupancy/move-requests", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        propertyId,
                        unitId: moveForm.unitId,
                        personId: moveForm.personId,
                        requestType: moveForm.requestType,
                        requestedMoveDate: moveForm.scheduledDate
                          ? new Date(moveForm.scheduledDate).toISOString()
                          : new Date().toISOString(),
                      },
                    });
                    setMoveForm({ personId: "", unitId: "", requestType: "MOVE_IN", scheduledDate: "" });
                  }, "Move request submitted.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={moveForm.personId} onChange={(e) => setMoveForm({ ...moveForm, personId: e.target.value })}>
                  <option value="">-- Select Person --</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                </select>
                <select className="select" required value={moveForm.unitId} onChange={(e) => setMoveForm({ ...moveForm, unitId: e.target.value })}>
                  <option value="">-- Select Unit --</option>
                  {(units ?? []).map((u) => <option key={u.id} value={u.id}>{u.unitNumber}</option>)}
                </select>
                <div className="grid-split">
                  <select className="select" value={moveForm.requestType} onChange={(e) => setMoveForm({ ...moveForm, requestType: e.target.value })}>
                    <option value="MOVE_IN">Move In</option>
                    <option value="MOVE_OUT">Move Out</option>
                    <option value="TRANSFER">Transfer</option>
                  </select>
                  <input className="input" type="date" value={moveForm.scheduledDate} onChange={(e) => setMoveForm({ ...moveForm, scheduledDate: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-sm btn-primary" disabled={!propertyId}>Submit Move Request</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Occupancies &amp; Move Requests</h3>
            <ResponsiveTable
              rows={occupancies}
              rowKey={(o) => o.id}
              emptyMessage="No occupancy records."
              columns={[
                { key: "person", label: "Occupant", primary: true, render: (o) => <strong>{o.person?.fullName ?? "—"}</strong> },
                { key: "unit", label: "Unit", render: (o) => o.unit?.unitNumber ?? "—" },
                { key: "cat", label: "Category", render: (o) => o.occupancyCategory },
                { key: "status", label: "Status", render: (o) => <span className="badge badge-trial">{o.status}</span> },
                {
                  key: "act",
                  label: "Action",
                  render: (o) =>
                    o.status === "PENDING_APPROVAL" ? (
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/occupancy/${o.id}/approve`, { method: "POST", token, tenantId }), "Occupancy approved.")}>
                        Approve
                      </button>
                    ) : null,
                },
              ]}
            />
            {moveRequests.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <strong>Move Requests ({moveRequests.length})</strong>
                {moveRequests.map((m) => (
                  <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                    <span>{m.requestType} • {m.person?.fullName ?? "—"} • Unit {m.unit?.unitNumber ?? "—"} [{m.status}]</span>
                    {m.status !== "COMPLETED" && (
                      <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/occupancy/move-requests/${m.id}/complete`, { method: "POST", token, tenantId, body: {} }), "Move request completed.")}>
                        Complete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
