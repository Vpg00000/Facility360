"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";
import { ResponsiveTable } from "./ui";

export function PlatformGovernancePanel() {
  const { token } = useSession();
  const [revenue, setRevenue] = useState<any>(null);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [dunning, setDunning] = useState<any>({ failedTransactions: [], dunningAttempts: [] });
  const [supportReqs, setSupportReqs] = useState<any[]>([]);
  const [flags, setFlags] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [backups, setBackups] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [couponCode, setCouponCode] = useState("");
  const [couponPct, setCouponPct] = useState(15);
  const [flagKey, setFlagKey] = useState("");
  const [flagName, setFlagName] = useState("");
  const [flagRollout, setFlagRollout] = useState(25);
  const [incTitle, setIncTitle] = useState("");
  const [incService, setIncService] = useState("API");

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [rev, cpns, dun, sup, flgs, incs, bks] = await Promise.all([
        apiRequest<any>("/platform/governance/revenue", { token }).catch(() => null),
        apiRequest<any[]>("/platform/governance/coupons", { token }).catch(() => []),
        apiRequest<any>("/platform/governance/dunning", { token }).catch(() => ({ failedTransactions: [], dunningAttempts: [] })),
        apiRequest<any[]>("/platform/governance/support-access", { token }).catch(() => []),
        apiRequest<any[]>("/platform/governance/feature-flags", { token }).catch(() => []),
        apiRequest<any[]>("/platform/governance/incidents", { token }).catch(() => []),
        apiRequest<any[]>("/platform/governance/backups", { token }).catch(() => []),
      ]);
      setRevenue(rev);
      setCoupons(cpns ?? []);
      setDunning(dun ?? { failedTransactions: [], dunningAttempts: [] });
      setSupportReqs(sup ?? []);
      setFlags(flgs ?? []);
      setIncidents(incs ?? []);
      setBackups(bks ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load platform governance");
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, msg: string) => {
    setError(null);
    setStatusMsg(null);
    try {
      await fn();
      setStatusMsg(msg);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {error && <div className="card" style={{ borderColor: "#ef4444", color: "#b91c1c" }}>{error}</div>}
      {statusMsg && <div className="card" style={{ borderColor: "#10b981", color: "#047857" }}>{statusMsg}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
        <div className="card"><div className="text-muted">Platform MRR</div><div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(revenue?.mrrInr ?? 0).toLocaleString("en-IN")}</div></div>
        <div className="card"><div className="text-muted">Platform ARR</div><div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(revenue?.arrInr ?? 0).toLocaleString("en-IN")}</div></div>
        <div className="card"><div className="text-muted">Confirmed Collections</div><div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(revenue?.confirmedCollectionsInr ?? 0).toLocaleString("en-IN")}</div></div>
        <div className="card"><div className="text-muted">Failed Payments</div><div style={{ fontSize: 22, fontWeight: 700 }}>{revenue?.failedPaymentsCount ?? dunning.failedTransactions?.length ?? 0}</div></div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>SaaS Coupons &amp; Promotions ({coupons.length})</h3>
        <form
          style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/platform/governance/coupons", {
                method: "POST",
                token,
                body: { code: couponCode, discountType: "PERCENTAGE", discountValue: Number(couponPct) },
              });
              setCouponCode("");
            }, "Created SaaS coupon");
          }}
        >
          <input className="input" placeholder="Coupon Code (e.g. LAUNCH20)" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} required />
          <input className="input" type="number" min={1} max={100} value={couponPct} onChange={(e) => setCouponPct(Number(e.target.value))} required />
          <button type="submit" className="btn btn-primary btn-sm">+ Create Coupon</button>
        </form>
        <ResponsiveTable<any>
          rows={coupons}
          rowKey={(r) => r.id}
          emptyMessage="No coupons configured."
          columns={[
            { key: "code", label: "Code", render: (r) => <code>{r.code}</code> },
            { key: "val", label: "Discount", render: (r) => `${r.discountValue}${r.discountType === "PERCENTAGE" ? "%" : " INR"}` },
            { key: "cnt", label: "Redemptions", render: (r) => r.redemptionCount },
            { key: "act", label: "Active", render: (r) => (r.isActive ? "Yes" : "No") },
          ]}
        />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Controlled Customer Support Access ({supportReqs.length})</h3>
        <ResponsiveTable<any>
          rows={supportReqs}
          rowKey={(r) => r.id}
          emptyMessage="No support access requests."
          columns={[
            { key: "org", label: "Organisation", render: (r) => r.organisation?.name ?? r.tenantId },
            { key: "scope", label: "Scope", render: (r) => r.scope },
            { key: "reason", label: "Reason", render: (r) => r.reason },
            { key: "st", label: "Status", render: (r) => r.status },
            {
              key: "act",
              label: "Governance",
              render: (r) => (
                <div style={{ display: "flex", gap: 6 }}>
                  {r.status === "PENDING" && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction(() => apiRequest(`/platform/governance/support-access/${r.id}/decide`, { method: "POST", token, body: { decision: "APPROVED" } }).then(() => undefined), "Approved support access")}>Approve</button>
                  )}
                  {r.status === "ACTIVE" && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction(() => apiRequest(`/platform/governance/support-access/${r.id}/revoke`, { method: "POST", token }).then(() => undefined), "Revoked support access")}>Revoke</button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Platform Feature Flags ({flags.length})</h3>
        <form
          style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/platform/governance/feature-flags", {
                method: "POST",
                token,
                body: { flagKey, name: flagName, rolloutPercent: Number(flagRollout) },
              });
              setFlagKey("");
              setFlagName("");
            }, "Saved feature flag");
          }}
        >
          <input className="input" placeholder="flag_key" value={flagKey} onChange={(e) => setFlagKey(e.target.value)} required />
          <input className="input" placeholder="Display Name" value={flagName} onChange={(e) => setFlagName(e.target.value)} required />
          <input className="input" type="number" min={0} max={100} value={flagRollout} onChange={(e) => setFlagRollout(Number(e.target.value))} />
          <button type="submit" className="btn btn-primary btn-sm">+ Save Flag</button>
        </form>
        <ResponsiveTable<any>
          rows={flags}
          rowKey={(r) => r.id}
          emptyMessage="No feature flags defined."
          columns={[
            { key: "key", label: "Flag Key", render: (r) => <code>{r.flagKey}</code> },
            { key: "name", label: "Name", render: (r) => r.name },
            { key: "roll", label: "Rollout %", render: (r) => `${r.rolloutPercent}%` },
            { key: "def", label: "Default", render: (r) => (r.defaultEnabled ? "ON" : "OFF") },
          ]}
        />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Platform Incidents ({incidents.length}) · Backups ({backups.length})</h3>
        <form
          style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/platform/governance/incidents", {
                method: "POST",
                token,
                body: { title: incTitle, affectedService: incService, severity: "HIGH" },
              });
              setIncTitle("");
            }, "Logged platform incident");
          }}
        >
          <input className="input" placeholder="Incident Title" value={incTitle} onChange={(e) => setIncTitle(e.target.value)} required />
          <input className="input" placeholder="Affected Service" value={incService} onChange={(e) => setIncService(e.target.value)} required />
          <button type="submit" className="btn btn-primary btn-sm">+ Log Incident</button>
        </form>
        <ResponsiveTable<any>
          rows={incidents}
          rowKey={(r) => r.id}
          emptyMessage="No active platform incidents."
          columns={[
            { key: "num", label: "Incident #", render: (r) => r.incidentNumber },
            { key: "title", label: "Title", render: (r) => r.title },
            { key: "svc", label: "Service", render: (r) => r.affectedService },
            { key: "st", label: "Status", render: (r) => r.status },
            {
              key: "act",
              label: "Action",
              render: (r) =>
                r.status !== "RESOLVED" && r.status !== "CLOSED" ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      void runAction(
                        () => apiRequest(`/platform/governance/incidents/${r.id}/status`, { method: "POST", token, body: { status: "RESOLVED" } }).then(() => undefined),
                        `Resolved incident ${r.incidentNumber}`,
                      )
                    }
                  >
                    Resolve
                  </button>
                ) : (
                  <span>Resolved</span>
                ),
            },
          ]}
        />
      </div>
    </div>
  );
}
