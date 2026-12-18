"use client";

import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { ResponsiveTable } from "./ui";

interface TicketRow {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  type: string;
  priority: string;
  status: string;
  slaStatus?: string | null;
  resolutionTarget?: string | null;
  createdAt: string;
  property?: { id: string; name: string } | null;
  category?: { id: string; name: string } | null;
  assignedTeam?: { id: string; name: string } | null;
  assignedAgent?: { id: string; profile?: { fullName?: string | null } | null } | null;
  workOrderId?: string | null;
}

interface TicketDetail extends TicketRow {
  messages: Array<{
    id: string;
    body: string;
    createdAt: string;
    author?: { profile?: { fullName?: string | null } | null } | null;
  }>;
  internalNotes?: Array<{
    id: string;
    body: string;
    createdAt: string;
    author?: { profile?: { fullName?: string | null } | null } | null;
  }>;
  approvals?: Array<{
    id: string;
    approvalType: string;
    status: string;
    estimatedCostInr?: string | number | null;
    reason?: string | null;
  }>;
  escalations?: Array<{
    id: string;
    level: string;
    triggeredBy: string;
    triggeredAt: string;
    notes?: string | null;
  }>;
  workOrder?: { id: string; woNumber: string; status: string } | null;
  csat?: { overallRating: number; comments?: string | null } | null;
}

interface CategoryRow {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  defaultPriority: string;
}

interface CatalogueItemRow {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  defaultPriority: string;
  categoryId: string;
  category?: { name: string };
  assignmentTeam?: { name: string } | null;
}

interface TeamRow {
  id: string;
  code: string;
  name: string;
  type: string;
  assignmentMode: string;
  members?: Array<{ id: string; userId: string; role: string }>;
}

interface SlaPolicyRow {
  id: string;
  code: string;
  name: string;
  firstResponseTargetMinutes?: number | null;
  resolutionTargetMinutes?: number | null;
  applicablePriorities: string[];
}

interface AutomationRuleRow {
  id: string;
  name: string;
  trigger: string;
  isActive: boolean;
  executionCount: number;
}

interface KbCategoryRow {
  id: string;
  code: string;
  name: string;
  _count?: { articles: number };
}

interface KbArticleRow {
  id: string;
  title: string;
  slug: string;
  summary?: string | null;
  body: string;
  status: string;
  viewCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  category?: { id: string; name: string };
}

interface AnalyticsData {
  totalTickets: number;
  openCount: number;
  resolvedCount: number;
  breachedCount: number;
  atRiskCount: number;
  avgResolutionMinutes: number;
  avgCsat: number;
  csatCount: number;
}

export function HelpdeskWorkspace({
  token,
  tenantId,
  propertyId,
}: {
  token: string;
  tenantId: string;
  propertyId?: string;
}) {
  const [subTab, setSubTab] = useState<"tickets" | "catalogue" | "kb" | "config">("tickets");
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [catalogue, setCatalogue] = useState<CatalogueItemRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicyRow[]>([]);
  const [rules, setRules] = useState<AutomationRuleRow[]>([]);
  const [calendars, setCalendars] = useState<Array<{ id: string; name: string; timezone: string; isDefault: boolean }>>([]);
  const [csatSummary, setCsatSummary] = useState<{ totalResponses: number; avgOverall: number; avgResponseQuality: number; avgResolutionQuality: number; avgCommunication: number; avgTimeliness: number } | null>(null);
  const [kbCategories, setKbCategories] = useState<KbCategoryRow[]>([]);
  const [kbArticles, setKbArticles] = useState<KbArticleRow[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);

  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [kbQuery, setKbQuery] = useState("");

  const [selectedTicket, setSelectedTicket] = useState<TicketDetail | null>(null);
  const [messageText, setMessageText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [assignTeamId, setAssignTeamId] = useState("");
  const [escalateReason, setEscalateReason] = useState("");
  const [relTargetId, setRelTargetId] = useState("");
  const [relType, setRelType] = useState("RELATED");
  const [approvalForm, setApprovalForm] = useState({ approverId: "", approvalType: "COST_APPROVAL", estimatedCostInr: "", reason: "" });

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newTicket, setNewTicket] = useState({
    title: "",
    description: "",
    type: "SERVICE_REQUEST",
    priority: "NORMAL",
    catalogueItemId: "",
    categoryId: "",
  });

  const [newCat, setNewCat] = useState({ code: "", name: "", description: "" });
  const [newSubcat, setNewSubcat] = useState({ categoryId: "", code: "", name: "" });
  const [newCatalogue, setNewCatalogue] = useState({
    categoryId: "",
    code: "",
    name: "",
    description: "",
    defaultPriority: "NORMAL",
    assignmentTeamId: "",
    approvalRequired: false,
  });

  const [newKbCat, setNewKbCat] = useState({ code: "", name: "" });
  const [newKbArticle, setNewKbArticle] = useState({
    categoryId: "",
    title: "",
    slug: "",
    summary: "",
    body: "",
  });

  const [newTeam, setNewTeam] = useState({
    code: "",
    name: "",
    type: "TECHNICAL",
    assignmentMode: "ROUND_ROBIN",
  });

  const [newSla, setNewSla] = useState({
    code: "",
    name: "",
    firstResponseTargetMinutes: 30,
    resolutionTargetMinutes: 480,
    priority: "HIGH",
  });
  const [newRule, setNewRule] = useState({ name: "", trigger: "TICKET_CREATED", priorityFilter: "HIGH", addTag: "VIP" });
  const [newCal, setNewCal] = useState({ name: "", timezone: "Asia/Kolkata" });

  const loadAll = useCallback(async () => {
    if (!token || !tenantId) return;
    try {
      const qs = new URLSearchParams();
      if (propertyId) qs.set("propertyId", propertyId);
      if (statusFilter) qs.set("status", statusFilter);
      if (priorityFilter) qs.set("priority", priorityFilter);
      const qStr = qs.toString() ? `?${qs.toString()}` : "";

      const [tRes, cRes, catRes, teamRes, slaRes, calRes, ruleRes, csatRes, kbCatRes, kbRes, anaRes] =
        await Promise.all([
          apiRequest<TicketRow[]>(`/tickets${qStr}`, { token, tenantId }).catch(() => []),
          apiRequest<CategoryRow[]>("/tickets/categories", { token, tenantId }).catch(() => []),
          apiRequest<CatalogueItemRow[]>("/tickets/catalogue", { token, tenantId }).catch(() => []),
          apiRequest<TeamRow[]>("/tickets/teams", { token, tenantId }).catch(() => []),
          apiRequest<SlaPolicyRow[]>("/tickets/sla-policies", { token, tenantId }).catch(() => []),
          apiRequest<typeof calendars>("/tickets/sla-calendars", { token, tenantId }).catch(() => []),
          apiRequest<AutomationRuleRow[]>("/tickets/automation-rules", { token, tenantId }).catch(() => []),
          apiRequest<NonNullable<typeof csatSummary>>("/tickets/csat/summary", { token, tenantId }).catch(() => null),
          apiRequest<KbCategoryRow[]>("/tickets/kb/categories", { token, tenantId }).catch(() => []),
          apiRequest<KbArticleRow[]>(
            `/tickets/kb${kbQuery ? `?q=${encodeURIComponent(kbQuery)}` : ""}`,
            { token, tenantId }
          ).catch(() => []),
          apiRequest<AnalyticsData>(
            `/tickets/analytics${propertyId ? `?propertyId=${propertyId}` : ""}`,
            { token, tenantId }
          ).catch(() => null),
        ]);

      setTickets(tRes);
      setCategories(cRes);
      setCatalogue(catRes);
      setTeams(teamRes);
      setSlaPolicies(slaRes);
      setCalendars(calRes);
      setRules(ruleRes);
      setCsatSummary(csatRes);
      setKbCategories(kbCatRes);
      setKbArticles(kbRes);
      setAnalytics(anaRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load helpdesk data");
    }
  }, [token, tenantId, propertyId, statusFilter, priorityFilter, kbQuery]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openTicket = async (id: string) => {
    setError(null);
    try {
      const detail = await apiRequest<TicketDetail>(`/tickets/${id}`, { token, tenantId });
      setSelectedTicket(detail);
      setAssignTeamId(detail.assignedTeam?.id ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load ticket detail");
    }
  };

  const runAction = async (fn: () => Promise<unknown>, msg: string, refreshTicketId?: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await loadAll();
      if (refreshTicketId) await openTicket(refreshTicketId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="notice-box">{notice}</div>}

      {analytics && (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Open Tickets</div>
            <div className="kpi-value">{analytics.openCount}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">SLA Breached / At Risk</div>
            <div className="kpi-value">
              {analytics.breachedCount} / {analytics.atRiskCount}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Avg Resolution</div>
            <div className="kpi-value">{analytics.avgResolutionMinutes}m</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">CSAT Average</div>
            <div className="kpi-value">
              {analytics.avgCsat ? `${analytics.avgCsat} / 5` : "—"}
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {(
          [
            ["tickets", "Tickets & Queues"],
            ["catalogue", "Service Catalogue"],
            ["kb", "Knowledge Base"],
            ["config", "SLA, Teams & Automation"],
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

      {subTab === "tickets" && (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Create Helpdesk Ticket</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!propertyId) {
                  setError("Select a property first.");
                  return;
                }
                void runAction(async () => {
                  await apiRequest("/tickets", {
                    method: "POST",
                    token,
                    tenantId,
                    body: {
                      propertyId,
                      title: newTicket.title,
                      description: newTicket.description,
                      type: newTicket.type,
                      priority: newTicket.priority,
                      catalogueItemId: newTicket.catalogueItemId || undefined,
                      categoryId: newTicket.categoryId || undefined,
                      channel: "WEB_PORTAL",
                    },
                  });
                  setNewTicket({
                    title: "",
                    description: "",
                    type: "SERVICE_REQUEST",
                    priority: "NORMAL",
                    catalogueItemId: "",
                    categoryId: "",
                  });
                }, "Ticket created with SLA tracking.");
              }}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div className="grid-split">
                <select
                  className="select"
                  value={newTicket.catalogueItemId}
                  onChange={(e) => {
                    const item = catalogue.find((c) => c.id === e.target.value);
                    setNewTicket({
                      ...newTicket,
                      catalogueItemId: e.target.value,
                      categoryId: item?.categoryId ?? newTicket.categoryId,
                      priority: item?.defaultPriority ?? newTicket.priority,
                      title: newTicket.title || item?.name || "",
                    });
                  }}
                >
                  <option value="">-- Optional: Service Catalogue Item --</option>
                  {catalogue.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} ({item.defaultPriority})
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  value={newTicket.categoryId}
                  onChange={(e) => setNewTicket({ ...newTicket, categoryId: e.target.value })}
                >
                  <option value="">-- Category --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid-split">
                <input
                  className="input"
                  placeholder="Ticket Title"
                  required
                  value={newTicket.title}
                  onChange={(e) => setNewTicket({ ...newTicket, title: e.target.value })}
                />
                <div style={{ display: "flex", gap: 8 }}>
                  <select
                    className="select"
                    value={newTicket.type}
                    onChange={(e) => setNewTicket({ ...newTicket, type: e.target.value })}
                  >
                    <option value="SERVICE_REQUEST">Service Request</option>
                    <option value="COMPLAINT">Complaint</option>
                    <option value="INCIDENT">Incident</option>
                    <option value="QUESTION">Question</option>
                  </select>
                  <select
                    className="select"
                    value={newTicket.priority}
                    onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}
                  >
                    <option value="LOW">Low</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
              </div>
              <textarea
                className="input"
                rows={2}
                placeholder="Describe the issue or request..."
                required
                value={newTicket.description}
                onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={!propertyId}>
                Submit Ticket
              </button>
            </form>
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Ticket Queue</h3>
              <div style={{ display: "flex", gap: 8 }}>
                <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">All Statuses</option>
                  <option value="SUBMITTED">Submitted</option>
                  <option value="OPEN">Open</option>
                  <option value="ASSIGNED">Assigned</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="WAITING_FOR_REQUESTER">Waiting Requester</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="CLOSED">Closed</option>
                </select>
                <select className="select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                  <option value="">All Priorities</option>
                  <option value="CRITICAL">Critical</option>
                  <option value="URGENT">Urgent</option>
                  <option value="HIGH">High</option>
                  <option value="NORMAL">Normal</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
            </div>

            <ResponsiveTable
              rows={tickets}
              rowKey={(t) => t.id}
              emptyMessage="No helpdesk tickets found."
              columns={[
                {
                  key: "num",
                  label: "Ticket",
                  primary: true,
                  render: (t) => (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => void openTicket(t.id)}
                    >
                      <span style={{ fontFamily: "monospace" }}>{t.ticketNumber}</span> — {t.title}
                    </button>
                  ),
                },
                { key: "prio", label: "Priority", render: (t) => <span className="badge badge-warn">{t.priority}</span> },
                { key: "status", label: "Status", render: (t) => <span className="badge badge-trial">{t.status}</span> },
                {
                  key: "sla",
                  label: "SLA",
                  render: (t) => (
                    <span className={`badge ${t.slaStatus === "BREACHED" ? "badge-danger" : ""}`}>
                      {t.slaStatus ?? "ON_TRACK"}
                    </span>
                  ),
                },
                {
                  key: "team",
                  label: "Team / Agent",
                  render: (t) =>
                    `${t.assignedTeam?.name ?? "Unassigned"}${
                      t.assignedAgent?.profile?.fullName ? ` (${t.assignedAgent.profile.fullName})` : ""
                    }`,
                },
              ]}
            />
          </div>

          {selectedTicket && (
            <div className="card" style={{ border: "1px solid var(--accent)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0 }}>
                  {selectedTicket.ticketNumber} — {selectedTicket.title}
                </h3>
                <button type="button" className="btn btn-sm" onClick={() => setSelectedTicket(null)}>
                  Close Detail
                </button>
              </div>
              <p style={{ fontSize: 13, color: "var(--text-muted)" }}>{selectedTicket.description}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                <span className="badge badge-trial">Status: {selectedTicket.status}</span>
                <span className="badge badge-warn">Priority: {selectedTicket.priority}</span>
                <span className="badge">SLA: {selectedTicket.slaStatus ?? "ON_TRACK"}</span>
                {selectedTicket.workOrder && (
                  <span className="badge">WO: {selectedTicket.workOrder.woNumber} ({selectedTicket.workOrder.status})</span>
                )}
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                {["SUBMITTED", "OPEN", "ASSIGNED"].includes(selectedTicket.status) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/status`, {
                            method: "PATCH",
                            token,
                            tenantId,
                            body: { status: "IN_PROGRESS", reason: "Work started" },
                          }),
                        "Ticket moved to IN_PROGRESS.",
                        selectedTicket.id
                      )
                    }
                  >
                    Start Work
                  </button>
                )}
                {selectedTicket.status === "IN_PROGRESS" && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/tickets/${selectedTicket.id}/status`, {
                              method: "PATCH",
                              token,
                              tenantId,
                              body: { status: "WAITING_FOR_REQUESTER", reason: "Awaiting info" },
                            }),
                          "SLA paused (Waiting for Requester).",
                          selectedTicket.id
                        )
                      }
                    >
                      Pause (Wait Requester)
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        void runAction(
                          () =>
                            apiRequest(`/tickets/${selectedTicket.id}/status`, {
                              method: "PATCH",
                              token,
                              tenantId,
                              body: { status: "RESOLVED", resolutionSummary: "Resolved by team" },
                            }),
                          "Ticket marked RESOLVED.",
                          selectedTicket.id
                        )
                      }
                    >
                      Mark Resolved
                    </button>
                  </>
                )}
                {selectedTicket.status === "WAITING_FOR_REQUESTER" && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/status`, {
                            method: "PATCH",
                            token,
                            tenantId,
                            body: { status: "IN_PROGRESS", reason: "Resumed" },
                          }),
                        "SLA resumed.",
                        selectedTicket.id
                      )
                    }
                  >
                    Resume Work
                  </button>
                )}
                {!selectedTicket.workOrderId && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/convert-work-order`, {
                            method: "POST",
                            token,
                            tenantId,
                            body: { type: "CORRECTIVE" },
                          }),
                        "Work order created and linked.",
                        selectedTicket.id
                      )
                    }
                  >
                    Convert to Work Order
                  </button>
                )}
                {["RESOLVED", "CLOSED"].includes(selectedTicket.status) && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/status`, {
                            method: "PATCH",
                            token,
                            tenantId,
                            body: { status: "REOPENED", reason: "Reopened from Helpdesk Workspace" },
                          }),
                        "Ticket reopened.",
                        selectedTicket.id
                      )
                    }
                  >
                    Reopen
                  </button>
                )}
              </div>

              {(selectedTicket.approvals?.length ?? 0) > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <strong>Approvals</strong>
                  {selectedTicket.approvals!.map((ap) => (
                    <div key={ap.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, marginTop: 4 }}>
                      <span>{ap.approvalType} • {ap.status}{ap.estimatedCostInr ? ` • ₹${ap.estimatedCostInr}` : ""}</span>
                      {ap.status === "PENDING" && (
                        <>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/tickets/${selectedTicket.id}/approvals/${ap.id}/respond`, { method: "POST", token, tenantId, body: { status: "APPROVED" } }), "Approval granted.", selectedTicket.id)}>Approve</button>
                          <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/tickets/${selectedTicket.id}/approvals/${ap.id}/respond`, { method: "POST", token, tenantId, body: { status: "REJECTED", rejectionReason: "Rejected in Helpdesk" } }), "Approval rejected.", selectedTicket.id)}>Reject</button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid-split" style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <select className="select" value={relTargetId} onChange={(e) => setRelTargetId(e.target.value)}>
                    <option value="">-- Link Related Ticket --</option>
                    {tickets.filter((t) => t.id !== selectedTicket.id).map((t) => (
                      <option key={t.id} value={t.id}>{t.ticketNumber} — {t.title}</option>
                    ))}
                  </select>
                  <select className="select" style={{ maxWidth: 130 }} value={relType} onChange={(e) => setRelType(e.target.value)}>
                    <option value="RELATED">Related</option>
                    <option value="DUPLICATE">Duplicate</option>
                    <option value="PARENT_CHILD">Parent/Child</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!relTargetId}
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/relations`, {
                            method: "POST",
                            token,
                            tenantId,
                            body: {
                              sourceTicketId: selectedTicket.id,
                              targetTicketId: relTargetId,
                              relationType: relType,
                            },
                          }),
                        "Ticket relation linked.",
                        selectedTicket.id
                      )
                    }
                  >
                    Link
                  </button>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input className="input" placeholder="Approval reason" value={approvalForm.reason} onChange={(e) => setApprovalForm({ ...approvalForm, reason: e.target.value })} />
                  <input className="input" style={{ maxWidth: 100 }} type="number" placeholder="Cost ₹" value={approvalForm.estimatedCostInr} onChange={(e) => setApprovalForm({ ...approvalForm, estimatedCostInr: e.target.value })} />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      const approverId = selectedTicket.assignedAgent?.id ?? "";
                      if (!approverId) { setError("Assign an agent/approver first to request approval."); return; }
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/approvals`, {
                            method: "POST",
                            token,
                            tenantId,
                            body: {
                              ticketId: selectedTicket.id,
                              requestedById: approverId,
                              approverId,
                              approvalType: approvalForm.approvalType,
                              estimatedCostInr: approvalForm.estimatedCostInr ? Number(approvalForm.estimatedCostInr) : undefined,
                              reason: approvalForm.reason || undefined,
                            },
                          }),
                        "Approval requested.",
                        selectedTicket.id
                      );
                    }}
                  >
                    Req Approval
                  </button>
                </div>
              </div>

              <div className="grid-split" style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <select className="select" value={assignTeamId} onChange={(e) => setAssignTeamId(e.target.value)}>
                    <option value="">-- Assign Team (Auto-Route) --</option>
                    {teams.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {tm.name} ({tm.assignmentMode})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!assignTeamId}
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/assign`, {
                            method: "PATCH",
                            token,
                            tenantId,
                            body: { assignedTeamId: assignTeamId },
                          }),
                        "Ticket assigned to team.",
                        selectedTicket.id
                      )
                    }
                  >
                    Assign
                  </button>
                </div>

                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="input"
                    placeholder="Escalation reason"
                    value={escalateReason}
                    onChange={(e) => setEscalateReason(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      void runAction(
                        () =>
                          apiRequest(`/tickets/${selectedTicket.id}/escalate`, {
                            method: "POST",
                            token,
                            tenantId,
                            body: { reason: escalateReason || "Manual escalation" },
                          }),
                        "Ticket escalated.",
                        selectedTicket.id
                      )
                    }
                  >
                    Escalate
                  </button>
                </div>
              </div>

              <h4>Conversation &amp; Internal Notes</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
                {selectedTicket.messages.map((m) => (
                  <div key={m.id} style={{ padding: 8, background: "var(--surface-2)", borderRadius: 6, fontSize: 13 }}>
                    <strong>{m.author?.profile?.fullName ?? "User"}:</strong> {m.body}
                  </div>
                ))}
                {(selectedTicket.internalNotes ?? []).map((n) => (
                  <div key={n.id} style={{ padding: 8, background: "rgba(255, 193, 7, 0.12)", borderRadius: 6, fontSize: 13 }}>
                    <strong>[INTERNAL] {n.author?.profile?.fullName ?? "Staff"}:</strong> {n.body}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!messageText.trim()) return;
                  void runAction(async () => {
                    await apiRequest(`/tickets/${selectedTicket.id}/messages`, {
                      method: "POST",
                      token,
                      tenantId,
                      body: { body: messageText.trim(), isInternal: isInternalNote },
                    });
                    setMessageText("");
                  }, isInternalNote ? "Internal note added." : "Reply sent.", selectedTicket.id);
                }}
                style={{ display: "flex", gap: 8, alignItems: "center" }}
              >
                <input
                  className="input"
                  placeholder="Write a reply or internal note..."
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                />
                <label style={{ display: "flex", gap: 4, fontSize: 12, whiteSpace: "nowrap" }}>
                  <input
                    type="checkbox"
                    checked={isInternalNote}
                    onChange={(e) => setIsInternalNote(e.target.checked)}
                  />
                  Internal
                </label>
                <button type="submit" className="btn btn-sm btn-primary">
                  Send
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {subTab === "catalogue" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>New Ticket Category &amp; Subcategory</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/categories", {
                      method: "POST",
                      token,
                      tenantId,
                      body: newCat,
                    });
                    setNewCat({ code: "", name: "", description: "" });
                  }, "Category created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}
              >
                <input className="input" placeholder="Code (e.g. HVAC)" required value={newCat.code} onChange={(e) => setNewCat({ ...newCat, code: e.target.value })} />
                <input className="input" placeholder="Name (e.g. HVAC & Cooling)" required value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
                <input className="input" placeholder="Description" value={newCat.description} onChange={(e) => setNewCat({ ...newCat, description: e.target.value })} />
                <button type="submit" className="btn btn-sm btn-primary">Add Category</button>
              </form>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/subcategories", {
                      method: "POST",
                      token,
                      tenantId,
                      body: newSubcat,
                    });
                    setNewSubcat({ categoryId: "", code: "", name: "" });
                  }, "Subcategory created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={newSubcat.categoryId} onChange={(e) => setNewSubcat({ ...newSubcat, categoryId: e.target.value })}>
                  <option value="">-- Parent Category --</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <div style={{ display: "flex", gap: 6 }}>
                  <input className="input" placeholder="Sub Code" required value={newSubcat.code} onChange={(e) => setNewSubcat({ ...newSubcat, code: e.target.value })} />
                  <input className="input" placeholder="Subcategory Name" required value={newSubcat.name} onChange={(e) => setNewSubcat({ ...newSubcat, name: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-sm">Add Subcategory</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>New Service Catalogue Item</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/catalogue", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        ...newCatalogue,
                        assignmentTeamId: newCatalogue.assignmentTeamId || undefined,
                      },
                    });
                    setNewCatalogue({
                      categoryId: "",
                      code: "",
                      name: "",
                      description: "",
                      defaultPriority: "NORMAL",
                      assignmentTeamId: "",
                      approvalRequired: false,
                    });
                  }, "Service catalogue item created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={newCatalogue.categoryId} onChange={(e) => setNewCatalogue({ ...newCatalogue, categoryId: e.target.value })}>
                  <option value="">-- Select Category --</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <input className="input" placeholder="Code (e.g. AC_SERVICING)" required value={newCatalogue.code} onChange={(e) => setNewCatalogue({ ...newCatalogue, code: e.target.value })} />
                <input className="input" placeholder="Service Name" required value={newCatalogue.name} onChange={(e) => setNewCatalogue({ ...newCatalogue, name: e.target.value })} />
                <select className="select" value={newCatalogue.assignmentTeamId} onChange={(e) => setNewCatalogue({ ...newCatalogue, assignmentTeamId: e.target.value })}>
                  <option value="">-- Default Team --</option>
                  {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <label style={{ display: "flex", gap: 6, fontSize: 13 }}>
                  <input type="checkbox" checked={newCatalogue.approvalRequired} onChange={(e) => setNewCatalogue({ ...newCatalogue, approvalRequired: e.target.checked })} />
                  Requires Approval
                </label>
                <button type="submit" className="btn btn-sm btn-primary">Add Catalogue Item</button>
              </form>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Service Catalogue Items ({catalogue.length})</h3>
            <ResponsiveTable
              rows={catalogue}
              rowKey={(i) => i.id}
              emptyMessage="No service catalogue items yet."
              columns={[
                { key: "code", label: "Code", primary: true, render: (i) => <span style={{ fontFamily: "monospace" }}>{i.code}</span> },
                { key: "name", label: "Service", render: (i) => <strong>{i.name}</strong> },
                { key: "cat", label: "Category", render: (i) => i.category?.name ?? "—" },
                { key: "prio", label: "Priority", render: (i) => <span className="badge badge-warn">{i.defaultPriority}</span> },
                { key: "team", label: "Default Team", render: (i) => i.assignmentTeam?.name ?? "Unassigned" },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "kb" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>New KB Category</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/kb/categories", {
                      method: "POST",
                      token,
                      tenantId,
                      body: newKbCat,
                    });
                    setNewKbCat({ code: "", name: "" });
                  }, "KB category created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <input className="input" placeholder="Code (e.g. BILLING_FAQ)" required value={newKbCat.code} onChange={(e) => setNewKbCat({ ...newKbCat, code: e.target.value })} />
                <input className="input" placeholder="Category Name" required value={newKbCat.name} onChange={(e) => setNewKbCat({ ...newKbCat, name: e.target.value })} />
                <button type="submit" className="btn btn-sm btn-primary">Add KB Category</button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>Author Knowledge Base Article</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/kb/articles", {
                      method: "POST",
                      token,
                      tenantId,
                      body: newKbArticle,
                    });
                    setNewKbArticle({ categoryId: "", title: "", slug: "", summary: "", body: "" });
                  }, "KB draft created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
              >
                <select className="select" required value={newKbArticle.categoryId} onChange={(e) => setNewKbArticle({ ...newKbArticle, categoryId: e.target.value })}>
                  <option value="">-- KB Category --</option>
                  {kbCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <input className="input" placeholder="Title" required value={newKbArticle.title} onChange={(e) => setNewKbArticle({ ...newKbArticle, title: e.target.value })} />
                <input className="input" placeholder="Slug (e.g. how-to-pay-dues)" required value={newKbArticle.slug} onChange={(e) => setNewKbArticle({ ...newKbArticle, slug: e.target.value })} />
                <textarea className="input" rows={3} placeholder="Article body..." required value={newKbArticle.body} onChange={(e) => setNewKbArticle({ ...newKbArticle, body: e.target.value })} />
                <button type="submit" className="btn btn-sm btn-primary">Save Draft</button>
              </form>
            </div>
          </div>

          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Knowledge Base Articles</h3>
              <input className="input" style={{ maxWidth: 260 }} placeholder="Search KB..." value={kbQuery} onChange={(e) => setKbQuery(e.target.value)} />
            </div>
            <ResponsiveTable
              rows={kbArticles}
              rowKey={(a) => a.id}
              emptyMessage="No knowledge base articles yet."
              columns={[
                { key: "title", label: "Article", primary: true, render: (a) => <strong>{a.title}</strong> },
                { key: "status", label: "Status", render: (a) => <span className="badge badge-trial">{a.status}</span> },
                { key: "stats", label: "Views / Helpful", render: (a) => `${a.viewCount} views • ${a.helpfulCount} helpful` },
                {
                  key: "actions",
                  label: "Workflow",
                  render: (a) => (
                    <span style={{ display: "flex", gap: 6 }}>
                      {a.status === "DRAFT" && (
                        <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/tickets/kb/${a.id}/submit-review`, { method: "POST", token, tenantId }), "Submitted for review.")}>
                          Submit Review
                        </button>
                      )}
                      {(a.status === "DRAFT" || a.status === "REVIEW") && (
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => void runAction(() => apiRequest(`/tickets/kb/${a.id}/publish`, { method: "POST", token, tenantId }), "Article published.")}>
                          Publish
                        </button>
                      )}
                      {a.status === "PUBLISHED" && (
                        <button type="button" className="btn btn-sm" onClick={() => void runAction(() => apiRequest(`/tickets/kb/${a.id}/archive`, { method: "POST", token, tenantId }), "Article archived.")}>
                          Archive
                        </button>
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "config" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Support Teams ({teams.length})</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/teams", {
                      method: "POST",
                      token,
                      tenantId,
                      body: newTeam,
                    });
                    setNewTeam({ code: "", name: "", type: "TECHNICAL", assignmentMode: "ROUND_ROBIN" });
                  }, "Support team created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}
              >
                <input className="input" placeholder="Code (e.g. TECH_L1)" required value={newTeam.code} onChange={(e) => setNewTeam({ ...newTeam, code: e.target.value })} />
                <input className="input" placeholder="Team Name" required value={newTeam.name} onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })} />
                <select className="select" value={newTeam.assignmentMode} onChange={(e) => setNewTeam({ ...newTeam, assignmentMode: e.target.value })}>
                  <option value="ROUND_ROBIN">Round Robin</option>
                  <option value="LEAST_LOADED">Least Loaded</option>
                  <option value="SKILL_BASED">Skill Based</option>
                  <option value="MANUAL">Manual</option>
                </select>
                <button type="submit" className="btn btn-sm btn-primary">Create Team</button>
              </form>
              {teams.map((t) => (
                <div key={t.id} style={{ fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                  <strong>{t.name}</strong> ({t.code}) • {t.assignmentMode} • {t.members?.length ?? 0} members
                </div>
              ))}
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>SLA Policies ({slaPolicies.length}) &amp; Calendars ({calendars.length})</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/sla-policies", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        code: newSla.code,
                        name: newSla.name,
                        firstResponseTargetMinutes: Number(newSla.firstResponseTargetMinutes),
                        resolutionTargetMinutes: Number(newSla.resolutionTargetMinutes),
                        applicablePriorities: [newSla.priority],
                      },
                    });
                    setNewSla({ code: "", name: "", firstResponseTargetMinutes: 30, resolutionTargetMinutes: 480, priority: "HIGH" });
                  }, "SLA policy created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}
              >
                <input className="input" placeholder="SLA Code (e.g. SLA_HIGH)" required value={newSla.code} onChange={(e) => setNewSla({ ...newSla, code: e.target.value })} />
                <input className="input" placeholder="Policy Name" required value={newSla.name} onChange={(e) => setNewSla({ ...newSla, name: e.target.value })} />
                <div style={{ display: "flex", gap: 6 }}>
                  <input className="input" type="number" placeholder="1st Resp (min)" value={newSla.firstResponseTargetMinutes} onChange={(e) => setNewSla({ ...newSla, firstResponseTargetMinutes: Number(e.target.value) })} />
                  <input className="input" type="number" placeholder="Resolve (min)" value={newSla.resolutionTargetMinutes} onChange={(e) => setNewSla({ ...newSla, resolutionTargetMinutes: Number(e.target.value) })} />
                </div>
                <button type="submit" className="btn btn-sm btn-primary">Create SLA Policy</button>
              </form>
              {slaPolicies.map((p) => (
                <div key={p.id} style={{ fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                  <strong>{p.name}</strong> • Resp: {p.firstResponseTargetMinutes ?? "—"}m • Resolve: {p.resolutionTargetMinutes ?? "—"}m
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/sla-calendars", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        name: newCal.name,
                        timezone: newCal.timezone,
                        workingDaysJson: { mon: "09:00-18:00", tue: "09:00-18:00", wed: "09:00-18:00", thu: "09:00-18:00", fri: "09:00-18:00" },
                        holidaysJson: {},
                      },
                    });
                    setNewCal({ name: "", timezone: "Asia/Kolkata" });
                  }, "SLA calendar created.");
                }}
                style={{ display: "flex", gap: 6, marginTop: 10 }}
              >
                <input className="input" placeholder="Calendar Name" required value={newCal.name} onChange={(e) => setNewCal({ ...newCal, name: e.target.value })} />
                <button type="submit" className="btn btn-sm">Add Calendar</button>
              </form>
            </div>
          </div>

          <div className="grid-split">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Automation Rules ({rules.length})</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest("/tickets/automation-rules", {
                      method: "POST",
                      token,
                      tenantId,
                      body: {
                        name: newRule.name,
                        trigger: newRule.trigger,
                        conditionsJson: { priority: newRule.priorityFilter },
                        actionsJson: { addTag: newRule.addTag },
                      },
                    });
                    setNewRule({ name: "", trigger: "TICKET_CREATED", priorityFilter: "HIGH", addTag: "VIP" });
                  }, "Automation rule created.");
                }}
                style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}
              >
                <input className="input" placeholder="Rule Name" required value={newRule.name} onChange={(e) => setNewRule({ ...newRule, name: e.target.value })} />
                <div style={{ display: "flex", gap: 6 }}>
                  <select className="select" value={newRule.priorityFilter} onChange={(e) => setNewRule({ ...newRule, priorityFilter: e.target.value })}>
                    <option value="HIGH">If Priority = HIGH</option>
                    <option value="URGENT">If Priority = URGENT</option>
                    <option value="CRITICAL">If Priority = CRITICAL</option>
                  </select>
                  <input className="input" placeholder="Add Tag" value={newRule.addTag} onChange={(e) => setNewRule({ ...newRule, addTag: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-sm btn-primary">Create Rule</button>
              </form>
              {rules.map((r) => (
                <div key={r.id} style={{ fontSize: 13, padding: "6px 0", borderTop: "1px solid var(--border)" }}>
                  <strong>{r.name}</strong> • {r.trigger} • {r.executionCount} runs
                </div>
              ))}
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0 }}>CSAT Quality Summary</h3>
              {csatSummary ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                  <div>Total Responses: <strong>{csatSummary.totalResponses}</strong></div>
                  <div>Overall Rating: <strong>{csatSummary.avgOverall} / 5</strong></div>
                  <div>Response Quality: <strong>{csatSummary.avgResponseQuality} / 5</strong></div>
                  <div>Resolution Quality: <strong>{csatSummary.avgResolutionQuality} / 5</strong></div>
                  <div>Communication: <strong>{csatSummary.avgCommunication} / 5</strong></div>
                  <div>Timeliness: <strong>{csatSummary.avgTimeliness} / 5</strong></div>
                </div>
              ) : (
                <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No CSAT responses recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
