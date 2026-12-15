"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Briefcase,
  Building2,
  CreditCard,
  FileText,
  Globe,
  Layers,
  LayoutDashboard,
  Package,
  Palette,
  Plus,
  Receipt,
  ScrollText,
  Shield,
  Users,
  Wrench,
} from "lucide-react";
import { PERMISSIONS } from "@facility360/permissions";
import { PropertyCategoryCode, UnitType } from "@facility360/shared-types";
import { DEFAULT_HIERARCHY_PRESETS } from "@facility360/tenancy";
import { OrgErpTabs } from "../../components/OrgErpTabs";
import { OrgIntelligenceTab } from "../../components/OrgIntelligenceTab";
import {
  OrgDomainsKycTab,
  OrgHierarchyTab,
  OrgProfileBrandingTab,
} from "../../components/OrgSettingsHierarchyPanel";
import { OrgSubscriptionTab } from "../../components/OrgSubscriptionTab";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { PageLoader, ResponsiveTable } from "../../components/ui";

interface OrgDetails {
  id: string;
  name: string;
  slug: string;
  orgType: string;
  gstin: string | null;
  status: string;
  subscriptions: Array<{ status: string; plan: { name: string } }>;
}

interface PropDashboard {
  kpis: {
    totalProperties: number;
    totalClients: number;
    totalBuildings: number;
    totalUnits: number;
    occupiedUnits: number;
    vacantUnits: number;
  };
}

interface PropertyRow {
  id: string;
  name: string;
  code: string;
  category: PropertyCategoryCode;
  city: string;
  state: string;
  client: { id: string; name: string } | null;
  _count: { buildings: number; parking: number };
}

interface PropertyTree {
  id: string;
  name: string;
  code: string;
  category: PropertyCategoryCode;
  hierarchyConfig: Array<{ level: string; label: string; enabled: boolean }>;
  buildings: Array<{
    id: string;
    name: string;
    code: string;
    floors: Array<{
      id: string;
      floorNumber: number;
      label: string;
      units: Array<{ id: string; unitNumber: string; unitType: string; occupancyStatus: string }>;
    }>;
  }>;
}

interface ClientRow {
  id: string;
  name: string;
  gstin: string | null;
  contactName: string;
  contactEmail: string;
  _count: { properties: number };
}

interface MemberRow {
  id: string;
  memberType: string;
  status: string;
  user: {
    id: string;
    email: string;
    profile: { fullName: string } | null;
    roleAssignments: Array<{ role: { code: string; name: string } }>;
  };
}

interface RoleRow {
  id: string;
  code: string;
  name: string;
  tier: string;
  isSystem: boolean;
  rolePermissions: Array<{ permission: { code: string } }>;
}

interface ServiceCatRow {
  id: string;
  code: string;
  name: string;
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
}

const NAV: NavItem[] = [
  { id: "dashboard", label: "Organisation Dashboard", icon: <LayoutDashboard size={16} /> },
  { id: "org_profile", label: "Profile & Branding", icon: <Palette size={16} /> },
  { id: "org_hierarchy", label: "Business Hierarchy", icon: <Layers size={16} /> },
  { id: "org_domains", label: "Domains & KYC Vault", icon: <Globe size={16} /> },
  { id: "properties", label: "Properties & Sites", icon: <Building2 size={16} /> },
  { id: "clients", label: "Clients", icon: <Briefcase size={16} /> },
  { id: "contracts_vendors", label: "Contracts & Vendors", icon: <FileText size={16} /> },
  { id: "procurement", label: "Procurement & Inventory", icon: <Package size={16} /> },
  { id: "finance", label: "Finance, GST & P&L", icon: <Receipt size={16} /> },
  { id: "subscription", label: "Subscription & Support", icon: <CreditCard size={16} /> },
  { id: "intelligence", label: "AI, IoT & DPDP", icon: <Bot size={16} /> },
  { id: "members", label: "Members & Invites", icon: <Users size={16} /> },
  { id: "roles", label: "Roles & Permissions", icon: <Shield size={16} /> },
  { id: "services", label: "Service Categories", icon: <Wrench size={16} /> },
  { id: "audit", label: "Audit Logs", icon: <ScrollText size={16} /> },
];

export default function OrgAdminPage() {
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

  // Scroll to a deep-linked record once its tab content has rendered
  // (ERP tabs load asynchronously, so poll briefly).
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

  const [org, setOrg] = useState<OrgDetails | null>(null);
  const [dashboard, setDashboard] = useState<PropDashboard | null>(null);
  const [properties, setProperties] = useState<PropertyRow[]>([]);
  const [selectedTree, setSelectedTree] = useState<PropertyTree | null>(null);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [categories, setCategories] = useState<ServiceCatRow[]>([]);
  const [audits, setAudits] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Forms
  const [newProp, setNewProp] = useState({
    name: "",
    code: "",
    categoryCode: PropertyCategoryCode.COMMERCIAL,
    clientId: "",
    addressLine1: "",
    city: "",
    state: "",
    postalCode: "",
  });

  const [newBuilding, setNewBuilding] = useState({ name: "", code: "", totalFloors: 5 });
  const [newFloor, setNewFloor] = useState({ buildingId: "", floorNumber: 1, label: "Floor 1" });
  const [newUnit, setNewUnit] = useState({
    floorId: "",
    unitNumber: "",
    unitType: UnitType.OFFICE_SUITE,
  });

  const [newClient, setNewClient] = useState({
    name: "",
    gstin: "",
    contactName: "",
    contactEmail: "",
  });
  const [invite, setInvite] = useState({ email: "", fullName: "", roleCode: "PROPERTY_MANAGER" });
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [customRole, setCustomRole] = useState<{
    code: string;
    name: string;
    tier: "ORGANISATION" | "PROPERTY" | "WORKFORCE" | "OCCUPANT";
    permissionCodes: string[];
  }>({
    code: "",
    name: "",
    tier: "PROPERTY",
    permissionCodes: [PERMISSIONS.PROPERTY_READ, PERMISSIONS.COMPLAINT_READ],
  });

  const loadAll = async () => {
    if (!token || !tenantId) return;
    setError(null);
    try {
      const [orgRes, dashRes, propRes, clientRes, memberRes, roleRes, catRes, auditRes] =
        await Promise.all([
          apiRequest<OrgDetails>("/organisations/current", { token, tenantId }),
          apiRequest<PropDashboard>("/properties/dashboard", { token, tenantId }),
          apiRequest<PropertyRow[]>("/properties", { token, tenantId }),
          apiRequest<ClientRow[]>("/properties/clients", { token, tenantId }).catch(() => []),
          apiRequest<MemberRow[]>("/organisations/members", { token, tenantId }).catch(() => []),
          apiRequest<RoleRow[]>("/organisations/roles", { token, tenantId }).catch(() => []),
          apiRequest<ServiceCatRow[]>("/organisations/service-categories", { token, tenantId }).catch(() => []),
          apiRequest<AuditRow[]>("/organisations/audit-logs?limit=30", { token, tenantId }).catch(() => []),
        ]);
      setOrg(orgRes);
      setDashboard(dashRes);
      setProperties(propRes);
      setClients(clientRes);
      setMembers(memberRes);
      setRoles(roleRes);
      setCategories(catRes);
      setAudits(auditRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load organisation data");
    }
  };

  useEffect(() => {
    if (!loading && !token) {
      router.push("/login");
    } else if (token && tenantId) {
      void loadAll();
    }
  }, [loading, token, tenantId]);

  // Deep link to a property: open its structure explorer automatically.
  useEffect(() => {
    if (tab === "properties" && recordId && properties.some((p) => p.id === recordId) && !selectedTree) {
      void inspectProperty(recordId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, recordId, properties]);

  const inspectProperty = async (id: string) => {
    if (!token || !tenantId) return;
    const tree = await apiRequest<PropertyTree>(`/properties/${id}`, { token, tenantId });
    setSelectedTree(tree);
    if (tree.buildings[0]) {
      setNewFloor((f) => ({ ...f, buildingId: tree.buildings[0].id }));
      if (tree.buildings[0].floors[0]) {
        setNewUnit((u) => ({ ...u, floorId: tree.buildings[0].floors[0].id }));
      }
    }
  };

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/properties", {
        method: "POST",
        token,
        tenantId,
        body: {
          ...newProp,
          clientId: newProp.clientId || undefined,
        },
      });
      setNotice("Property created with configurable hierarchy.");
      setNewProp({
        name: "",
        code: "",
        categoryCode: PropertyCategoryCode.COMMERCIAL,
        clientId: "",
        addressLine1: "",
        city: "",
        state: "",
        postalCode: "",
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create property");
    }
  };

  const handleCreateBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId || !selectedTree) return;
    await apiRequest("/properties/buildings", {
      method: "POST",
      token,
      tenantId,
      body: { propertyId: selectedTree.id, ...newBuilding },
    });
    setNewBuilding({ name: "", code: "", totalFloors: 5 });
    await inspectProperty(selectedTree.id);
    await loadAll();
  };

  const handleCreateFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId || !selectedTree) return;
    await apiRequest("/properties/floors", {
      method: "POST",
      token,
      tenantId,
      body: newFloor,
    });
    await inspectProperty(selectedTree.id);
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId || !selectedTree) return;
    await apiRequest("/properties/units", {
      method: "POST",
      token,
      tenantId,
      body: newUnit,
    });
    setNewUnit((u) => ({ ...u, unitNumber: "" }));
    await inspectProperty(selectedTree.id);
    await loadAll();
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId) return;
    await apiRequest("/properties/clients", {
      method: "POST",
      token,
      tenantId,
      body: newClient,
    });
    setNewClient({ name: "", gstin: "", contactName: "", contactEmail: "" });
    setNotice("Client added.");
    await loadAll();
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId) return;
    setError(null);
    setInviteLink(null);
    try {
      const res = await apiRequest<{ invitationToken?: string }>("/organisations/invitations", {
        method: "POST",
        token,
        tenantId,
        body: invite,
      });
      if (res.invitationToken && typeof window !== "undefined") {
        setInviteLink(`${window.location.origin}/accept-invite?token=${res.invitationToken}`);
      }
      setInvite({ email: "", fullName: "", roleCode: "PROPERTY_MANAGER" });
      setNotice("Invitation recorded in tenant workspace. Share the invite link below with the member.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send invitation");
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !tenantId) return;
    setError(null);
    setNotice(null);
    if (customRole.permissionCodes.length === 0) {
      setError("Select at least one permission for the custom role.");
      return;
    }
    try {
      await apiRequest("/organisations/roles", {
        method: "POST",
        token,
        tenantId,
        body: {
          ...customRole,
          code: customRole.code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_"),
        },
      });
      setCustomRole({
        code: "",
        name: "",
        tier: "PROPERTY",
        permissionCodes: [PERMISSIONS.PROPERTY_READ, PERMISSIONS.COMPLAINT_READ],
      });
      setNotice("Custom role created in RBAC catalogue.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create custom role");
    }
  };

  if (loading || !me) {
    return <PageLoader label="Loading Organisation Workspace…" />;
  }

  const k = dashboard?.kpis;
  const presetPreview = DEFAULT_HIERARCHY_PRESETS[newProp.categoryCode];

  return (
    <PortalShell
      portalTitle="Organisation Admin Portal"
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      {tab === "dashboard" && (
        <>
          <div className="card" style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700 }}>{org?.orgType}</div>
              <h2 style={{ margin: "4px 0" }}>{org?.name}</h2>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Slug: {org?.slug} &bull; GSTIN: {org?.gstin ?? "Not Set"} &bull; Plan:{" "}
                {org?.subscriptions?.[0]?.plan?.name ?? "Trial"}
              </div>
            </div>
            <span className="badge badge-active" style={{ alignSelf: "center" }}>
              {org?.status}
            </span>
          </div>

          <div className="grid-kpi">
            <div className="card">
              <div className="kpi-label">Properties</div>
              <div className="kpi-value">{k?.totalProperties ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Clients</div>
              <div className="kpi-value">{k?.totalClients ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Buildings</div>
              <div className="kpi-value">{k?.totalBuildings ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Units (Occupied / Vacant)</div>
              <div className="kpi-value">
                {k?.totalUnits ?? 0}{" "}
                <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  ({k?.occupiedUnits ?? 0} / {k?.vacantUnits ?? 0})
                </span>
              </div>
            </div>
          </div>

          {(() => {
            const steps = [
              { label: "Add your first property", done: (k?.totalProperties ?? 0) > 0, tab: "properties" },
              { label: "Create a client account", done: clients.length > 0, tab: "clients" },
              { label: "Invite team members", done: members.length > 1, tab: "members" },
              { label: "Configure service categories", done: categories.length > 0, tab: "services" },
              { label: "Set organisation GSTIN", done: Boolean(org?.gstin), tab: "dashboard" },
            ];
            const doneCount = steps.filter((s) => s.done).length;
            if (doneCount === steps.length) return null;
            return (
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <h3 style={{ margin: 0 }}>Workspace setup — {doneCount}/{steps.length} complete</h3>
                </div>
                <div style={{ height: 6, borderRadius: 999, background: "var(--bg)", margin: "10px 0 14px", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${(doneCount / steps.length) * 100}%`, background: "var(--accent)", transition: "width .3s" }} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {steps.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      disabled={s.done}
                      onClick={() => setTab(s.tab)}
                      style={{
                        display: "flex", alignItems: "center", gap: 10, textAlign: "left",
                        padding: "8px 10px", borderRadius: 8, fontSize: 13,
                        border: "1px solid var(--border)",
                        background: s.done ? "rgba(52,211,153,0.08)" : "var(--bg)",
                        color: s.done ? "var(--success)" : "var(--text)",
                        cursor: s.done ? "default" : "pointer",
                      }}
                    >
                      <span>{s.done ? "✓" : "○"}</span>
                      <span style={{ flex: 1 }}>{s.label}</span>
                      {!s.done && <span style={{ fontSize: 11, color: "var(--accent)" }}>Open →</span>}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Managed Properties</h3>
            <ResponsiveTable
              rows={properties}
              rowKey={(p) => p.id}
              emptyMessage="No properties yet."
              columns={[
                {
                  key: "property", label: "Property", primary: true,
                  render: (p) => <><strong>{p.name}</strong><div style={{ fontSize: 11, color: "var(--text-muted)" }}>{p.code}</div></>,
                },
                { key: "category", label: "Category", render: (p) => <span className="badge">{p.category}</span> },
                { key: "client", label: "Client", render: (p) => p.client?.name ?? "Direct / Society" },
                { key: "location", label: "Location", render: (p) => `${p.city}, ${p.state}` },
                { key: "buildings", label: "Buildings", render: (p) => p._count.buildings },
                {
                  key: "action", label: "Action",
                  render: (p) => (
                    <button type="button" className="btn btn-sm" onClick={() => { setTab("properties"); void inspectProperty(p.id); }}>
                      <Layers size={13} /> Inspect Tree
                    </button>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {tab === "properties" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Property (Configurable Hierarchy)</h3>
            <form onSubmit={handleCreateProperty} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
              <div>
                <label className="label">Property Name</label>
                <input
                  className="input"
                  required
                  value={newProp.name}
                  onChange={(e) => setNewProp({ ...newProp, name: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Code</label>
                <input
                  className="input"
                  required
                  value={newProp.code}
                  onChange={(e) => setNewProp({ ...newProp, code: e.target.value })}
                  placeholder="UVG-TECH-01"
                />
              </div>
              <div>
                <label className="label">Property Type</label>
                <select
                  className="select"
                  value={newProp.categoryCode}
                  onChange={(e) =>
                    setNewProp({ ...newProp, categoryCode: e.target.value as PropertyCategoryCode })
                  }
                >
                  <option value={PropertyCategoryCode.RESIDENTIAL}>Residential Society</option>
                  <option value={PropertyCategoryCode.COMMERCIAL}>Commercial / Office Park</option>
                  <option value={PropertyCategoryCode.INDUSTRIAL}>Industrial / Plant</option>
                  <option value={PropertyCategoryCode.HOSPITALITY}>Hospitality / Hotel</option>
                  <option value={PropertyCategoryCode.IFM_SITE}>IFM Client Site</option>
                </select>
              </div>
              <div>
                <label className="label">Client (Optional)</label>
                <select
                  className="select"
                  value={newProp.clientId}
                  onChange={(e) => setNewProp({ ...newProp, clientId: e.target.value })}
                >
                  <option value="">Direct / None</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Address</label>
                <input
                  className="input"
                  required
                  value={newProp.addressLine1}
                  onChange={(e) => setNewProp({ ...newProp, addressLine1: e.target.value })}
                />
              </div>
              <div>
                <label className="label">City</label>
                <input
                  className="input"
                  required
                  value={newProp.city}
                  onChange={(e) => setNewProp({ ...newProp, city: e.target.value })}
                />
              </div>
              <div>
                <label className="label">State</label>
                <input
                  className="input"
                  required
                  value={newProp.state}
                  onChange={(e) => setNewProp({ ...newProp, state: e.target.value })}
                />
              </div>
              <div>
                <label className="label">PIN Code</label>
                <input
                  className="input"
                  required
                  value={newProp.postalCode}
                  onChange={(e) => setNewProp({ ...newProp, postalCode: e.target.value })}
                />
              </div>
              <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "var(--text-muted)" }}>
                Active Hierarchy Template:{" "}
                <strong>{presetPreview.map((n) => n.label).join(" → ")}</strong>
              </div>
              <div>
                <button type="submit" className="btn btn-primary">
                  <Plus size={14} /> Add Property
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Property Structure Explorer</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {properties.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  id={recordId === p.id ? `rec-${p.id}` : undefined}
                  className={`btn btn-sm ${selectedTree?.id === p.id ? "btn-primary" : ""} ${recordId === p.id ? "record-hit" : ""}`}
                  onClick={() => inspectProperty(p.id)}
                >
                  {p.name} ({p.code})
                </button>
              ))}
            </div>

            {selectedTree ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ fontSize: 12, color: "var(--accent)" }}>
                  Hierarchy: {selectedTree.hierarchyConfig?.map((n) => n.label).join(" → ")}
                </div>

                {selectedTree.buildings.map((b) => (
                  <div key={b.id} className="card" style={{ background: "var(--bg)" }}>
                    <strong>
                      {b.name} ({b.code})
                    </strong>
                    <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                      {b.floors.map((fl) => (
                        <div key={fl.id} style={{ paddingLeft: 12, borderLeft: "2px solid var(--border)" }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{fl.label}</div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                            {fl.units.map((u) => (
                              <span key={u.id} className="badge badge-trial">
                                {u.unitNumber} &bull; {u.unitType} &bull; {u.occupancyStatus}
                              </span>
                            ))}
                            {fl.units.length === 0 && (
                              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>No units yet</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                  <form onSubmit={handleCreateBuilding} className="card" style={{ background: "var(--bg)", display: "flex", flexDirection: "column", gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>Add Building</strong>
                    <input className="input" placeholder="Name" required value={newBuilding.name} onChange={(e) => setNewBuilding({ ...newBuilding, name: e.target.value })} />
                    <input className="input" placeholder="Code (e.g. BLD-B)" required value={newBuilding.code} onChange={(e) => setNewBuilding({ ...newBuilding, code: e.target.value })} />
                    <button type="submit" className="btn btn-sm btn-primary">Add Building</button>
                  </form>

                  <form onSubmit={handleCreateFloor} className="card" style={{ background: "var(--bg)", display: "flex", flexDirection: "column", gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>Add Floor</strong>
                    <select className="select" required value={newFloor.buildingId} onChange={(e) => setNewFloor({ ...newFloor, buildingId: e.target.value })}>
                      <option value="">Select Building</option>
                      {selectedTree.buildings.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                    <input className="input" type="number" placeholder="Floor #" required value={newFloor.floorNumber} onChange={(e) => setNewFloor({ ...newFloor, floorNumber: Number(e.target.value), label: `Floor ${e.target.value}` })} />
                    <input className="input" placeholder="Label" required value={newFloor.label} onChange={(e) => setNewFloor({ ...newFloor, label: e.target.value })} />
                    <button type="submit" className="btn btn-sm btn-primary">Add Floor</button>
                  </form>

                  <form onSubmit={handleCreateUnit} className="card" style={{ background: "var(--bg)", display: "flex", flexDirection: "column", gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>Add Unit / Suite</strong>
                    <select className="select" required value={newUnit.floorId} onChange={(e) => setNewUnit({ ...newUnit, floorId: e.target.value })}>
                      <option value="">Select Floor</option>
                      {selectedTree.buildings.flatMap((b) =>
                        b.floors.map((fl) => (
                          <option key={fl.id} value={fl.id}>{b.code} — {fl.label}</option>
                        ))
                      )}
                    </select>
                    <input className="input" placeholder="Unit # (e.g. 204)" required value={newUnit.unitNumber} onChange={(e) => setNewUnit({ ...newUnit, unitNumber: e.target.value })} />
                    <select className="select" value={newUnit.unitType} onChange={(e) => setNewUnit({ ...newUnit, unitType: e.target.value as UnitType })}>
                      <option value={UnitType.APARTMENT}>Apartment</option>
                      <option value={UnitType.OFFICE_SUITE}>Office Suite</option>
                      <option value={UnitType.WAREHOUSE_BAY}>Warehouse Bay</option>
                      <option value={UnitType.HOTEL_ROOM}>Hotel Room</option>
                    </select>
                    <button type="submit" className="btn btn-sm btn-primary">Add Unit</button>
                  </form>
                </div>
              </div>
            ) : (
              <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Select a property above to inspect and edit its hierarchy.</p>
            )}
          </div>
        </>
      )}

      {tab === "clients" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Add Client</h3>
            <form onSubmit={handleCreateClient} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <input className="input" placeholder="Client Name" required value={newClient.name} onChange={(e) => setNewClient({ ...newClient, name: e.target.value })} />
              <input className="input" placeholder="GSTIN (Optional)" value={newClient.gstin} onChange={(e) => setNewClient({ ...newClient, gstin: e.target.value })} />
              <input className="input" placeholder="Contact Name" required value={newClient.contactName} onChange={(e) => setNewClient({ ...newClient, contactName: e.target.value })} />
              <input className="input" type="email" placeholder="Contact Email" required value={newClient.contactEmail} onChange={(e) => setNewClient({ ...newClient, contactEmail: e.target.value })} />
              <button type="submit" className="btn btn-primary">Create Client</button>
            </form>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Clients Directory</h3>
            <ResponsiveTable
              rows={clients}
              rowKey={(c) => c.id}
              emptyMessage="No clients yet."
              columns={[
                { key: "name", label: "Name", primary: true, render: (c) => <strong>{c.name}</strong> },
                { key: "gstin", label: "GSTIN", render: (c) => c.gstin ?? "—" },
                { key: "contact", label: "Primary Contact", render: (c) => `${c.contactName} (${c.contactEmail})` },
                { key: "properties", label: "Properties", render: (c) => c._count.properties },
              ]}
            />
          </div>
        </>
      )}

      {tab === "members" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Invite Team Member</h3>
            <form onSubmit={handleInviteMember} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <input className="input" placeholder="Full Name" required value={invite.fullName} onChange={(e) => setInvite({ ...invite, fullName: e.target.value })} />
              <input className="input" type="email" placeholder="Email" required value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
              <select className="select" value={invite.roleCode} onChange={(e) => setInvite({ ...invite, roleCode: e.target.value })}>
                {roles.map((r) => (
                  <option key={r.id} value={r.code}>{r.name}</option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary">Send Invitation</button>
            </form>
            {inviteLink && (
              <div style={{ marginTop: 12, padding: 10, borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)", fontSize: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Member Onboarding Link (one-time token):</div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <code style={{ wordBreak: "break-all", flex: 1 }}>{inviteLink}</code>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void navigator.clipboard?.writeText(inviteLink)}
                  >
                    Copy Link
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Organisation Members</h3>
            <ResponsiveTable
              rows={members}
              rowKey={(m) => m.id}
              emptyMessage="No members yet — send an invitation above."
              columns={[
                { key: "name", label: "Name", primary: true, render: (m) => <strong>{m.user.profile?.fullName ?? m.user.email}</strong> },
                { key: "email", label: "Email", render: (m) => m.user.email },
                { key: "roles", label: "Roles", render: (m) => m.user.roleAssignments.map((ra) => ra.role.name).join(", ") },
                {
                  key: "status",
                  label: "Status",
                  render: (m) => (
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      <span className={`badge ${m.status === "ACTIVE" ? "badge-active" : "badge-trial"}`}>{m.status}</span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          apiRequest(`/organisations/members/${m.id}/status`, {
                            method: "PATCH",
                            token,
                            tenantId,
                            body: { status: m.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" },
                          })
                            .then(() => {
                              setNotice(`Updated member ${m.user.email}`);
                              return apiRequest<MemberRow[]>("/organisations/members", { token, tenantId }).then(setMembers);
                            })
                            .catch((err) => setError(err instanceof Error ? err.message : "Member update failed"))
                        }
                      >
                        {m.status === "ACTIVE" ? "Suspend" : "Activate"}
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {tab === "roles" && (
        <>
          {me.permissions.includes("org:roles:manage") && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Create Custom Organisation Role</h3>
              <form onSubmit={handleCreateCustomRole} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                  <input
                    className="input"
                    required
                    placeholder="Code (e.g. NIGHT_SUPERVISOR)"
                    value={customRole.code}
                    onChange={(e) => setCustomRole({ ...customRole, code: e.target.value.toUpperCase() })}
                  />
                  <input
                    className="input"
                    required
                    placeholder="Display Name"
                    value={customRole.name}
                    onChange={(e) => setCustomRole({ ...customRole, name: e.target.value })}
                  />
                  <select
                    className="select"
                    value={customRole.tier}
                    onChange={(e) =>
                      setCustomRole({
                        ...customRole,
                        tier: e.target.value as typeof customRole.tier,
                      })
                    }
                  >
                    <option value="ORGANISATION">ORGANISATION</option>
                    <option value="PROPERTY">PROPERTY</option>
                    <option value="WORKFORCE">WORKFORCE</option>
                    <option value="OCCUPANT">OCCUPANT</option>
                  </select>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: 6,
                    maxHeight: 220,
                    overflowY: "auto",
                    padding: 10,
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    background: "var(--bg)",
                  }}
                >
                  {Object.values(PERMISSIONS)
                    .filter((p) => !p.startsWith("platform:"))
                    .map((perm) => {
                      const checked = customRole.permissionCodes.includes(perm);
                      return (
                        <label key={perm} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCustomRole((prev) => ({
                                ...prev,
                                permissionCodes: e.target.checked
                                  ? [...prev.permissionCodes, perm]
                                  : prev.permissionCodes.filter((c) => c !== perm),
                              }))
                            }
                          />
                          <span style={{ fontFamily: "monospace" }}>{perm}</span>
                        </label>
                      );
                    })}
                </div>
                <button type="submit" className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
                  <Plus size={14} /> Create Custom Role
                </button>
              </form>
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>RBAC Roles Catalogue</h3>
            <ResponsiveTable
              rows={roles}
              rowKey={(r) => r.id}
              columns={[
                { key: "role", label: "Role", primary: true, render: (r) => <strong>{r.name}</strong> },
                { key: "code", label: "Code", render: (r) => <span style={{ fontFamily: "monospace", fontSize: 12 }}>{r.code}</span> },
                { key: "tier", label: "Tier", render: (r) => <span className="badge">{r.tier}</span> },
                { key: "perms", label: "Permissions", render: (r) => `${r.rolePermissions.length} permissions` },
              ]}
            />
          </div>
        </>
      )}

      {tab === "services" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Configured Operational Service Categories</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {categories.map((c) => (
              <span key={c.id} className="badge badge-trial">{c.name}</span>
            ))}
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Organisation Audit Logs</h3>
          <ResponsiveTable
            rows={audits}
            rowKey={(a) => a.id}
            emptyMessage="No audit entries yet."
            columns={[
              { key: "time", label: "Timestamp", primary: true, render: (a) => new Date(a.createdAt).toLocaleString("en-IN") },
              { key: "action", label: "Action", render: (a) => <span className="badge">{a.action}</span> },
              { key: "entity", label: "Entity", render: (a) => a.entityType },
            ]}
          />
        </div>
      )}
      {tab === "org_profile" && <OrgProfileBrandingTab />}
      {tab === "org_hierarchy" && <OrgHierarchyTab />}
      {tab === "org_domains" && <OrgDomainsKycTab />}
      {(tab === "contracts_vendors" || tab === "procurement" || tab === "finance") && token && tenantId && (
        <OrgErpTabs
          token={token}
          tenantId={tenantId}
          tab={tab}
          properties={properties}
          clients={clients}
          highlightId={recordId}
          onNotice={(msg) => setNotice(msg || null)}
          onError={(msg) => setError(msg || null)}
        />
      )}
      {tab === "subscription" && token && tenantId && (
        <OrgSubscriptionTab
          token={token}
          tenantId={tenantId}
          onNotice={(msg) => setNotice(msg || null)}
          onError={(msg) => setError(msg || null)}
        />
      )}
      {tab === "intelligence" && token && tenantId && (
        <OrgIntelligenceTab
          token={token}
          tenantId={tenantId}
          properties={properties}
          onNotice={(msg) => setNotice(msg || null)}
          onError={(msg) => setError(msg || null)}
        />
      )}
    </PortalShell>
  );
}
