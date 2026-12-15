"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Lock,
  Plus,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { ResponsiveTable } from "./ui";

interface PermissionRow {
  id?: string;
  code: string;
  name?: string | null;
  module?: string | null;
  domain: string;
  resource: string;
  action: string;
  description?: string | null;
  sensitivity?: "NORMAL" | "SENSITIVE" | "CRITICAL";
}

interface RoleRow {
  id: string;
  tenantId: string | null;
  code: string;
  name: string;
  description?: string | null;
  tier: string;
  defaultScopeType?: string | null;
  requiresMfa: boolean;
  isSystem: boolean;
  isActive?: boolean;
  rolePermissions: Array<{ permission: PermissionRow }>;
  _count?: { assignments: number };
}

interface MemberSummary {
  id: string;
  status: string;
  user: {
    id: string;
    email: string;
    profile?: { fullName: string } | null;
    roleAssignments?: Array<{
      id: string;
      role: { code: string; name: string };
      scopes: Array<{ scopeType: string; scopeEntityId: string | null }>;
    }>;
  };
}

interface HierarchyOverview {
  businessUnits: Array<{ id: string; name: string; code: string }>;
  branches: Array<{ id: string; name: string; code: string }>;
  portfolios: Array<{ id: string; name: string }>;
  properties: Array<{ id: string; name: string; code: string }>;
  departments: Array<{ id: string; name: string; code: string }>;
}

interface UserAccessOverview {
  member: {
    id: string;
    status: string;
    memberType: string;
    user: {
      id: string;
      email: string;
      status: string;
      mfaEnabled: boolean;
      emailVerified: boolean;
      phoneVerified: boolean;
      profile?: { fullName: string } | null;
    };
  };
  effective: {
    roles: string[];
    permissions: string[];
    allowedPropertyIds: string[] | null;
    allowedBusinessUnitIds: string[] | null;
    allowedDepartmentIds: string[] | null;
    allowedUnitIds: string[] | null;
    isSelfScopedOnly: boolean;
    isAssignedResourceOnly: boolean;
    delegationCount: number;
    maxApprovalLimitInr: number | null;
  };
  assignments: Array<{
    id: string;
    effectiveStatus: string;
    validFrom: string | null;
    validUntil: string | null;
    approvalLimitInr: number | null;
    role: { id: string; code: string; name: string; tier: string; isSystem: boolean };
    scopes: Array<{ id: string; scopeType: string; scopeEntityId: string | null }>;
  }>;
  delegations: Array<{
    id: string;
    permissionCodes: string[];
    scopeType: string;
    startsAt: string;
    endsAt: string;
    effectiveStatus: string;
    reason: string;
  }>;
}

interface DelegationRow {
  id: string;
  permissionCodes: string[];
  scopeType: string;
  scopeEntityId: string | null;
  reason: string;
  startsAt: string;
  endsAt: string;
  revokedAt: string | null;
  delegatorUser: { id: string; email: string; profile?: { fullName: string } | null };
  delegateUser: { id: string; email: string; profile?: { fullName: string } | null };
}

interface ApprovalRuleRow {
  id: string;
  module: string;
  action: string;
  minAmountInr: number;
  maxAmountInr: number | null;
  requiredRoleCode: string | null;
  requiredPermission: string;
  preventSelfApproval: boolean;
  requireSecondApprover: boolean;
  scopeType: string;
}

const SCOPE_OPTIONS = [
  "ORGANISATION",
  "BUSINESS_UNIT",
  "BRANCH",
  "PORTFOLIO",
  "PROPERTY",
  "DEPARTMENT",
  "SELF",
  "ASSIGNED_RESOURCE",
] as const;

export function RbacManagementPanel({
  token,
  tenantId,
  roles,
  members,
  callerPermissions,
  onRolesChanged,
}: {
  token: string;
  tenantId: string;
  roles: RoleRow[];
  members: MemberSummary[];
  callerPermissions: string[];
  onRolesChanged: () => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<"roles" | "assignments" | "delegations" | "approvals">("roles");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [catalogue, setCatalogue] = useState<Record<string, PermissionRow[]>>({});
  const [allPerms, setAllPerms] = useState<PermissionRow[]>([]);
  const [hierarchy, setHierarchy] = useState<HierarchyOverview | null>(null);

  // Filters for Roles Table
  const [roleSearch, setRoleSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [originFilter, setOriginFilter] = useState<"ALL" | "SYSTEM" | "CUSTOM">("ALL");

  // Role Builder / Editor state
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleFormOpen, setRoleFormOpen] = useState(false);
  const [permSearch, setPermSearch] = useState("");
  const [roleForm, setRoleForm] = useState({
    code: "",
    name: "",
    description: "",
    tier: "PROPERTY" as "ORGANISATION" | "PROPERTY" | "WORKFORCE" | "OCCUPANT",
    defaultScopeType: "PROPERTY",
    requiresMfa: false,
    permissionCodes: [] as string[],
  });

  // Inspected Role Detail
  const [inspectedRole, setInspectedRole] = useState<{
    id: string;
    name: string;
    code: string;
    description?: string | null;
    isSystem: boolean;
    rolePermissions: Array<{ permission: PermissionRow }>;
    assignments: Array<{ user: { email: string; profile?: { fullName: string } | null } }>;
  } | null>(null);

  // Member Access Overview & Scope Assignment
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [memberOverview, setMemberOverview] = useState<UserAccessOverview | null>(null);
  const [assignForm, setAssignForm] = useState({
    roleCode: "PROPERTY_MANAGER",
    scopeType: "ORGANISATION",
    scopeEntityId: "",
    validUntil: "",
    approvalLimitInr: "",
  });

  // Delegations
  const [delegations, setDelegations] = useState<DelegationRow[]>([]);
  const [delegationForm, setDelegationForm] = useState({
    delegateUserId: "",
    permissionCodes: ["ops:work_orders:approve"] as string[],
    scopeType: "ORGANISATION",
    scopeEntityId: "",
    reason: "",
    endsAt: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 16),
  });

  // Approval Rules & Evaluator
  const [approvalRules, setApprovalRules] = useState<ApprovalRuleRow[]>([]);
  const [ruleForm, setRuleForm] = useState({
    module: "PROCUREMENT" as "PROCUREMENT" | "FINANCE" | "EXPENSE" | "WORK_ORDER" | "EVENT" | "AMENITY",
    action: "APPROVE" as "APPROVE" | "REFUND" | "RELEASE_PAYMENT" | "CLOSE",
    minAmountInr: "0",
    maxAmountInr: "50000",
    requiredRoleCode: "ORG_PROCUREMENT_MANAGER",
    requiredPermission: "proc:orders:approve",
    preventSelfApproval: true,
    requireSecondApprover: false,
  });
  const [evalInput, setEvalInput] = useState({
    permission: "proc:orders:approve",
    propertyId: "",
    amountInr: "25000",
  });
  const [evalResult, setEvalResult] = useState<{
    decision: "ALLOW" | "DENY";
    reasons: string[];
  } | null>(null);

  const canManageRoles = callerPermissions.includes("org:roles:manage");
  const canManageMembers = callerPermissions.includes("org:members:manage");
  const canDelegate = callerPermissions.includes("org:delegations:manage");
  const canManageApprovals = callerPermissions.includes("org:approvals:manage");

  const loadSupportingData = useCallback(async () => {
    setError(null);
    try {
      const [permRes, hierRes, delRes, ruleRes] = await Promise.all([
        apiRequest<{ permissions: PermissionRow[]; groupedByModule: Record<string, PermissionRow[]> }>(
          "/organisations/permissions",
          { token, tenantId }
        ),
        apiRequest<HierarchyOverview>("/organisations/hierarchy", { token, tenantId }).catch(() => null),
        apiRequest<DelegationRow[]>("/organisations/delegations", { token, tenantId }).catch(() => []),
        apiRequest<ApprovalRuleRow[]>("/organisations/approval-rules", { token, tenantId }).catch(() => []),
      ]);
      setCatalogue(permRes.groupedByModule ?? {});
      setAllPerms(permRes.permissions ?? []);
      if (hierRes) setHierarchy(hierRes);
      setDelegations(delRes ?? []);
      setApprovalRules(ruleRes ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load IAM metadata");
    }
  }, [token, tenantId]);

  useEffect(() => {
    loadSupportingData();
  }, [loadSupportingData]);

  useEffect(() => {
    if (!selectedMemberId && members.length > 0) {
      setSelectedMemberId(members[0].id);
    }
  }, [members, selectedMemberId]);

  const loadMemberOverview = useCallback(
    async (memberId: string) => {
      if (!memberId) return;
      try {
        const res = await apiRequest<UserAccessOverview>(
          `/organisations/members/${memberId}/access-overview`,
          { token, tenantId }
        );
        setMemberOverview(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load user access overview");
      }
    },
    [token, tenantId]
  );

  useEffect(() => {
    if (subTab === "assignments" && selectedMemberId) {
      loadMemberOverview(selectedMemberId);
    }
  }, [subTab, selectedMemberId, loadMemberOverview]);

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    return roles.filter((r) => {
      if (tierFilter !== "ALL" && r.tier !== tierFilter) return false;
      if (originFilter === "SYSTEM" && !r.isSystem) return false;
      if (originFilter === "CUSTOM" && r.isSystem) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [roles, roleSearch, tierFilter, originFilter]);

  const entityOptionsForScope = useCallback(
    (scopeType: string): Array<{ id: string; label: string }> => {
      if (!hierarchy) return [];
      switch (scopeType) {
        case "PROPERTY":
        case "SITE":
          return hierarchy.properties.map((p) => ({ id: p.id, label: `${p.name} (${p.code})` }));
        case "BUSINESS_UNIT":
          return hierarchy.businessUnits.map((b) => ({ id: b.id, label: `${b.name} (${b.code})` }));
        case "BRANCH":
          return hierarchy.branches.map((b) => ({ id: b.id, label: `${b.name} (${b.code})` }));
        case "PORTFOLIO":
          return hierarchy.portfolios.map((p) => ({ id: p.id, label: p.name }));
        case "DEPARTMENT":
          return hierarchy.departments.map((d) => ({ id: d.id, label: `${d.name} (${d.code})` }));
        default:
          return [];
      }
    },
    [hierarchy]
  );

  const openCreateRole = () => {
    setEditingRoleId(null);
    setRoleForm({
      code: "",
      name: "",
      description: "",
      tier: "PROPERTY",
      defaultScopeType: "PROPERTY",
      requiresMfa: false,
      permissionCodes: ["property:properties:read", "ops:complaints:read"],
    });
    setRoleFormOpen(true);
  };

  const openEditRole = (role: RoleRow) => {
    setEditingRoleId(role.id);
    setRoleForm({
      code: role.code,
      name: role.name,
      description: role.description ?? "",
      tier: role.tier as "ORGANISATION" | "PROPERTY" | "WORKFORCE" | "OCCUPANT",
      defaultScopeType: role.defaultScopeType ?? "PROPERTY",
      requiresMfa: role.requiresMfa,
      permissionCodes: role.rolePermissions.map((rp) => rp.permission.code),
    });
    setRoleFormOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      if (editingRoleId) {
        await apiRequest(`/organisations/roles/${editingRoleId}`, {
          method: "PATCH",
          token,
          tenantId,
          body: {
            name: roleForm.name,
            description: roleForm.description || null,
            tier: roleForm.tier,
            defaultScopeType: roleForm.defaultScopeType,
            requiresMfa: roleForm.requiresMfa,
            permissionCodes: roleForm.permissionCodes,
          },
        });
        setNotice(`Custom role ${roleForm.name} updated and cached permissions invalidated.`);
      } else {
        await apiRequest("/organisations/roles", {
          method: "POST",
          token,
          tenantId,
          body: {
            ...roleForm,
            code: roleForm.code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_"),
          },
        });
        setNotice(`Custom role ${roleForm.name} created.`);
      }
      setRoleFormOpen(false);
      await onRolesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save role");
    }
  };

  const handleCloneRole = async (role: RoleRow) => {
    const newCode = `${role.code}_CUSTOM`.slice(0, 56);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/organisations/roles/${role.id}/clone`, {
        method: "POST",
        token,
        tenantId,
        body: {
          code: newCode,
          name: `${role.name} (Custom Copy)`,
          description: `Tenant-scoped clone of ${role.name}`,
        },
      });
      setNotice(`Cloned ${role.name} to ${newCode}.`);
      await onRolesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clone role");
    }
  };

  const handleDeactivateRole = async (role: RoleRow) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/organisations/roles/${role.id}`, {
        method: "DELETE",
        token,
        tenantId,
      });
      setNotice(`Custom role ${role.name} deactivated.`);
      await onRolesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to deactivate role");
    }
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/organisations/members/${selectedMemberId}/roles`, {
        method: "POST",
        token,
        tenantId,
        body: {
          roleCode: assignForm.roleCode,
          scopeType: assignForm.scopeType,
          ...(assignForm.scopeEntityId ? { scopeEntityId: assignForm.scopeEntityId } : {}),
          ...(assignForm.validUntil
            ? { validUntil: new Date(assignForm.validUntil).toISOString() }
            : {}),
          ...(assignForm.approvalLimitInr
            ? { approvalLimitInr: Number(assignForm.approvalLimitInr) }
            : {}),
        },
      });
      setNotice("Role and scope assigned cleanly.");
      await Promise.all([loadMemberOverview(selectedMemberId), onRolesChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign role");
    }
  };

  const handleRevokeAssignment = async (assignmentId: string) => {
    if (!selectedMemberId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/organisations/members/${selectedMemberId}/roles/${assignmentId}`, {
        method: "DELETE",
        token,
        tenantId,
        body: { reason: "Revoked via Organisation IAM Console" },
      });
      setNotice("Role assignment revoked and access cache invalidated.");
      await Promise.all([loadMemberOverview(selectedMemberId), onRolesChanged()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke role");
    }
  };

  const handleCreateDelegation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/organisations/delegations", {
        method: "POST",
        token,
        tenantId,
        body: {
          delegateUserId: delegationForm.delegateUserId,
          permissionCodes: delegationForm.permissionCodes,
          scopeType: delegationForm.scopeType,
          ...(delegationForm.scopeEntityId ? { scopeEntityId: delegationForm.scopeEntityId } : {}),
          reason: delegationForm.reason,
          endsAt: new Date(delegationForm.endsAt).toISOString(),
        },
      });
      setNotice("Time-bound delegation granted.");
      setDelegationForm((prev) => ({ ...prev, reason: "" }));
      await loadSupportingData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to grant delegation");
    }
  };

  const handleCreateApprovalRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/organisations/approval-rules", {
        method: "PUT",
        token,
        tenantId,
        body: {
          module: ruleForm.module,
          action: ruleForm.action,
          minAmountInr: Number(ruleForm.minAmountInr || 0),
          maxAmountInr: ruleForm.maxAmountInr ? Number(ruleForm.maxAmountInr) : null,
          requiredRoleCode: ruleForm.requiredRoleCode || null,
          requiredPermission: ruleForm.requiredPermission,
          preventSelfApproval: ruleForm.preventSelfApproval,
          requireSecondApprover: ruleForm.requireSecondApprover,
        },
      });
      setNotice("Approval authority policy saved.");
      await loadSupportingData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save approval rule");
    }
  };

  const handleEvaluateAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<{ decision: "ALLOW" | "DENY"; reasons: string[] }>(
        "/organisations/rbac/evaluate",
        {
          method: "POST",
          token,
          tenantId,
          body: {
            permission: evalInput.permission,
            ...(evalInput.propertyId ? { propertyId: evalInput.propertyId } : {}),
            ...(evalInput.amountInr ? { amountInr: Number(evalInput.amountInr) } : {}),
          },
        }
      );
      setEvalResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    }
  };

  const scopeEntities = entityOptionsForScope(assignForm.scopeType);
  const delegationEntities = entityOptionsForScope(delegationForm.scopeType);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div className="error-box">{error}</div>}
      {notice && <div className="success-box">{notice}</div>}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className={`btn btn-sm ${subTab === "roles" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("roles")}
        >
          <Shield size={14} /> Roles & Permission Matrix ({roles.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subTab === "assignments" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("assignments")}
        >
          <Users size={14} /> Assignments, Scopes & Access Overview
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subTab === "delegations" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("delegations")}
        >
          <UserCheck size={14} /> Delegations ({delegations.filter((d) => !d.revokedAt).length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subTab === "approvals" ? "btn-primary" : ""}`}
          onClick={() => setSubTab("approvals")}
        >
          <KeyRound size={14} /> Approval Authority & ABAC ({approvalRules.length})
        </button>
      </div>

      {subTab === "roles" && (
        <>
          <div className="card" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, flex: 1 }}>
              <input
                className="input"
                style={{ maxWidth: 260 }}
                placeholder="Search roles by name or code…"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
              />
              <select className="select" style={{ maxWidth: 180 }} value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
                <option value="ALL">All Tiers</option>
                <option value="ORGANISATION">ORGANISATION</option>
                <option value="PROPERTY">PROPERTY</option>
                <option value="WORKFORCE">WORKFORCE</option>
                <option value="OCCUPANT">OCCUPANT</option>
              </select>
              <select
                className="select"
                style={{ maxWidth: 160 }}
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as "ALL" | "SYSTEM" | "CUSTOM")}
              >
                <option value="ALL">System & Custom</option>
                <option value="SYSTEM">Immutable System</option>
                <option value="CUSTOM">Tenant Custom</option>
              </select>
            </div>
            {canManageRoles && (
              <button type="button" className="btn btn-primary" onClick={openCreateRole}>
                <Plus size={14} /> Create Custom Role
              </button>
            )}
          </div>

          {roleFormOpen && (
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>{editingRoleId ? `Edit Custom Role (${roleForm.code})` : "Create Custom Tenant Role"}</h3>
                <button type="button" className="btn btn-sm" onClick={() => setRoleFormOpen(false)}>Close</button>
              </div>
              <form onSubmit={handleSaveRole} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                  <input
                    className="input"
                    required
                    disabled={Boolean(editingRoleId)}
                    placeholder="Role Code (e.g. NIGHT_SUPERVISOR)"
                    value={roleForm.code}
                    onChange={(e) => setRoleForm({ ...roleForm, code: e.target.value.toUpperCase() })}
                  />
                  <input
                    className="input"
                    required
                    placeholder="Display Name"
                    value={roleForm.name}
                    onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                  />
                  <select
                    className="select"
                    value={roleForm.tier}
                    onChange={(e) => setRoleForm({ ...roleForm, tier: e.target.value as typeof roleForm.tier })}
                  >
                    <option value="ORGANISATION">ORGANISATION</option>
                    <option value="PROPERTY">PROPERTY</option>
                    <option value="WORKFORCE">WORKFORCE</option>
                    <option value="OCCUPANT">OCCUPANT</option>
                  </select>
                  <select
                    className="select"
                    value={roleForm.defaultScopeType}
                    onChange={(e) => setRoleForm({ ...roleForm, defaultScopeType: e.target.value })}
                  >
                    {SCOPE_OPTIONS.map((s) => (
                      <option key={s} value={s}>Default Scope: {s}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="Role description & delegation scope notes…"
                    value={roleForm.description}
                    onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                  />
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={roleForm.requiresMfa}
                      onChange={(e) => setRoleForm({ ...roleForm, requiresMfa: e.target.checked })}
                    />
                    Require MFA Enrolment
                  </label>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <strong>Module Permission Matrix ({roleForm.permissionCodes.length} selected)</strong>
                  <input
                    className="input"
                    style={{ maxWidth: 260 }}
                    placeholder="Filter permissions…"
                    value={permSearch}
                    onChange={(e) => setPermSearch(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12, maxHeight: 360, overflowY: "auto", padding: 10, border: "1px solid var(--border)", borderRadius: 8, background: "var(--bg)" }}>
                  {Object.entries(catalogue).map(([modName, perms]) => {
                    const q = permSearch.trim().toLowerCase();
                    const visible = q
                      ? perms.filter(
                          (p) =>
                            p.code.toLowerCase().includes(q) ||
                            (p.name ?? "").toLowerCase().includes(q)
                        )
                      : perms;
                    if (visible.length === 0) return null;
                    const allChecked = visible.every((p) => roleForm.permissionCodes.includes(p.code));
                    return (
                      <div key={modName} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 8 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                          <span style={{ fontWeight: 600, fontSize: 13 }}>{modName}</span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              const codes = visible.map((v) => v.code);
                              setRoleForm((prev) => ({
                                ...prev,
                                permissionCodes: allChecked
                                  ? prev.permissionCodes.filter((c) => !codes.includes(c))
                                  : Array.from(new Set([...prev.permissionCodes, ...codes])),
                              }));
                            }}
                          >
                            {allChecked ? "Clear Module" : "Select Module"}
                          </button>
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 6 }}>
                          {visible.map((p) => {
                            const checked = roleForm.permissionCodes.includes(p.code);
                            return (
                              <label key={p.code} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setRoleForm((prev) => ({
                                      ...prev,
                                      permissionCodes: e.target.checked
                                        ? [...prev.permissionCodes, p.code]
                                        : prev.permissionCodes.filter((c) => c !== p.code),
                                    }))
                                  }
                                />
                                <span style={{ flex: 1 }}>
                                  {p.name ?? p.code}{" "}
                                  <span style={{ fontFamily: "monospace", color: "var(--muted)", fontSize: 11 }}>({p.code})</span>
                                </span>
                                {p.sensitivity && p.sensitivity !== "NORMAL" && (
                                  <span className={`badge ${p.sensitivity === "CRITICAL" ? "badge-suspended" : "badge-trial"}`}>
                                    {p.sensitivity}
                                  </span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: "flex", gap: 10 }}>
                  <button type="submit" className="btn btn-primary">
                    {editingRoleId ? "Save Custom Role" : "Create Custom Role"}
                  </button>
                  <button type="button" className="btn" onClick={() => setRoleFormOpen(false)}>Cancel</button>
                </div>
              </form>
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Organisation Roles Catalogue</h3>
            <ResponsiveTable
              rows={filteredRoles}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: "name",
                  label: "Role",
                  primary: true,
                  render: (r) => (
                    <div>
                      <strong>{r.name}</strong>
                      <div style={{ fontSize: 12, color: "var(--muted)", fontFamily: "monospace" }}>{r.code}</div>
                    </div>
                  ),
                },
                {
                  key: "origin",
                  label: "Origin",
                  render: (r) => (
                    <span className={`badge ${r.isSystem ? "badge-active" : "badge-trial"}`}>
                      {r.isSystem ? "System" : "Custom"}
                    </span>
                  ),
                },
                { key: "tier", label: "Tier", render: (r) => <span className="badge">{r.tier}</span> },
                {
                  key: "users",
                  label: "Users",
                  render: (r) => r._count?.assignments ?? 0,
                },
                {
                  key: "perms",
                  label: "Capabilities",
                  render: (r) => `${r.rolePermissions.length} perms${r.requiresMfa ? " · MFA" : ""}`,
                },
                {
                  key: "actions",
                  label: "Actions",
                  render: (r) => (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          apiRequest<typeof inspectedRole>(`/organisations/roles/${r.id}`, { token, tenantId })
                            .then(setInspectedRole)
                            .catch((e) => setError(e instanceof Error ? e.message : "Failed to inspect role"))
                        }
                      >
                        <Eye size={13} /> Inspect
                      </button>
                      {canManageRoles && (
                        <button type="button" className="btn btn-sm" onClick={() => handleCloneRole(r)}>
                          <Copy size={13} /> Clone
                        </button>
                      )}
                      {canManageRoles && !r.isSystem && (
                        <>
                          <button type="button" className="btn btn-sm" onClick={() => openEditRole(r)}>
                            <Edit3 size={13} /> Edit
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => handleDeactivateRole(r)}>
                            <Trash2 size={13} /> Deactivate
                          </button>
                        </>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>

          {inspectedRole && (
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0 }}>
                  {inspectedRole.name} ({inspectedRole.code}) {inspectedRole.isSystem ? "— Immutable System Role" : ""}
                </h3>
                <button type="button" className="btn btn-sm" onClick={() => setInspectedRole(null)}>Close</button>
              </div>
              <p className="muted">{inspectedRole.description || "No description recorded."}</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
                <div>
                  <strong>Assigned Members ({inspectedRole.assignments.length})</strong>
                  <ul style={{ margin: "6px 0 0 18px", fontSize: 13 }}>
                    {inspectedRole.assignments.length === 0 ? (
                      <li className="muted">No active users assigned</li>
                    ) : (
                      inspectedRole.assignments.map((a, idx) => (
                        <li key={idx}>{a.user.profile?.fullName ?? a.user.email} ({a.user.email})</li>
                      ))
                    )}
                  </ul>
                </div>
                <div>
                  <strong>Granted Permissions ({inspectedRole.rolePermissions.length})</strong>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6 }}>
                    {inspectedRole.rolePermissions.map((rp) => (
                      <span key={rp.permission.code} className="badge" style={{ fontFamily: "monospace", fontSize: 11 }}>
                        {rp.permission.code}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {subTab === "assignments" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Select Member</h3>
            <select
              className="select"
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.user.profile?.fullName ?? m.user.email} ({m.user.email}) — {m.status}
                </option>
              ))}
            </select>

            {canManageMembers && selectedMemberId && (
              <form onSubmit={handleAssignRole} style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
                <h4 style={{ margin: 0 }}>Assign Role & Hierarchical Scope</h4>
                <select
                  className="select"
                  value={assignForm.roleCode}
                  onChange={(e) => setAssignForm({ ...assignForm, roleCode: e.target.value })}
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.code}>{r.name} ({r.tier})</option>
                  ))}
                </select>
                <select
                  className="select"
                  value={assignForm.scopeType}
                  onChange={(e) => setAssignForm({ ...assignForm, scopeType: e.target.value, scopeEntityId: "" })}
                >
                  {SCOPE_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {scopeEntities.length > 0 && (
                  <select
                    className="select"
                    required
                    value={assignForm.scopeEntityId}
                    onChange={(e) => setAssignForm({ ...assignForm, scopeEntityId: e.target.value })}
                  >
                    <option value="">Select {assignForm.scopeType}…</option>
                    {scopeEntities.map((opt) => (
                      <option key={opt.id} value={opt.id}>{opt.label}</option>
                    ))}
                  </select>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <input
                    className="input"
                    type="datetime-local"
                    title="Optional role assignment expiry"
                    value={assignForm.validUntil}
                    onChange={(e) => setAssignForm({ ...assignForm, validUntil: e.target.value })}
                  />
                  <input
                    className="input"
                    type="number"
                    placeholder="Approval Limit (INR)"
                    value={assignForm.approvalLimitInr}
                    onChange={(e) => setAssignForm({ ...assignForm, approvalLimitInr: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn btn-primary">Assign Role & Scope</button>
              </form>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Effective User Access Overview</h3>
            {!memberOverview ? (
              <p className="muted">Select a member to inspect their resolved roles, scopes and effective permissions.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <strong>{memberOverview.member.user.profile?.fullName ?? memberOverview.member.user.email}</strong>
                  <span className="badge badge-active">{memberOverview.member.user.status}</span>
                  <span className="badge">{memberOverview.member.user.mfaEnabled ? "MFA Active" : "MFA Disabled"}</span>
                  <span className="badge">Active Delegations: {memberOverview.effective.delegationCount}</span>
                </div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  Property Scope:{" "}
                  <strong>
                    {memberOverview.effective.allowedPropertyIds === null
                      ? "Organisation-Wide"
                      : `${memberOverview.effective.allowedPropertyIds.length} Property ID(s)`}
                  </strong>
                  {memberOverview.effective.isSelfScopedOnly && " · Self-Only"}
                  {memberOverview.effective.isAssignedResourceOnly && " · Assigned-Resource Only"}
                  {memberOverview.effective.maxApprovalLimitInr !== null &&
                    ` · Max Approval ₹${memberOverview.effective.maxApprovalLimitInr.toLocaleString("en-IN")}`}
                </div>

                <div>
                  <strong>Role Assignments ({memberOverview.assignments.length})</strong>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                    {memberOverview.assignments.map((a) => (
                      <div key={a.id} style={{ padding: 8, border: "1px solid var(--border)", borderRadius: 6, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <div style={{ fontSize: 13 }}>
                          <strong>{a.role.name}</strong>{" "}
                          <span className={`badge ${a.effectiveStatus === "ACTIVE" ? "badge-active" : "badge-trial"}`}>
                            {a.effectiveStatus}
                          </span>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            Scopes: {a.scopes.map((s) => s.scopeType).join(", ") || "None"}
                            {a.validUntil && ` · Expires ${new Date(a.validUntil).toLocaleDateString("en-IN")}`}
                          </div>
                        </div>
                        {canManageMembers && a.effectiveStatus === "ACTIVE" && (
                          <button type="button" className="btn btn-sm" onClick={() => handleRevokeAssignment(a.id)}>
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <strong>Effective Permissions ({memberOverview.effective.permissions.length})</strong>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4, maxHeight: 160, overflowY: "auto", marginTop: 6 }}>
                    {memberOverview.effective.permissions.map((p) => (
                      <span key={p} className="badge" style={{ fontFamily: "monospace", fontSize: 11 }}>{p}</span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "delegations" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {canDelegate && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Grant Time-Bound Permission Delegation</h3>
              <form onSubmit={handleCreateDelegation} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
                  <select
                    className="select"
                    required
                    value={delegationForm.delegateUserId}
                    onChange={(e) => setDelegationForm({ ...delegationForm, delegateUserId: e.target.value })}
                  >
                    <option value="">Select Delegate Member…</option>
                    {members.map((m) => (
                      <option key={m.user.id} value={m.user.id}>
                        {m.user.profile?.fullName ?? m.user.email} ({m.user.email})
                      </option>
                    ))}
                  </select>
                  <select
                    className="select"
                    value={delegationForm.scopeType}
                    onChange={(e) => setDelegationForm({ ...delegationForm, scopeType: e.target.value, scopeEntityId: "" })}
                  >
                    {SCOPE_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  {delegationEntities.length > 0 && (
                    <select
                      className="select"
                      required
                      value={delegationForm.scopeEntityId}
                      onChange={(e) => setDelegationForm({ ...delegationForm, scopeEntityId: e.target.value })}
                    >
                      <option value="">Select {delegationForm.scopeType}…</option>
                      {delegationEntities.map((opt) => (
                        <option key={opt.id} value={opt.id}>{opt.label}</option>
                      ))}
                    </select>
                  )}
                  <input
                    className="input"
                    type="datetime-local"
                    required
                    value={delegationForm.endsAt}
                    onChange={(e) => setDelegationForm({ ...delegationForm, endsAt: e.target.value })}
                  />
                </div>
                <input
                  className="input"
                  required
                  placeholder="Delegation reason (audited — e.g. Acting Approver during annual leave)"
                  value={delegationForm.reason}
                  onChange={(e) => setDelegationForm({ ...delegationForm, reason: e.target.value })}
                />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, maxHeight: 140, overflowY: "auto", padding: 8, border: "1px solid var(--border)", borderRadius: 6 }}>
                  {allPerms
                    .filter((p) => callerPermissions.includes(p.code))
                    .map((p) => {
                      const checked = delegationForm.permissionCodes.includes(p.code);
                      return (
                        <label key={p.code} style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setDelegationForm((prev) => ({
                                ...prev,
                                permissionCodes: e.target.checked
                                  ? [...prev.permissionCodes, p.code]
                                  : prev.permissionCodes.filter((c) => c !== p.code),
                              }))
                            }
                          />
                          <span style={{ fontFamily: "monospace" }}>{p.code}</span>
                        </label>
                      );
                    })}
                </div>
                <button type="submit" className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
                  Grant Temporary Delegation
                </button>
              </form>
            </div>
          )}

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Permission Delegations</h3>
            <ResponsiveTable
              rows={delegations}
              rowKey={(d) => d.id}
              emptyMessage="No active or historical delegations."
              columns={[
                {
                  key: "delegate",
                  label: "Delegate",
                  primary: true,
                  render: (d) => d.delegateUser.profile?.fullName ?? d.delegateUser.email,
                },
                {
                  key: "perms",
                  label: "Permissions",
                  render: (d) => `${d.permissionCodes.length} perm(s) · ${d.scopeType}`,
                },
                { key: "reason", label: "Reason", render: (d) => d.reason },
                {
                  key: "expiry",
                  label: "Window",
                  render: (d) => `${new Date(d.endsAt).toLocaleString("en-IN")}${d.revokedAt ? " (REVOKED)" : ""}`,
                },
                {
                  key: "action",
                  label: "Action",
                  render: (d) =>
                    !d.revokedAt ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          apiRequest(`/organisations/delegations/${d.id}`, { method: "DELETE", token, tenantId })
                            .then(loadSupportingData)
                            .catch((e) => setError(e instanceof Error ? e.message : "Failed to revoke delegation"))
                        }
                      >
                        Revoke
                      </button>
                    ) : (
                      <span className="badge badge-trial">Revoked</span>
                    ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {subTab === "approvals" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Approval Authority & Segregation of Duties</h3>
            {canManageApprovals && (
              <form onSubmit={handleCreateApprovalRule} style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <select className="select" value={ruleForm.module} onChange={(e) => setRuleForm({ ...ruleForm, module: e.target.value as typeof ruleForm.module })}>
                    <option value="PROCUREMENT">PROCUREMENT</option>
                    <option value="FINANCE">FINANCE</option>
                    <option value="EXPENSE">EXPENSE</option>
                    <option value="WORK_ORDER">WORK_ORDER</option>
                    <option value="EVENT">EVENT</option>
                    <option value="AMENITY">AMENITY</option>
                  </select>
                  <select className="select" value={ruleForm.action} onChange={(e) => setRuleForm({ ...ruleForm, action: e.target.value as typeof ruleForm.action })}>
                    <option value="APPROVE">APPROVE</option>
                    <option value="REFUND">REFUND</option>
                    <option value="RELEASE_PAYMENT">RELEASE_PAYMENT</option>
                    <option value="CLOSE">CLOSE</option>
                  </select>
                  <input className="input" type="number" placeholder="Min INR" value={ruleForm.minAmountInr} onChange={(e) => setRuleForm({ ...ruleForm, minAmountInr: e.target.value })} />
                  <input className="input" type="number" placeholder="Max INR (blank = unlimited)" value={ruleForm.maxAmountInr} onChange={(e) => setRuleForm({ ...ruleForm, maxAmountInr: e.target.value })} />
                </div>
                <input className="input" placeholder="Required Role Code (optional)" value={ruleForm.requiredRoleCode} onChange={(e) => setRuleForm({ ...ruleForm, requiredRoleCode: e.target.value })} />
                <input className="input" required placeholder="Required Permission Code" value={ruleForm.requiredPermission} onChange={(e) => setRuleForm({ ...ruleForm, requiredPermission: e.target.value })} />
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13 }}>
                  <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="checkbox" checked={ruleForm.preventSelfApproval} onChange={(e) => setRuleForm({ ...ruleForm, preventSelfApproval: e.target.checked })} />
                    Prevent Self-Approval (SoD)
                  </label>
                  <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="checkbox" checked={ruleForm.requireSecondApprover} onChange={(e) => setRuleForm({ ...ruleForm, requireSecondApprover: e.target.checked })} />
                    Dual Sign-Off Required
                  </label>
                </div>
                <button type="submit" className="btn btn-primary">Save Approval Rule</button>
              </form>
            )}
            <ResponsiveTable
              rows={approvalRules}
              rowKey={(r) => r.id}
              emptyMessage="No configurable monetary/SoD approval rules configured yet."
              columns={[
                { key: "mod", label: "Module / Action", primary: true, render: (r) => `${r.module}:${r.action}` },
                {
                  key: "band",
                  label: "INR Range",
                  render: (r) => `₹${r.minAmountInr.toLocaleString("en-IN")} – ${r.maxAmountInr !== null ? `₹${r.maxAmountInr.toLocaleString("en-IN")}` : "∞"}`,
                },
                {
                  key: "req",
                  label: "Authority & SoD",
                  render: (r) => `${r.requiredRoleCode ?? "Any"} · ${r.preventSelfApproval ? "No Self-Approval" : "Self OK"}`,
                },
                {
                  key: "del",
                  label: "Action",
                  render: (r) =>
                    canManageApprovals ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          apiRequest(`/organisations/approval-rules/${r.id}`, { method: "DELETE", token, tenantId })
                            .then(loadSupportingData)
                        }
                      >
                        Disable
                      </button>
                    ) : null,
                },
              ]}
            />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>ABAC Policy Evaluator Diagnostic</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Test whether your current authenticated session satisfies RBAC, scope, and configured ABAC approval limits.
            </p>
            <form onSubmit={handleEvaluateAccess} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <select
                className="select"
                value={evalInput.permission}
                onChange={(e) => setEvalInput({ ...evalInput, permission: e.target.value })}
              >
                {allPerms.map((p) => (
                  <option key={p.code} value={p.code}>{p.code} ({p.sensitivity})</option>
                ))}
              </select>
              <select
                className="select"
                value={evalInput.propertyId}
                onChange={(e) => setEvalInput({ ...evalInput, propertyId: e.target.value })}
              >
                <option value="">Any Property / Org-Wide</option>
                {(hierarchy?.properties ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                ))}
              </select>
              <input
                className="input"
                type="number"
                placeholder="Transaction Amount (INR)"
                value={evalInput.amountInr}
                onChange={(e) => setEvalInput({ ...evalInput, amountInr: e.target.value })}
              />
              <button type="submit" className="btn btn-primary">Evaluate Access Decision</button>
            </form>
            {evalResult && (
              <div className={evalResult.decision === "ALLOW" ? "success-box" : "error-box"} style={{ marginTop: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                  {evalResult.decision === "ALLOW" ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
                  Decision: {evalResult.decision}
                </div>
                {evalResult.reasons.length > 0 && (
                  <ul style={{ margin: "6px 0 0 18px", fontSize: 12 }}>
                    {evalResult.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
