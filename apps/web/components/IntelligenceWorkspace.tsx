"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { useSession } from "../lib/session";
import { ResponsiveTable } from "./ui";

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
    <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}>
      <div className="card" style={{ width: "100%", maxWidth: 580, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function IntelligenceWorkspace({ activeSection }: { activeSection: string }) {
  const { token, tenantId } = useSession();
  const [overview, setOverview] = useState<any>(null);
  const [maintStats, setMaintStats] = useState<any>(null);
  const [searchQ, setSearchQ] = useState("");
  const [searchGroups, setSearchGroups] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [inbox, setInbox] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [templates, setTemplates] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [reportResult, setReportResult] = useState<any>(null);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [automations, setAutomations] = useState<any[]>([]);
  const [executions, setExecutions] = useState<any[]>([]);
  const [approvals, setApprovals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [tplModal, setTplModal] = useState(false);
  const [tplForm, setTplForm] = useState({ code: "WO_ALERT", name: "Work Order Alert", notificationType: "MAINTENANCE", channel: "IN_APP", language: "hi", subject: "कार्य आदेश सूचना {{woNumber}}", body: "प्रिय {{userName}}, कार्य आदेश {{woNumber}} अपडेट हुआ है।" });

  const [rptModal, setRptModal] = useState(false);
  const [rptForm, setRptForm] = useState({ name: "Work Orders by Status", dataSource: "WORK_ORDERS", groupByField: "status", chartType: "BAR" });

  const [autoModal, setAutoModal] = useState(false);
  const [autoForm, setAutoForm] = useState({ name: "Critical WO Escalation", triggerEvent: "WORK_ORDER_SLA_AT_RISK", sourceModule: "MAINTENANCE", actionType: "ESCALATE_RECORD", requiresApproval: false });

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [ov, ms, ch, inb, uc, tpls, dels, rpts, schs, autos, execs, apprs] = await Promise.all([
        apiRequest<any>("/analytics/overview", { token, tenantId }).catch(() => null),
        apiRequest<any>("/analytics/maintenance-assets", { token, tenantId }).catch(() => null),
        apiRequest<any[]>("/communication/channels", { token, tenantId }).catch(() => []),
        apiRequest<{ items: any[]; unreadCount?: number } | any[]>("/notifications", { token, tenantId }).catch(() => []),
        apiRequest<any>("/communication/unread-count", { token, tenantId }).catch(() => ({ unread: 0 })),
        apiRequest<any[]>("/communication/templates", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/communication/delivery-history", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/analytics/reports", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/analytics/report-schedules", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/automations", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/automations/executions", { token, tenantId }).catch(() => []),
        apiRequest<any[]>("/automations/approvals", { token, tenantId }).catch(() => []),
      ]);
      setOverview(ov);
      setMaintStats(ms);
      setChannels(ch ?? []);
      setInbox(Array.isArray(inb) ? inb : inb?.items ?? []);
      setUnreadCount(uc?.unread ?? 0);
      setTemplates(tpls ?? []);
      setDeliveries(dels ?? []);
      setReports(rpts ?? []);
      setSchedules(schs ?? []);
      setAutomations(autos ?? []);
      setExecutions(execs ?? []);
      setApprovals(apprs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load intelligence workspace");
    } finally {
      setLoading(false);
    }
  }, [token, tenantId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setError(null);
    setStatusMessage(null);
    try {
      await fn();
      setStatusMessage(successText);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    }
  };

  if (loading) return <div className="card">Loading intelligence, BI &amp; automation engine...</div>;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {error && <div className="card" style={{ borderColor: "#ef4444", color: "#b91c1c" }}>{error}</div>}
      {statusMessage && <div className="card" style={{ borderColor: "#10b981", color: "#047857" }}>{statusMessage}</div>}

      {activeSection === "overview" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Universal Permission-Aware Search</h3>
            <form
              style={{ display: "flex", gap: 8 }}
              onSubmit={(e) => {
                e.preventDefault();
                void (async () => {
                  const res = await apiRequest<{ groups: any[] }>(`/search?q=${encodeURIComponent(searchQ)}`, { token, tenantId });
                  setSearchGroups(res.groups ?? []);
                })();
              }}
            >
              <input className="input" style={{ flex: 1 }} placeholder="Search properties, work orders, assets, documents, contracts, meters..." value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
              <button type="submit" className="btn btn-primary">Search</button>
            </form>
            {searchGroups.length > 0 && (
              <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
                {searchGroups.map((g) => (
                  <div key={g.type} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 8 }}>
                    <strong>{g.label} ({g.items.length})</strong>
                    {g.items.map((item: any) => (
                      <div key={item.id} style={{ fontSize: 13, marginTop: 4 }}>{item.title} — <span className="text-muted">{item.subtitle}</span></div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 12 }}>
            <div className="card"><div className="text-muted">Properties</div><div style={{ fontSize: 22, fontWeight: 700 }}>{overview?.operations?.properties ?? 0}</div></div>
            <div className="card"><div className="text-muted">Active Contracts</div><div style={{ fontSize: 22, fontWeight: 700 }}>{overview?.operations?.activeContracts ?? 0}</div></div>
            <div className="card"><div className="text-muted">Open Work Orders</div><div style={{ fontSize: 22, fontWeight: 700 }}>{overview?.operations?.openWorkOrders ?? 0}</div></div>
            <div className="card"><div className="text-muted">MTTR (Hours)</div><div style={{ fontSize: 22, fontWeight: 700 }}>{maintStats?.mttrHours ?? "—"}</div></div>
            <div className="card"><div className="text-muted">Accrual Invoiced</div><div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(overview?.financial?.invoicedAccrualInr ?? 0).toLocaleString()}</div></div>
            <div className="card"><div className="text-muted">Cash Collected</div><div style={{ fontSize: 22, fontWeight: 700 }}>₹{Number(overview?.financial?.cashCollectedInr ?? 0).toLocaleString()}</div></div>
          </div>
        </>
      )}

      {activeSection === "communications" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Channel Provider Readiness</h3>
            <ResponsiveTable<any>
              rows={channels}
              rowKey={(r) => r.channel}
              emptyMessage="No channels found."
              columns={[
                { key: "ch", label: "Channel", render: (r) => r.channel },
                { key: "prov", label: "Provider", render: (r) => r.provider },
                { key: "st", label: "Status", render: (r) => r.status },
              ]}
            />
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Notification Inbox ({inbox.length} · Unread: {unreadCount})</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTplModal(true)}>+ New Template ({templates.length})</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction(() => apiRequest("/notifications/read-all", { method: "POST", token, tenantId }).then(() => undefined), "Marked all notifications read")}>Mark All Read</button>
              </div>
            </div>
            <ResponsiveTable<any>
              rows={inbox}
              rowKey={(r) => r.id}
              emptyMessage="No notifications in inbox."
              columns={[
                { key: "cat", label: "Category", render: (r) => r.category },
                { key: "title", label: "Title", render: (r) => r.title },
                { key: "read", label: "Status", render: (r) => (r.isRead ? "READ" : "UNREAD") },
                {
                  key: "act",
                  label: "Action",
                  render: (r) =>
                    !r.isRead ? (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction(() => apiRequest(`/notifications/${r.id}/read`, { method: "PATCH", token, tenantId }).then(() => undefined), "Marked read")}>Mark Read</button>
                    ) : (
                      <span>Read</span>
                    ),
                },
              ]}
            />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Transactional Outbox Deliveries ({deliveries.length})</h3>
            <ResponsiveTable<any>
              rows={deliveries}
              rowKey={(r) => r.id}
              emptyMessage="No outbox events recorded."
              columns={[
                { key: "ch", label: "Channel", render: (r) => r.channel },
                { key: "lang", label: "Lang", render: (r) => r.language },
                { key: "title", label: "Title", render: (r) => r.title },
                { key: "st", label: "Delivery Status", render: (r) => r.deliveryStatus },
              ]}
            />
          </div>
        </>
      )}

      {activeSection === "reports" && (
        <>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Custom Report Builder ({reports.length}) · Schedules ({schedules.length})</h3>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setRptModal(true)}>+ New Report</button>
            </div>
            <ResponsiveTable<any>
              rows={reports}
              rowKey={(r) => r.id}
              emptyMessage="No custom reports saved yet."
              columns={[
                { key: "name", label: "Report Name", render: (r) => r.name },
                { key: "ds", label: "Data Source", render: (r) => r.dataSource },
                { key: "chart", label: "Chart", render: (r) => r.chartType },
                {
                  key: "actions",
                  label: "Actions",
                  render: (r) => (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          void runAction(async () => {
                            const res = await apiRequest<any>(`/analytics/reports/${r.id}/run`, { method: "POST", token, tenantId });
                            setReportResult(res);
                          }, `Executed report "${r.name}"`)
                        }
                      >
                        Run
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/analytics/reports/${r.id}/schedule`, { method: "POST", token, tenantId, body: { frequency: "WEEKLY" } }).then(() => undefined),
                            `Scheduled weekly report "${r.name}"`,
                          )
                        }
                      >
                        Schedule
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </div>

          {reportResult && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Report Output: {reportResult.report?.name} (Freshness: {reportResult.execution?.freshness})</h3>
              <ResponsiveTable<any>
                rows={reportResult.groups ?? []}
                rowKey={(r) => r.group}
                emptyMessage="No rows matched."
                columns={[
                  { key: "grp", label: "Group", render: (r) => r.group },
                  { key: "cnt", label: "Count", render: (r) => r.count },
                  { key: "sum", label: "Total (INR)", render: (r) => (r.totalInr !== undefined ? `₹${r.totalInr}` : "—") },
                ]}
              />
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Scheduled Reports ({schedules.length})</h3>
            <ResponsiveTable<any>
              rows={schedules}
              rowKey={(r) => r.id}
              emptyMessage="No scheduled reports configured."
              columns={[
                { key: "rpt", label: "Report", render: (r) => r.report?.name ?? r.reportId },
                { key: "freq", label: "Frequency", render: (r) => r.frequency },
                { key: "ch", label: "Channel", render: (r) => r.channel },
                {
                  key: "exec",
                  label: "Action",
                  render: (r) => (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        void runAction(
                          () => apiRequest(`/analytics/report-schedules/${r.id}/execute`, { method: "POST", token, tenantId }).then(() => undefined),
                          `Executed scheduled report with recipient revalidation`,
                        )
                      }
                    >
                      Execute Now
                    </button>
                  ),
                },
              ]}
            />
          </div>
        </>
      )}

      {activeSection === "automations" && (
        <>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Workflow Automation Engine ({automations.length})</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction(() => apiRequest("/automations/kill-switch", { method: "POST", token, tenantId }).then(() => undefined), "Emergency kill switch paused all active automations")}>Pause All</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setAutoModal(true)}>+ New Automation</button>
              </div>
            </div>
            <ResponsiveTable<any>
              rows={automations}
              rowKey={(r) => r.id}
              emptyMessage="No workflow automations configured."
              columns={[
                { key: "name", label: "Name", render: (r) => r.name },
                { key: "trig", label: "Trigger", render: (r) => r.triggerEvent },
                { key: "appr", label: "Approval Gate", render: (r) => (r.requiresApproval ? "Required" : "Auto") },
                { key: "st", label: "State", render: (r) => (r.isActive ? "ACTIVE" : "PAUSED") },
                {
                  key: "actions",
                  label: "Actions",
                  render: (r) => (
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          void runAction(async () => {
                            const res = await apiRequest<any>(`/automations/${r.id}/execute`, {
                              method: "POST",
                              token,
                              tenantId,
                              body: { idempotencyKey: `dry-${Date.now()}`, dryRun: true, payload: { priority: "CRITICAL" } },
                            });
                            setStatusMessage(`Dry-run matched=${res.matched} (no side effects executed)`);
                          }, "Dry-run evaluated")
                        }
                      >
                        Dry Run
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          void runAction(async () => {
                            const res = await apiRequest<any>(`/automations/${r.id}/execute`, {
                              method: "POST",
                              token,
                              tenantId,
                              body: { idempotencyKey: `ui-${Date.now()}`, payload: { priority: "CRITICAL" } },
                            });
                            setStatusMessage(`Execution status: ${res.execution?.status ?? "DONE"}`);
                          }, `Executed automation "${r.name}"`)
                        }
                      >
                        Execute
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() =>
                          void runAction(
                            () => apiRequest(`/automations/${r.id}/${r.isActive ? "pause" : "activate"}`, { method: "POST", token, tenantId }).then(() => undefined),
                            `Updated automation state`,
                          )
                        }
                      >
                        {r.isActive ? "Pause" : "Activate"}
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Automation Approvals ({approvals.length}) &amp; Executions ({executions.length})</h3>
            <ResponsiveTable<any>
              rows={approvals}
              rowKey={(r) => r.id}
              emptyMessage="No pending automation approvals."
              columns={[
                { key: "auto", label: "Automation", render: (r) => r.automation?.name ?? r.automationId },
                { key: "act", label: "Action", render: (r) => r.actionType },
                { key: "st", label: "Status", render: (r) => r.status },
                {
                  key: "dec",
                  label: "Decision",
                  render: (r) =>
                    r.status === "PENDING" ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void runAction(() => apiRequest(`/automations/approvals/${r.id}/decide`, { method: "POST", token, tenantId, body: { decision: "APPROVED" } }).then(() => undefined), "Approved automation action")}>Approve</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runAction(() => apiRequest(`/automations/approvals/${r.id}/decide`, { method: "POST", token, tenantId, body: { decision: "REJECTED" } }).then(() => undefined), "Rejected automation action")}>Reject</button>
                      </div>
                    ) : (
                      <span>{r.status}</span>
                    ),
                },
              ]}
            />
          </div>
        </>
      )}

      {tplModal && (
        <Modal title="Create Multilingual Notification Template (EN / HI)" onClose={() => setTplModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/communication/templates", { method: "POST", token, tenantId, body: tplForm });
              setTplModal(false);
            }, "Notification template saved");
          }}>
            <input className="input" placeholder="Template Code" value={tplForm.code} onChange={(e) => setTplForm({ ...tplForm, code: e.target.value })} required />
            <input className="input" placeholder="Template Name" value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} required />
            <select className="input" value={tplForm.language} onChange={(e) => setTplForm({ ...tplForm, language: e.target.value })}>
              <option value="en">English (en)</option>
              <option value="hi">Hindi (hi)</option>
            </select>
            <input className="input" placeholder="Subject" value={tplForm.subject} onChange={(e) => setTplForm({ ...tplForm, subject: e.target.value })} required />
            <textarea className="input" rows={3} value={tplForm.body} onChange={(e) => setTplForm({ ...tplForm, body: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Save Template</button>
          </form>
        </Modal>
      )}

      {rptModal && (
        <Modal title="Create Custom BI Report" onClose={() => setRptModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/analytics/reports", {
                method: "POST",
                token,
                tenantId,
                body: { ...rptForm, fields: ["id", rptForm.groupByField] },
              });
              setRptModal(false);
            }, "Custom report created");
          }}>
            <input className="input" placeholder="Report Name" value={rptForm.name} onChange={(e) => setRptForm({ ...rptForm, name: e.target.value })} required />
            <select className="input" value={rptForm.dataSource} onChange={(e) => setRptForm({ ...rptForm, dataSource: e.target.value })}>
              <option value="WORK_ORDERS">WORK_ORDERS</option>
              <option value="ASSETS">ASSETS</option>
              <option value="INVOICES">INVOICES</option>
              <option value="EXPENSES">EXPENSES</option>
              <option value="UTILITY_BILLS">UTILITY_BILLS</option>
              <option value="CONTRACTS">CONTRACTS</option>
              <option value="DOCUMENTS">DOCUMENTS</option>
            </select>
            <input className="input" placeholder="Group By Field (e.g. status, category)" value={rptForm.groupByField} onChange={(e) => setRptForm({ ...rptForm, groupByField: e.target.value })} required />
            <button type="submit" className="btn btn-primary">Save Report</button>
          </form>
        </Modal>
      )}

      {autoModal && (
        <Modal title="Create Workflow Automation" onClose={() => setAutoModal(false)}>
          <form style={{ display: "grid", gap: 10 }} onSubmit={(e) => {
            e.preventDefault();
            void runAction(async () => {
              await apiRequest("/automations", {
                method: "POST",
                token,
                tenantId,
                body: {
                  name: autoForm.name,
                  triggerEvent: autoForm.triggerEvent,
                  sourceModule: autoForm.sourceModule,
                  requiresApproval: autoForm.requiresApproval,
                  actionsJson: [{ type: autoForm.actionType, title: autoForm.name }],
                },
              });
              setAutoModal(false);
            }, "Workflow automation created");
          }}>
            <input className="input" placeholder="Automation Name" value={autoForm.name} onChange={(e) => setAutoForm({ ...autoForm, name: e.target.value })} required />
            <input className="input" placeholder="Trigger Event" value={autoForm.triggerEvent} onChange={(e) => setAutoForm({ ...autoForm, triggerEvent: e.target.value })} required />
            <select className="input" value={autoForm.actionType} onChange={(e) => setAutoForm({ ...autoForm, actionType: e.target.value })}>
              <option value="CREATE_NOTIFICATION">CREATE_NOTIFICATION</option>
              <option value="ESCALATE_RECORD">ESCALATE_RECORD</option>
              <option value="FINANCIAL_ADJUSTMENT">FINANCIAL_ADJUSTMENT (Requires Approval)</option>
              <option value="CONTRACT_TERMINATION">CONTRACT_TERMINATION (Requires Approval)</option>
            </select>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={autoForm.requiresApproval} onChange={(e) => setAutoForm({ ...autoForm, requiresApproval: e.target.checked })} />
              <span>Require human approval before execution</span>
            </label>
            <button type="submit" className="btn btn-primary">Create Automation</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
