"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  Plus,
  ScrollText,
  ShieldCheck,
} from "lucide-react";
import { PlatformReviewPanel } from "../../components/PlatformReviewPanel";
import { PlatformGovernancePanel } from "../../components/PlatformGovernancePanel";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { resolvePostLoginRoute } from "../../lib/auth-routing";
import { PageLoader } from "../../components/ui";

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
    openSupportTickets: number;
    collectedSaaSRevenueInr: number;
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
  subscriptions: Array<{ status: string; currentPeriodEnd: string; plan: { id: string; name: string; code: string } }>;
  entitlements?: Array<{ featureKey: string; isEnabled: boolean; limitValue: number | null }>;
}

interface PlanRow {
  id: string;
  code: string;
  name: string;
  basePriceInr: string;
  billingCycle: string;
  features: Array<{ featureKey: string; isEnabled: boolean; limitValue: number | null }>;
}

interface SupportTicketRow {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  organisation: { id: string; name: string; slug: string };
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
  { id: "applications", label: "Applications & KYC", icon: <ShieldCheck size={16} /> },
  { id: "organisations", label: "Organisations & Billing", icon: <Building2 size={16} /> },
  { id: "plans", label: "Plans & Entitlements", icon: <CreditCard size={16} /> },
  { id: "support", label: "Support Desk", icon: <LifeBuoy size={16} /> },
  { id: "audit", label: "Audit & Security", icon: <ScrollText size={16} /> },
  { id: "governance", label: "Governance, Revenue & Support", icon: <ShieldCheck size={16} /> },
];

export default function SuperAdminPage() {
  const router = useRouter();
  const { token, me, loading } = useSession();
  const [tab, setTab] = useState("dashboard");

  // Deep-link support: /page?tab=<id> opens a specific tab (used by global search).
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t) setTab(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [dashboard, setDashboard] = useState<PlatformDashboard | null>(null);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [selectedSupportTicket, setSelectedSupportTicket] = useState<(SupportTicketRow & { comments?: Array<{ id: string; message: string; isStaffReply: boolean; createdAt: string }> }) | null>(null);
  const [supportReply, setSupportReply] = useState("");
  const [audits, setAudits] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [planForm, setPlanForm] = useState({
    code: "CUSTOM_PRO",
    name: "Custom Enterprise Pack",
    basePriceInr: 79999,
    billingCycle: "MONTHLY" as "MONTHLY" | "ANNUAL",
    propertyLimit: 250,
    whiteLabel: true,
  });

  const [entitlementForm, setEntitlementForm] = useState({
    organisationId: "",
    featureKey: "mod_white_label",
    isEnabled: true,
    limitValue: "",
  });

  const loadData = async () => {
    if (!token) return;
    setError(null);
    try {
      const [dash, orgList, planList, ticketList, auditList] = await Promise.all([
        apiRequest<PlatformDashboard>("/platform/dashboard", { token }),
        apiRequest<OrgRow[]>("/platform/organisations", { token }),
        apiRequest<PlanRow[]>("/platform/plans", { token }),
        apiRequest<SupportTicketRow[]>("/platform/support-tickets", { token }).catch(() => []),
        apiRequest<AuditRow[]>("/platform/audit-logs?limit=40", { token }),
      ]);
      setDashboard(dash);
      setOrgs(orgList);
      setPlans(planList);
      setTickets(ticketList);
      setAudits(auditList);
      if (!entitlementForm.organisationId && orgList[0]) {
        setEntitlementForm((prev) => ({ ...prev, organisationId: orgList[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load platform data");
    }
  };

  useEffect(() => {
    if (!loading && !token) {
      router.push("/login");
    } else if (!loading && me && !me.user.isPlatformUser) {
      router.push(resolvePostLoginRoute({ isPlatformUser: false, roles: me.roles }));
    } else if (token && me?.user.isPlatformUser) {
      void loadData();
    }
  }, [loading, token, me?.user.isPlatformUser]);

  const updateOrgStatus = async (orgId: string, status: string) => {
    if (!token) return;
    setBusyId(orgId);
    setNotice(null);
    try {
      await apiRequest(`/platform/organisations/${orgId}/status`, {
        method: "PATCH",
        token,
        body: { status },
      });
      setNotice(`Organisation status updated to ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setBusyId(null);
    }
  };

  const updateTenantSubscription = async (orgId: string, status: string) => {
    if (!token) return;
    setBusyId(orgId);
    setNotice(null);
    try {
      await apiRequest(`/platform/organisations/${orgId}/subscription`, {
        method: "PATCH",
        token,
        body: { status, periodDays: status === "TRIAL" ? 14 : 30 },
      });
      setNotice(`Subscription state set to ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Subscription update failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/platform/plans", {
        method: "POST",
        token,
        body: {
          code: planForm.code,
          name: planForm.name,
          billingCycle: planForm.billingCycle,
          basePriceInr: Number(planForm.basePriceInr),
          isPublic: true,
          features: [
            { featureKey: "mod_properties", isEnabled: true, limitValue: Number(planForm.propertyLimit) },
            { featureKey: "mod_white_label", isEnabled: planForm.whiteLabel, limitValue: null },
          ],
        },
      });
      setNotice(`Saved configurable plan ${planForm.code.toUpperCase()}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Plan save failed");
    }
  };

  const handleOverrideEntitlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !entitlementForm.organisationId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/platform/organisations/${entitlementForm.organisationId}/entitlements`, {
        method: "POST",
        token,
        body: {
          featureKey: entitlementForm.featureKey,
          isEnabled: entitlementForm.isEnabled,
          limitValue: entitlementForm.limitValue ? Number(entitlementForm.limitValue) : null,
        },
      });
      setNotice(`Entitlement override applied for ${entitlementForm.featureKey}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Entitlement override failed");
    }
  };

  const handleResolveTicket = async (ticketId: string) => {
    if (!token) return;
    setError(null);
    try {
      await apiRequest(`/platform/support-tickets/${ticketId}`, {
        method: "PATCH",
        token,
        body: {
          status: "RESOLVED",
          resolutionNotes: "Resolved by Facility360 Platform Engineering.",
        },
      });
      setNotice("Support ticket marked RESOLVED.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ticket update failed");
    }
  };

  if (loading || !me) {
    return <PageLoader label="Loading Super Admin Console…" />;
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
      {notice && <div className="success-box">{notice}</div>}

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
              <div className="kpi-label">Collected SaaS Revenue</div>
              <div className="kpi-value">₹{(k?.collectedSaaSRevenueInr ?? 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="card">
              <div className="kpi-label">Properties / Users</div>
              <div className="kpi-value">
                {k?.totalProperties ?? 0} / {k?.totalUsers ?? 0}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Open Support Tickets</div>
              <div className="kpi-value">{k?.openSupportTickets ?? 0}</div>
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
                    <th>Subscription</th>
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
                      <td>
                        <span className="badge">{o.subscriptions[0]?.status ?? "NONE"}</span>
                      </td>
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
          <h2 style={{ marginTop: 0 }}>Organisation &amp; Subscription Lifecycle</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name / Slug</th>
                  <th>Plan</th>
                  <th>Org Status</th>
                  <th>Subscription Status</th>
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
                    <td>{o.subscriptions[0]?.plan?.name ?? "None"}</td>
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
                    <td>
                      <span className="badge">{o.subscriptions[0]?.status ?? "NONE"}</span>
                    </td>
                    <td style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {o.status !== "ACTIVE" && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={busyId === o.id}
                          onClick={() => updateOrgStatus(o.id, "ACTIVE")}
                        >
                          Activate Org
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
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={busyId === o.id}
                        onClick={() => updateTenantSubscription(o.id, "ACTIVE")}
                      >
                        Set Sub Active
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={busyId === o.id}
                        onClick={() => updateTenantSubscription(o.id, "SUSPENDED_READONLY")}
                      >
                        Expire Sub
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "plans" && (
        <>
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
                      <strong>
                        {!f.isEnabled ? "Disabled" : f.limitValue !== null ? `Limit: ${f.limitValue}` : "Enabled"}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Create / Update Configurable Plan</h3>
              <form onSubmit={handleSavePlan} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <input className="input" required placeholder="Plan Code" value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })} />
                <input className="input" required placeholder="Plan Name" value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} />
                <div className="grid-2">
                  <input className="input" type="number" min={0} required placeholder="Base INR" value={planForm.basePriceInr} onChange={(e) => setPlanForm({ ...planForm, basePriceInr: Number(e.target.value) })} />
                  <input className="input" type="number" min={1} required placeholder="Property Limit" value={planForm.propertyLimit} onChange={(e) => setPlanForm({ ...planForm, propertyLimit: Number(e.target.value) })} />
                </div>
                <label style={{ display: "flex", gap: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={planForm.whiteLabel} onChange={(e) => setPlanForm({ ...planForm, whiteLabel: e.target.checked })} />
                  Include White-Label Branding
                </label>
                <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Save Plan</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Tenant Feature Entitlement Override</h3>
              <form onSubmit={handleOverrideEntitlement} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <select className="select" required value={entitlementForm.organisationId} onChange={(e) => setEntitlementForm({ ...entitlementForm, organisationId: e.target.value })}>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.slug})</option>)}
                </select>
                <select className="select" value={entitlementForm.featureKey} onChange={(e) => setEntitlementForm({ ...entitlementForm, featureKey: e.target.value })}>
                  <option value="mod_white_label">mod_white_label</option>
                  <option value="mod_properties">mod_properties</option>
                  <option value="max_users">max_users</option>
                  <option value="mod_ai_assistant">mod_ai_assistant</option>
                </select>
                <input className="input" type="number" placeholder="Optional numeric limit (blank = unlimited)" value={entitlementForm.limitValue} onChange={(e) => setEntitlementForm({ ...entitlementForm, limitValue: e.target.value })} />
                <label style={{ display: "flex", gap: 8, fontSize: 13 }}>
                  <input type="checkbox" checked={entitlementForm.isEnabled} onChange={(e) => setEntitlementForm({ ...entitlementForm, isEnabled: e.target.checked })} />
                  Feature Enabled
                </label>
                <button type="submit" className="btn btn-primary btn-sm">Apply Entitlement Override</button>
              </form>
            </div>
          </div>
        </>
      )}

      {tab === "applications" && (
        <PlatformReviewPanel onMutated={() => void loadData()} />
      )}

      {tab === "support" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Global Customer Support Queue</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ticket #</th>
                  <th>Organisation</th>
                  <th>Subject &amp; Category</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td style={{ fontFamily: "monospace" }}>{t.ticketNumber}</td>
                    <td>{t.organisation.name}</td>
                    <td>
                      <strong>{t.subject}</strong>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{t.category}</div>
                    </td>
                    <td><span className="badge">{t.priority}</span></td>
                    <td><span className="badge badge-trial">{t.status}</span></td>
                    <td>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={async () => {
                            if (!token) return;
                            try {
                              const detail = await apiRequest<NonNullable<typeof selectedSupportTicket>>(`/platform/support-tickets/${t.id}`, { token });
                              setSelectedSupportTicket(detail);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : "Failed to load ticket");
                            }
                          }}
                        >
                          View
                        </button>
                        {t.status !== "RESOLVED" && t.status !== "CLOSED" && (
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => handleResolveTicket(t.id)}>
                            Resolve
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {tickets.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ color: "var(--text-muted)" }}>No tenant support tickets filed yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {selectedSupportTicket && (
            <div style={{ marginTop: 16, padding: 14, border: "1px solid var(--accent)", borderRadius: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0 }}>{selectedSupportTicket.ticketNumber} — {selectedSupportTicket.subject}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setSelectedSupportTicket(null)}>Close</button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, margin: "10px 0" }}>
                {(selectedSupportTicket.comments ?? []).map((c) => (
                  <div key={c.id} style={{ padding: 8, background: "var(--surface-2)", borderRadius: 6, fontSize: 13 }}>
                    <strong>{c.isStaffReply ? "Platform Support" : "Customer"}:</strong> {c.message}
                  </div>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!token || !supportReply.trim()) return;
                  try {
                    await apiRequest(`/platform/support-tickets/${selectedSupportTicket.id}/comments`, {
                      method: "POST",
                      token,
                      body: { message: supportReply.trim() },
                    });
                    setSupportReply("");
                    const refreshed = await apiRequest<NonNullable<typeof selectedSupportTicket>>(`/platform/support-tickets/${selectedSupportTicket.id}`, { token });
                    setSelectedSupportTicket(refreshed);
                    setNotice("Reply sent.");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Failed to send reply");
                  }
                }}
                style={{ display: "flex", gap: 8 }}
              >
                <input className="input" placeholder="Reply to tenant support ticket..." value={supportReply} onChange={(e) => setSupportReply(e.target.value)} />
                <button type="submit" className="btn btn-sm btn-primary">Send Reply</button>
              </form>
            </div>
          )}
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
      {tab === "governance" && <PlatformGovernancePanel />}
    </PortalShell>
  );
}
