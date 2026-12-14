"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CreditCard,
  LayoutDashboard,
  ScrollText,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";

interface PlatformDashboard {
  kpis: {
    totalOrganisations: number;
    activeOrganisations: number;
    trialOrganisations: number;
    pendingOrganisations: number;
    suspendedOrganisations: number;
    totalProperties: number;
    totalUsers: number;
    activePlans: number;
    mrrInr: number;
    arrInr: number;
  };
}

interface OrgRow {
  id: string;
  name: string;
  slug: string;
  orgType: string;
  status: string;
  createdAt: string;
  _count: { properties: number; members: number };
  subscriptions: Array<{ status: string; plan: { name: string } }>;
}

interface PlanRow {
  id: string;
  code: string;
  name: string;
  basePriceInr: string;
  billingCycle: string;
  features: Array<{ featureKey: string; isEnabled: boolean; limitValue: number | null }>;
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  tenantId: string | null;
  actorId: string | null;
  createdAt: string;
}

const NAV: NavItem[] = [
  { id: "dashboard", label: "Platform Dashboard", icon: <LayoutDashboard size={16} /> },
  { id: "organisations", label: "Organisations", icon: <Building2 size={16} /> },
  { id: "plans", label: "Plans & Entitlements", icon: <CreditCard size={16} /> },
  { id: "audit", label: "Audit & Security", icon: <ScrollText size={16} /> },
];

export default function SuperAdminPage() {
  const router = useRouter();
  const { token, me, loading } = useSession();
  const [tab, setTab] = useState("dashboard");
  const [dashboard, setDashboard] = useState<PlatformDashboard | null>(null);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [audits, setAudits] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = async () => {
    if (!token) return;
    setError(null);
    try {
      const [dash, orgList, planList, auditList] = await Promise.all([
        apiRequest<PlatformDashboard>("/platform/dashboard", { token }),
        apiRequest<OrgRow[]>("/platform/organisations", { token }),
        apiRequest<PlanRow[]>("/platform/plans", { token }),
        apiRequest<AuditRow[]>("/platform/audit-logs?limit=40", { token }),
      ]);
      setDashboard(dash);
      setOrgs(orgList);
      setPlans(planList);
      setAudits(auditList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load platform data");
    }
  };

  useEffect(() => {
    if (!loading && !token) {
      router.push("/login");
    } else if (!loading && me && !me.user.isPlatformUser) {
      router.push("/org-admin");
    } else if (token && me?.user.isPlatformUser) {
      void loadData();
    }
  }, [loading, token, me?.user.isPlatformUser]);

  const updateOrgStatus = async (orgId: string, status: string) => {
    if (!token) return;
    setBusyId(orgId);
    try {
      await apiRequest(`/platform/organisations/${orgId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setBusyId(null);
    }
  };

  if (loading || !me) {
    return <main className="shell">Loading Super Admin Console...</main>;
  }

  const k = dashboard?.kpis;

  return (
    <PortalShell
      portalTitle="Super Admin — Facility360 Pvt. Ltd."
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="error-box">{error}</div>}

      {tab === "dashboard" && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ margin: 0 }}>SaaS Platform Overview</h2>
            <span className="badge badge-active">
              <Activity size={12} style={{ marginRight: 5 }} /> Live PostgreSQL Metrics
            </span>
          </div>

          <div className="grid-kpi">
            <div className="card">
              <div className="kpi-label">Total Organisations</div>
              <div className="kpi-value">{k?.totalOrganisations ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Active / Trial</div>
              <div className="kpi-value">
                {k?.activeOrganisations ?? 0} / {k?.trialOrganisations ?? 0}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Monthly Recurring (MRR)</div>
              <div className="kpi-value">₹{(k?.mrrInr ?? 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Annual Run Rate (ARR)</div>
              <div className="kpi-value">₹{(k?.arrInr ?? 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Total Properties</div>
              <div className="kpi-value">{k?.totalProperties ?? 0}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Total Users</div>
              <div className="kpi-value">{k?.totalUsers ?? 0}</div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Recent Customer Organisations</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Organisation</th>
                    <th>Type</th>
                    <th>Plan</th>
                    <th>Properties</th>
                    <th>Members</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orgs.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <strong>{o.name}</strong>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{o.slug}</div>
                      </td>
                      <td>{o.orgType}</td>
                      <td>{o.subscriptions[0]?.plan?.name ?? "None"}</td>
                      <td>{o._count.properties}</td>
                      <td>{o._count.members}</td>
                      <td>
                        <span
                          className={`badge ${
                            o.status === "ACTIVE"
                              ? "badge-active"
                              : o.status === "TRIAL"
                              ? "badge-trial"
                              : "badge-danger"
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === "organisations" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Organisation Lifecycle Management</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name / Slug</th>
                  <th>Type</th>
                  <th>Properties</th>
                  <th>Members</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.name}</strong>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{o.slug}</div>
                    </td>
                    <td>{o.orgType}</td>
                    <td>{o._count.properties}</td>
                    <td>{o._count.members}</td>
                    <td>
                      <span
                        className={`badge ${
                          o.status === "ACTIVE"
                            ? "badge-active"
                            : o.status === "TRIAL"
                            ? "badge-trial"
                            : "badge-danger"
                        }`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td style={{ display: "flex", gap: 6 }}>
                      {o.status !== "ACTIVE" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={busyId === o.id}
                          onClick={() => updateOrgStatus(o.id, "ACTIVE")}
                        >
                          Activate
                        </button>
                      )}
                      {o.status !== "SUSPENDED" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          disabled={busyId === o.id}
                          onClick={() => updateOrgStatus(o.id, "SUSPENDED")}
                        >
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "plans" && (
        <div className="grid-kpi">
          {plans.map((plan) => (
            <div className="card" key={plan.id}>
              <div style={{ fontSize: 11, color: "var(--accent)", fontWeight: 700 }}>{plan.code}</div>
              <h3 style={{ margin: "4px 0" }}>{plan.name}</h3>
              <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}>
                ₹{Number(plan.basePriceInr).toLocaleString("en-IN")}
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}> / {plan.billingCycle}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 12 }}>
                {plan.features.map((f) => (
                  <div key={f.featureKey} style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>{f.featureKey}</span>
                    <strong>{f.limitValue !== null ? `Limit: ${f.limitValue}` : "Enabled"}</strong>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "audit" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Platform Audit Trail</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Tenant ID</th>
                </tr>
              </thead>
              <tbody>
                {audits.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.createdAt).toLocaleString("en-IN")}</td>
                    <td>
                      <span className="badge">{a.action}</span>
                    </td>
                    <td>{a.entityType}</td>
                    <td style={{ fontFamily: "monospace", fontSize: 11 }}>{a.tenantId ?? "PLATFORM"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
