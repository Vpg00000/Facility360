"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus } from "lucide-react";
import { apiRequest } from "../lib/api";
import { ResponsiveTable } from "./ui";

interface Department {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  headUserId?: string | null;
  head?: { id: string; profile: { fullName: string } | null } | null;
  _count?: { workstations: number };
}

interface MemberOption {
  userId: string;
  label: string;
}

export function DepartmentsPanel({
  token,
  tenantId,
  propertyId,
  canManage,
}: {
  token: string;
  tenantId: string;
  propertyId?: string;
  canManage: boolean;
}) {
  const auth = { token, tenantId };
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", code: "" });
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [createPropId, setCreatePropId] = useState(propertyId ?? "");
  const [properties, setProperties] = useState<Array<{ id: string; name: string }>>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [createHeadId, setCreateHeadId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = propertyId ? `?propertyId=${propertyId}` : "";
      const res = await apiRequest<Department[]>(`/workplace/departments${q}`, auth);
      setDepartments(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load departments");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId, token, tenantId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setCreatePropId(propertyId ?? ""); }, [propertyId]);

  useEffect(() => {
    if (propertyId || !canManage) return;
    void apiRequest<Array<{ id: string; name: string }>>("/properties", auth)
      .then(setProperties)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId, canManage, token, tenantId]);

  useEffect(() => {
    if (!canManage) return;
    void apiRequest<Array<{ status: string; user: { id: string; status: string; email: string; profile: { fullName: string } | null } }>>(
      "/organisations/members",
      auth
    )
      .then((rows) =>
        setMembers(
          rows
            .filter((m) => m.status === "ACTIVE" && m.user.status === "ACTIVE")
            .map((m) => ({
              userId: m.user.id,
              label: m.user.profile?.fullName ?? m.user.email,
            }))
        )
      )
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, token, tenantId]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(ok);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    if (!createPropId) {
      setError("Select a property first.");
      return;
    }
    void run(async () => {
      await apiRequest("/workplace/departments", {
        method: "POST",
        ...auth,
        body: {
          propertyId: createPropId,
          name: form.name,
          code: form.code,
          ...(createHeadId ? { headUserId: createHeadId } : {}),
        },
      });
      setForm({ name: "", code: "" });
      setCreateHeadId("");
    }, "Department created.");
  };

  const setHead = (d: Department, headUserId: string) =>
    void run(
      () =>
        apiRequest(`/workplace/departments/${d.id}`, {
          method: "PATCH",
          ...auth,
          body: { headUserId: headUserId || null },
        }),
      headUserId ? "Department head updated." : "Department head cleared."
    );

  const saveRename = (id: string) =>
    void run(async () => {
      await apiRequest(`/workplace/departments/${id}`, {
        method: "PATCH",
        ...auth,
        body: { name: editName },
      });
      setEditing(null);
    }, "Department renamed.");

  const toggleActive = (d: Department) =>
    void run(
      () => apiRequest(`/workplace/departments/${d.id}`, { method: "PATCH", ...auth, body: { isActive: !d.isActive } }),
      d.isActive ? "Department deactivated." : "Department reactivated."
    );

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>Departments</h3>
        {canManage && (
          <form onSubmit={create} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input className="input" style={{ width: 160 }} placeholder="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="input" style={{ width: 110 }} placeholder="Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
            {!propertyId && (
              <select className="select" style={{ width: 170 }} value={createPropId} onChange={(e) => setCreatePropId(e.target.value)} required>
                <option value="">Property…</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            <select
              className="select"
              style={{ width: 160 }}
              value={createHeadId}
              onChange={(e) => setCreateHeadId(e.target.value)}
              title="Department head (optional)"
            >
              <option value="">Head: none</option>
              {members.map((m) => <option key={m.userId} value={m.userId}>{m.label}</option>)}
            </select>
            <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
              <Plus size={14} /> Add
            </button>
          </form>
        )}
      </div>

      {error && <div className="error-box" style={{ marginBottom: 10 }}>{error}</div>}
      {notice && <div className="success-box" style={{ marginBottom: 10 }}>{notice}</div>}

      {loading ? (
        <div style={{ display: "flex", gap: 10, alignItems: "center", color: "var(--text-muted)", fontSize: 13 }}>
          <Loader2 size={15} className="spin" /> Loading departments…
        </div>
      ) : departments.length === 0 ? (
        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>No departments yet{canManage ? " — create the first one above." : "."}</div>
      ) : (
        <ResponsiveTable
          rows={departments}
          rowKey={(d) => d.id}
          rowStyle={(d) => ({ opacity: d.isActive ? 1 : 0.55 })}
          columns={[
            {
              key: "name", label: "Name", primary: true,
              render: (d) =>
                editing === d.id ? (
                  <input className="input" style={{ maxWidth: 200 }} value={editName} onChange={(e) => setEditName(e.target.value)} />
                ) : (
                  <strong>{d.name}</strong>
                ),
            },
            { key: "code", label: "Code", render: (d) => <span className="badge">{d.code}</span> },
            {
              key: "head", label: "Head",
              render: (d: Department) =>
                canManage ? (
                  <select
                    className="select"
                    style={{ width: 150, padding: "4px 8px", fontSize: 12 }}
                    value={d.headUserId ?? ""}
                    onChange={(e) => setHead(d, e.target.value)}
                    disabled={busy}
                    aria-label={`Department head for ${d.name}`}
                  >
                    <option value="">— none —</option>
                    {members.map((m) => <option key={m.userId} value={m.userId}>{m.label}</option>)}
                  </select>
                ) : (
                  <span style={{ fontSize: 13 }}>{d.head?.profile?.fullName ?? "—"}</span>
                ),
            },
            { key: "workstations", label: "Workstations", render: (d) => d._count?.workstations ?? 0 },
            { key: "status", label: "Status", render: (d) => <span className={`badge ${d.isActive ? "badge-active" : ""}`}>{d.isActive ? "Active" : "Inactive"}</span> },
            ...(canManage
              ? [{
                  key: "actions", label: "Actions",
                  render: (d: Department) => (
                    <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                      {editing === d.id ? (
                        <>
                          <button type="button" className="btn btn-sm btn-primary" onClick={() => saveRename(d.id)}>Save</button>
                          <button type="button" className="btn btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="btn btn-sm" title="Rename" aria-label={`Rename ${d.name}`} onClick={() => { setEditing(d.id); setEditName(d.name); }}>
                            <Pencil size={13} />
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => toggleActive(d)}>
                            {d.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </>
                      )}
                    </span>
                  ),
                }]
              : []),
          ]}
        />
      )}
    </div>
  );
}
