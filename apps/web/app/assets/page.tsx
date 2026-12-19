"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ClipboardCheck,
  Cpu,
  DollarSign,
  QrCode,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { PortalShell, NavItem } from "../../components/PortalShell";
import { apiRequest } from "../../lib/api";
import { useSession } from "../../lib/session";
import { PortalGuard, hasAnyPerm } from "../../components/PortalGuard";
import { PageLoader, ResponsiveTable } from "../../components/ui";

const NAV: NavItem[] = [
  { id: "dashboard", label: "Asset Dashboard", icon: <Activity size={16} /> },
  { id: "register", label: "Asset Register", icon: <Cpu size={16} /> },
  { id: "detail", label: "Asset Detail & Lifecycle", icon: <ShieldCheck size={16} /> },
  { id: "movements", label: "Movements & Bulk", icon: <Truck size={16} /> },
  { id: "audits", label: "Audits & Disposal", icon: <ClipboardCheck size={16} /> },
  { id: "financials", label: "Depreciation & Insurance", icon: <DollarSign size={16} /> },
];

export default function AssetsWorkspacePage() {
  const router = useRouter();
  const { token, tenantId, me, loading } = useSession();
  const [tab, setTab] = useState("dashboard");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [dashboard, setDashboard] = useState<{
    totalAssets: number;
    byLifecycle: Record<string, number>;
    expiringWarranties: number;
    expiringAmcs: number;
    overdueCalibrations: number;
  } | null>(null);
  const [assets, setAssets] = useState<Array<{ id: string; assetCode: string | null; name: string; category: string; qrToken: string; locationLabel: string; condition: string; lifecycleStatus: string }>>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [detail, setDetail] = useState<{
    id: string;
    assetCode: string | null;
    name: string;
    category: string;
    locationLabel: string;
    lifecycleStatus: string;
    condition: string;
    qrToken: string;
    acquisitionCostInr?: string | null;
    movements?: Array<{ id: string; status: string; toLocation: string | null }>;
    warranties?: Array<{ id: string; provider: string; status: string; endAt: string }>;
    calibrations?: Array<{ id: string; status: string; nextDueAt: string | null }>;
    depreciation?: Array<{ id: string; method: string; netBookValueInr: string }>;
  } | null>(null);
  const [labelPreview, setLabelPreview] = useState<{ labelText: string; qrToken: string; propertyName: string } | null>(null);
  const [properties, setProperties] = useState<Array<{ id: string; name: string }>>([]);
  const [condForm, setCondForm] = useState({ condition: "GOOD", observations: "" });
  const [ownForm, setOwnForm] = useState({ ownerType: "ORGANISATION", ownerName: "" });
  const [moveForm, setMoveForm] = useState({ toPropertyId: "", toLocation: "", reason: "" });
  const [insForm, setInsForm] = useState({ provider: "", policyRef: "", insuredValueInr: "" });
  const [repForm, setRepForm] = useState({ reason: "", estimatedCostInr: "" });

  const canFinance = Boolean(me?.permissions.includes("fin:ledger:view_financial"));

  const loadAll = async () => {
    if (!token || !tenantId) return;
    setError(null);
    const loadErrors: string[] = [];
    const guard = <T,>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
      p.catch((err) => {
        loadErrors.push(`${label} (${err instanceof Error ? err.message : "failed"})`);
        return fallback;
      });

    const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    const [dashRes, listRes, propRes] = await Promise.all([
      guard("Dashboard", apiRequest<typeof dashboard>("/assets/dashboard", { token, tenantId }), null),
      guard("Register", apiRequest<{ items: typeof assets; total: number }>(`/assets${q}`, { token, tenantId }), { items: [], total: 0 }),
      guard("Properties", apiRequest<typeof properties>("/properties", { token, tenantId }), []),
    ]);
    setDashboard(dashRes);
    setAssets(listRes.items);
    setProperties(propRes);
    if (!selectedId && listRes.items[0]?.id) {
      setSelectedId(listRes.items[0].id);
    }
    if (loadErrors.length > 0) setError(`Some sections failed to load: ${loadErrors.join("; ")}`);
  };

  const loadDetail = async (assetId: string) => {
    if (!token || !tenantId || !assetId) return;
    try {
      const [d, lbl] = await Promise.all([
        apiRequest<typeof detail>(`/assets/${assetId}`, { token, tenantId }),
        apiRequest<typeof labelPreview>(`/assets/${assetId}/label`, { token, tenantId }),
      ]);
      setDetail(d);
      setLabelPreview(lbl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load asset detail");
    }
  };

  useEffect(() => {
    if (!loading && !token) {
      router.replace("/login");
      return;
    }
    if (token && tenantId && me && hasAnyPerm(me, ["ops:assets:read", "ops:assets:manage"])) void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, token, tenantId, me]);

  useEffect(() => {
    if (token && tenantId && selectedId && me && hasAnyPerm(me, ["ops:assets:read", "ops:assets:manage"])) void loadDetail(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, token, tenantId, me]);

  const runAction = async (fn: () => Promise<unknown>, okMsg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      await loadAll();
      if (selectedId) await loadDetail(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  if (loading || !me) return <PageLoader label="Loading Enterprise Asset Management…" />;

  if (!hasAnyPerm(me, ["ops:assets:read", "ops:assets:manage"])) {
    return (
      <PortalGuard
        requiredAnyPermissions={["ops:assets:read", "ops:assets:manage"]}
        title="Asset Management Restricted"
        description="The Enterprise Asset Management console requires asset read or management permissions."
      >
        <div />
      </PortalGuard>
    );
  }

  return (
    <PortalShell
      portalTitle="Enterprise Asset Management"
      navItems={NAV}
      activeTab={tab}
      onTabChange={setTab}
    >
      {error && <div className="error-box" style={{ marginBottom: 12 }}>{error}</div>}
      {notice && <div className="success-box" style={{ marginBottom: 12 }}>{notice}</div>}

      {tab === "dashboard" && (
        <div className="grid-3">
          <div className="card">
            <div className="muted">Total Registered Assets</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{dashboard?.totalAssets ?? assets.length}</div>
          </div>
          <div className="card">
            <div className="muted">Expiring Warranties / AMCs</div>
            <div style={{ fontSize: 20, fontWeight: 600 }}>
              {dashboard?.expiringWarranties ?? 0} Warranties · {dashboard?.expiringAmcs ?? 0} AMCs
            </div>
          </div>
          <div className="card">
            <div className="muted">Overdue Calibrations</div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{dashboard?.overdueCalibrations ?? 0}</div>
          </div>
        </div>
      )}

      {tab === "register" && (
        <div style={{ display: "grid", gap: 12 }}>
          <div className="card" style={{ display: "flex", gap: 8 }}>
            <input className="input" placeholder="Search asset code, name, category…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <button type="button" className="btn btn-primary" onClick={() => void loadAll()}>Search</button>
          </div>
          <div className="card">
            <ResponsiveTable
              rows={assets}
              rowKey={(a) => a.id}
              emptyMessage="No assets found."
              columns={[
                { key: "code", label: "Code", primary: true, render: (a) => <span style={{ fontFamily: "monospace" }}>{a.assetCode ?? "—"}</span> },
                { key: "name", label: "Name", render: (a) => a.name },
                { key: "cat", label: "Category", render: (a) => a.category },
                { key: "loc", label: "Location", render: (a) => a.locationLabel },
                { key: "status", label: "Status", render: (a) => <span className="badge badge-active">{a.lifecycleStatus}</span> },
                {
                  key: "inspect",
                  label: "Inspect",
                  render: (a) => (
                    <button type="button" className="btn btn-sm" onClick={() => { setSelectedId(a.id); setTab("detail"); }}>
                      Open Detail
                    </button>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === "detail" && (
        <div style={{ display: "grid", gap: 14 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{detail ? `${detail.assetCode ?? ""} · ${detail.name}` : "Select an asset"}</h3>
            {detail && (
              <div style={{ display: "grid", gap: 8 }}>
                <div><strong>Category:</strong> {detail.category} · <strong>Location:</strong> {detail.locationLabel}</div>
                <div><strong>Lifecycle:</strong> {detail.lifecycleStatus} · <strong>Condition:</strong> {detail.condition}</div>
                {labelPreview && (
                  <div className="card" style={{ background: "#0b1120", padding: 10 }}>
                    <QrCode size={16} /> <strong>Printable Label:</strong> {labelPreview.labelText} ({labelPreview.propertyName}) · Token: <code>{labelPreview.qrToken}</code>
                  </div>
                )}
              </div>
            )}
          </div>
          {detail && (
            <div className="grid-2">
              <form
                className="card"
                style={{ display: "grid", gap: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(() => apiRequest(`/assets/${detail.id}/condition-assessments`, { method: "POST", token, tenantId, body: condForm }), "Condition assessment recorded.");
                }}
              >
                <h4 style={{ margin: 0 }}>Record Condition Assessment</h4>
                <select className="select" value={condForm.condition} onChange={(e) => setCondForm({ ...condForm, condition: e.target.value })}>
                  {["NEW", "EXCELLENT", "GOOD", "FAIR", "POOR", "CRITICAL", "UNUSABLE"].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input className="input" placeholder="Observations" value={condForm.observations} onChange={(e) => setCondForm({ ...condForm, observations: e.target.value })} />
                <button type="submit" className="btn btn-primary">Save Assessment</button>
              </form>
              <form
                className="card"
                style={{ display: "grid", gap: 8 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(() => apiRequest(`/assets/${detail.id}/ownership`, { method: "POST", token, tenantId, body: ownForm }), "Asset ownership recorded.");
                }}
              >
                <h4 style={{ margin: 0 }}>Record Asset Ownership</h4>
                <select className="select" value={ownForm.ownerType} onChange={(e) => setOwnForm({ ...ownForm, ownerType: e.target.value })}>
                  {["ORGANISATION", "CLIENT", "VENDOR", "EMPLOYEE", "OTHER"].map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
                <input className="input" placeholder="Owner Name" value={ownForm.ownerName} onChange={(e) => setOwnForm({ ...ownForm, ownerName: e.target.value })} />
                <button type="submit" className="btn btn-primary">Save Ownership</button>
              </form>
            </div>
          )}
        </div>
      )}

      {tab === "movements" && (
        <div style={{ display: "grid", gap: 14 }}>
          {detail && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiRequest("/assets/movements/bulk", { method: "POST", token, tenantId, body: { assetIds: [detail.id], toPropertyId: moveForm.toPropertyId, toLocation: moveForm.toLocation, reason: moveForm.reason } }),
                  "Movement requested."
                );
              }}
            >
              <select className="select" value={moveForm.toPropertyId} onChange={(e) => setMoveForm({ ...moveForm, toPropertyId: e.target.value })} required>
                <option value="">Destination Property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input className="input" placeholder="Destination Location" value={moveForm.toLocation} onChange={(e) => setMoveForm({ ...moveForm, toLocation: e.target.value })} />
              <input className="input" placeholder="Reason" value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })} />
              <button type="submit" className="btn btn-primary">Request Movement</button>
            </form>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Asset Movements</h3>
            <ResponsiveTable
              rows={detail?.movements ?? []}
              rowKey={(m) => m.id}
              emptyMessage="No movements recorded for selected asset."
              columns={[
                { key: "loc", label: "Destination", primary: true, render: (m) => m.toLocation ?? "—" },
                { key: "status", label: "Status", render: (m) => <span className="badge">{m.status}</span> },
              ]}
            />
          </div>
        </div>
      )}

      {tab === "audits" && (
        <div style={{ display: "grid", gap: 14 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Warranties &amp; Calibrations</h3>
            <div>Warranties: {detail?.warranties?.length ?? 0} · Calibrations: {detail?.calibrations?.length ?? 0}</div>
          </div>
          {detail && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiRequest(`/assets/${detail.id}/replacement-proposals`, { method: "POST", token, tenantId, body: { reason: repForm.reason, estimatedCostInr: repForm.estimatedCostInr ? Number(repForm.estimatedCostInr) : undefined } }),
                  "Replacement proposal submitted."
                );
              }}
            >
              <input className="input" placeholder="Replacement Reason" value={repForm.reason} onChange={(e) => setRepForm({ ...repForm, reason: e.target.value })} required />
              <input className="input" type="number" placeholder="Est. Cost (INR)" value={repForm.estimatedCostInr} onChange={(e) => setRepForm({ ...repForm, estimatedCostInr: e.target.value })} />
              <button type="submit" className="btn btn-primary">Propose Replacement</button>
            </form>
          )}
        </div>
      )}

      {tab === "financials" && (
        <div style={{ display: "grid", gap: 14 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Depreciation &amp; Valuation</h3>
            {!canFinance ? (
              <div className="error-box">Asset financial valuation and depreciation schedules require finance permission (`fin:ledger:view_financial`).</div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                <div>Acquisition Cost: {detail?.acquisitionCostInr ? `₹${detail.acquisitionCostInr}` : "Not recorded"}</div>
                {detail && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/assets/${detail.id}/depreciation`, { method: "POST", token, tenantId, body: { method: "STRAIGHT_LINE", capitalizedCostInr: Number(detail.acquisitionCostInr ?? 0), usefulLifeMonths: 60, residualValueInr: 0, startAt: new Date().toISOString() } }),
                        "Depreciation schedule generated."
                      )
                    }
                  >
                    Generate Straight-Line Schedule
                  </button>
                )}
              </div>
            )}
          </div>
          {canFinance && detail && (
            <form
              className="card"
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  () => apiRequest(`/assets/${detail.id}/insurance`, { method: "POST", token, tenantId, body: { provider: insForm.provider, policyRef: insForm.policyRef, insuredValueInr: insForm.insuredValueInr ? Number(insForm.insuredValueInr) : undefined } }),
                  "Insurance policy added."
                );
              }}
            >
              <input className="input" placeholder="Insurance Provider" value={insForm.provider} onChange={(e) => setInsForm({ ...insForm, provider: e.target.value })} required />
              <input className="input" placeholder="Policy Reference" value={insForm.policyRef} onChange={(e) => setInsForm({ ...insForm, policyRef: e.target.value })} required />
              <input className="input" type="number" placeholder="Insured Value (INR)" value={insForm.insuredValueInr} onChange={(e) => setInsForm({ ...insForm, insuredValueInr: e.target.value })} />
              <button type="submit" className="btn btn-primary">Add Insurance</button>
            </form>
          )}
        </div>
      )}
    </PortalShell>
  );
}
